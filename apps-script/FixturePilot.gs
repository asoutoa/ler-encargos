/* Guarded, owner-only pilot. Never run this against the real Encargos spreadsheet. */
function lerCreatePilotLedger_(properties, locks, digest) {
  function propertyKey(key) {
    const hash = digest(key);
    if (typeof hash !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(hash)) throw new Error("Pilot ledger unavailable");
    return "LER_PILOT_LEDGER_V1_" + hash;
  }
  function locked(run) {
    const lock = locks.getScriptLock();
    if (!lock.tryLock(3000)) throw new Error("Pilot ledger unavailable");
    try { return run(); }
    finally { lock.releaseLock(); }
  }
  return {
    claim(key) {
      const storageKey = propertyKey(key);
      return locked(() => {
        if (properties.getProperty(storageKey) !== null) return false;
        properties.setProperty(storageKey, "sending");
        if (properties.getProperty(storageKey) !== "sending") throw new Error("Pilot ledger unavailable");
        return true;
      });
    },
    finish(key, outcome) {
      if (!["accepted", "uncertain"].includes(outcome)) throw new Error("Pilot ledger unavailable");
      const storageKey = propertyKey(key);
      locked(() => {
        if (properties.getProperty(storageKey) !== "sending") throw new Error("Pilot ledger unavailable");
        properties.setProperty(storageKey, outcome);
      });
    }
  };
}

function lerRunFixturePilot_(event, services) {
  try {
    const props = services.properties;
    if (props.getProperty("LER_NOTICE_MODE") !== "fixture-pilot") return;
    const fixtureId = props.getProperty("LER_PILOT_FIXTURE_SPREADSHEET_ID");
    const triggerId = props.getProperty("LER_PILOT_FIXTURE_TRIGGER_UID");
    if (!fixtureId || fixtureId === props.getProperty("LER_NOTICE_SPREADSHEET_ID") ||
        !triggerId || event?.triggerUid !== triggerId) return;
    const edit = lerStatusEdit_(event, fixtureId);
    if (!edit) return;
    const sheet = event.range.getSheet();
    if (sheet.getLastColumn() < 15 || sheet.getLastRow() < edit.row) return;
    const [headers] = sheet.getRange(1, 14, 1, 2).getDisplayValues();
    if (lerText_(headers[0]) !== "Canal de aviso" || lerText_(headers[1]) !== "Total de líneas") return;
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getDisplayValues();
    const notice = lerPlanNotice_(rows, edit, {cutover: props.getProperty("LER_PILOT_CUTOVER")});
    // Test IDs only; normal order codes do not qualify even in a fixture sheet.
    if (!notice || !/^PILOTO-[A-Z0-9]{3,30}$/.test(notice.code)) return;
    const allow = {
      email: props.getProperty("LER_PILOT_TEST_EMAIL"),
      whatsapp: props.getProperty("LER_PILOT_TEST_WHATSAPP")
    };
    const permitted = notice.deliveries.filter(({channel, address}) => !!address && address === allow[channel]);
    if (permitted.length !== notice.deliveries.length) return;
    const hmacKey = props.getProperty("LER_PILOT_LEDGER_KEY");
    if (!hmacKey || !/^[A-Za-z0-9_-]{43,}$/.test(hmacKey)) return;
    const from = props.getProperty("LER_PILOT_FROM_EMAIL");
    const whatsapp = {
      apiVersion: props.getProperty("LER_PILOT_WA_API_VERSION"),
      phoneNumberId: props.getProperty("LER_PILOT_WA_PHONE_NUMBER_ID"),
      accessToken: props.getProperty("LER_PILOT_WA_ACCESS_TOKEN"),
      templates: {
        Pedido: props.getProperty("LER_PILOT_WA_TEMPLATE_PEDIDO"),
        Recibido: props.getProperty("LER_PILOT_WA_TEMPLATE_RECIBIDO")
      }
    };
    if (permitted.some(d => d.channel === "email") && (!from || !services.emailQuota || services.emailQuota() < 1)) return;
    if (permitted.some(d => d.channel === "whatsapp") &&
        (!whatsapp.apiVersion || !whatsapp.phoneNumberId || !whatsapp.accessToken ||
         !/^ler_piloto_[a-z0-9_]+$/.test(whatsapp.templates[notice.state] || ""))) return;
    const sender = services.createSender({
      enabled:true,
      email:{enabled:permitted.some(d => d.channel === "email"), from},
      whatsapp:{enabled:permitted.some(d => d.channel === "whatsapp"), ...whatsapp}
    }, services.provider);
    const ledger = lerCreatePilotLedger_(props, services.locks, key => services.hmac(key, hmacKey));
    return lerDispatchNotice_(notice, ledger, delivery => sender({...delivery, text:"[PRUEBA] " + delivery.text}));
  } catch {
    // Don't print provider exceptions, phone numbers, order codes, or tokens in execution logs.
    return [{outcome:"pilot-failed-closed"}];
  }
}

function lerNoticesFixturePilotOnEdit(event) {
  const result = lerRunFixturePilot_(event, {
    properties:PropertiesService.getScriptProperties(),
    locks:LockService,
    hmac:(value,key) => Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(value,key)).replace(/=+$/,""),
    createSender:lerCreateProviderSender_,
    emailQuota:()=>MailApp.getRemainingDailyQuota(),
    provider:{
      effectiveEmail:()=>Session.getEffectiveUser().getEmail(),
      email:request=>MailApp.sendEmail(request),
      fetch:(url,request)=>UrlFetchApp.fetch(url,request)
    }
  });
  if (result) console.info("Ler avisos (piloto): " + JSON.stringify(result));
}
