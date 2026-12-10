/* Ler Encargos: Apps Script edit-event draft. No live sender is wired. */
const LER_STATUS_COLUMN = 10;
const LER_CHANNELS = Object.freeze({email: ["email"], whatsapp: ["whatsapp"], both: ["email", "whatsapp"]});

function lerText_(value) {
  return typeof value === "string" ? value.trim() : "";
}

function lerStatusEdit_(event, spreadsheetId) {
  if (!event || !event.triggerUid || !spreadsheetId || event.source?.getId() !== spreadsheetId) return null;
  const range = event.range;
  if (!range || range.getSheet().getName() !== "Encargos" || range.getColumn() !== LER_STATUS_COLUMN ||
      range.getRow() < 2 || range.getNumRows() !== 1 || range.getNumColumns() !== 1) return null;
  const previous = lerText_(event.oldValue);
  const next = lerText_(event.value);
  const valid = (previous === "Pendiente" && (next === "Pedido" || next === "Recibido")) ||
    (previous === "Pedido" && next === "Recibido");
  if (!valid) return null;
  return {row: range.getRow(), next};
}

function lerPlanNotice_(rows, edit, config) {
  if (!edit || !Number.isInteger(edit.row) || edit.row < 2 || !["Pedido", "Recibido"].includes(edit.next)) return null;
  const edited = rows[edit.row - 2];
  const code = lerText_(edited?.[0]);
  const preference = lerText_(edited?.[13]);
  if (!/^[a-zA-Z0-9-]{1,48}$/.test(code) || !Object.prototype.hasOwnProperty.call(LER_CHANNELS, preference) ||
      lerText_(edited?.[9]) !== edit.next) return null;
  // Only new orders are eligible, even if a historical row was edited or assigned a preference later.
  const baseline = Date.parse(config?.cutover || "");
  if (!Number.isFinite(baseline) || !Number.isFinite(Date.parse(lerText_(edited[1]))) ||
      Date.parse(lerText_(edited[1])) < baseline) return null;

  const group = rows.filter(row => lerText_(row[0]) === code);
  const rawPhone = lerText_(edited[3]);
  const email = lerText_(edited[4]);
  const count = Number(lerText_(edited[14]));
  if (!Number.isSafeInteger(count) || count < 1 || count > 20 || group.length !== count) return null;
  const ids = new Set();
  for (const row of group) {
    const lineId = lerText_(row[12]);
    const created = Date.parse(lerText_(row[1]));
    if (!lineId.startsWith(code + "-") || ids.has(lineId) || !Number.isFinite(created) || created < baseline ||
        lerText_(row[13]) !== preference || lerText_(row[14]) !== String(count) || lerText_(row[3]) !== rawPhone || lerText_(row[4]) !== email ||
        !["Pendiente", "Pedido", "Recibido"].includes(lerText_(row[9]))) return null;
    ids.add(lineId);
  }
  for (let i = 1; i <= group.length; i++) if (!ids.has(code + "-" + i)) return null;

  // A Pedido notice never claims the entire order is ready. Recibido waits for all known lines.
  if (edit.next === "Recibido" && !group.every(row => lerText_(row[9]) === "Recibido")) return null;
  const channels = LER_CHANNELS[preference];
  const strippedPhone = rawPhone.replace(/[ ().-]/g, "");
  const phone = strippedPhone.startsWith("00") ? "+" + strippedPhone.slice(2) : strippedPhone;
  const phoneValid = /^\+[1-9]\d{7,14}$/.test(phone) || /^[67-9]\d{8}$/.test(phone);
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/[;,<>]/.test(email) && email.length <= 254;
  const text = edit.next === "Pedido"
    ? "Ler Librerías: hemos pedido al proveedor al menos un libro de tu encargo " + code + ". Puede tardar un poco. Te avisaremos cuando esté listo para recoger."
    : "Ler Librerías: tu encargo " + code + " ya está en la tienda. Puedes pasar a recogerlo.";
  return {
    code,
    state: edit.next,
    deliveries: channels.map(channel => ({
      channel,
      address: channel === "email" ? (emailValid ? email : "") : (phoneValid ? (phone.startsWith("+") ? phone : "+34" + phone) : ""),
      text
    }))
  };
}

/*
 * Internal orchestration, not a Google trigger. Ledger.claim must atomically
 * and durably reserve this key before any provider call across processes.
 * It must never re-claim 'sending', 'accepted' or 'uncertain'. No content/PII in ledger.
 */
function lerDispatchNotice_(notice, ledger, sender) {
  if (!notice) return [];
  return notice.deliveries.map(delivery => {
    const {channel, address} = delivery;
    if (!address) return {channel, outcome: "missing-contact"};
    const key = [notice.code, notice.state, channel].join(":");
    if (!ledger.claim(key)) return {channel, outcome: "duplicate"};
    try {
      if (sender({...delivery, code: notice.code, state: notice.state, idempotencyKey: key}) !== true) throw new Error("Unconfirmed submission");
    } catch {
      ledger.finish(key, "uncertain");
      return {channel, outcome: "uncertain"};
    }
    ledger.finish(key, "accepted");
    return {channel, outcome: "accepted"};
  });
}

/* Installable edit trigger entrypoint for an isolated fixture sheet only.
 * Never calls lerDispatchNotice_, stores no customer data, and exposes no recipient.
 */
function lerNoticesOnEdit(event) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("LER_NOTICE_MODE") !== "dry-run") return;
  const edit = lerStatusEdit_(event, props.getProperty("LER_NOTICE_SPREADSHEET_ID"));
  if (!edit) return;
  const sheet = event.range.getSheet();
  if (sheet.getLastColumn() < 15 || sheet.getLastRow() < edit.row) return;
  const [headers] = sheet.getRange(1, 14, 1, 2).getDisplayValues();
  if (lerText_(headers[0]) !== "Canal de aviso" || lerText_(headers[1]) !== "Total de líneas") return;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getDisplayValues();
  const notice = lerPlanNotice_(rows, edit, {cutover: props.getProperty("LER_NOTICE_CUTOVER")});
  if (!notice) return;
  const result = {
    state: notice.state,
    channels: notice.deliveries.map(({channel, address}) => ({channel, hasContact: Boolean(address)}))
  };
  console.info("Ler avisos (simulación): " + JSON.stringify(result));
  return result;
}
