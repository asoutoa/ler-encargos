const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {test} = require("node:test");
const source = fs.readFileSync(path.join(__dirname, "avisos.gs"), "utf8");
const config = {cutover:"2026-12-10T00:00:00Z"};
const lookup = {
  LER_NOTICE_MODE:"dry-run", LER_NOTICE_SPREADSHEET_ID:"fixture-id", LER_NOTICE_CUTOVER:config.cutover
};
const logs = [];
const runtime = vm.createContext({
  PropertiesService:{getScriptProperties:()=>({getProperty:key=>lookup[key]})},
  console:{info:line=>logs.push(line)}
});
vm.runInContext(source, runtime);
function line(n=1, state="Pendiente", pref="both", code="FAKE123", count=1) {
  return [code,"2026-12-11T00:00:00Z","Persona de prueba","+34600000000","client@example.invalid","Libro ficticio "+n,"","","1",state,"","",code+"-"+n,pref,String(count)];
}
const plan = (rows, next="Recibido", row=2, settings=config) =>
  runtime.lerPlanNotice_(rows, {row,next}, settings);
const json = value => JSON.parse(JSON.stringify(value));
function event(rows, opts={}) {
  const values = {
    from:"Pendiente", to:"Recibido", id:"fixture-id", name:"Encargos",
    row:2, col:10, height:1, width:1, uid:"fixture-trigger", ...opts
  };
  const sheet = {
    getName:()=>values.name, getLastRow:()=>rows.length+1, getLastColumn:()=>15,
    getRange:(row,col,height,width)=>{
      if (row === 1) {
        assert.deepEqual([row,col,height,width],[1,14,1,2]);
        return {getDisplayValues:()=>[values.headers || ["Canal de aviso","Total de líneas"]]};
      }
      assert.deepEqual([row,col,height,width],[2,1,rows.length,15]);
      return {getDisplayValues:()=>rows};
    }
  };
  return {
    oldValue:values.from, value:values.to, triggerUid:values.uid, source:{getId:()=>values.id},
    range:{getSheet:()=>sheet,getRow:()=>values.row,getColumn:()=>values.col,
      getNumRows:()=>values.height,getNumColumns:()=>values.width}
  };
}
test("a real-form edit event dry-runs with no destinations in output", ()=>{
  logs.length = 0;
  const result = runtime.lerNoticesOnEdit(event([line(1,"Recibido")]));
  assert.deepEqual(json(result), {state:"Recibido",channels:[{channel:"email",hasContact:true},{channel:"whatsapp",hasContact:true}]});
  assert.equal(logs.length,1);
  assert.doesNotMatch(logs[0], /FAKE123|client@|600000000|Persona/);
});
test("no work unless a valid manual edit to the intended sheet; live mode stays inert", ()=>{
  const rows = [line(1,"Recibido")];
  const ignored = [null, event(rows,{col:9}), event(rows,{width:2}), event(rows,{height:2}), event(rows,{row:1}),
    event(rows,{id:"wrong"}), event(rows,{name:"Otra"}), event(rows,{headers:["Canal de aviso","Otra cosa"]}), event(rows,{uid:""}), event(rows,{from:undefined}),
    event(rows,{from:"Recibido"}), event([line()],{from:"Pedido",to:"Pendiente"})];
  for (const edit of ignored) assert.equal(runtime.lerNoticesOnEdit(edit), undefined);
  try {
    lookup.LER_NOTICE_MODE = "live";
    assert.equal(runtime.lerNoticesOnEdit(event(rows)), undefined);
  } finally { lookup.LER_NOTICE_MODE = "dry-run"; }
});
test("single or both chosen channels; invalid contacts are not handed to sender", ()=>{
  assert.deepEqual(json(plan([line(1,"Recibido","email")]).deliveries.map(x=>x.channel)),["email"]);
  assert.deepEqual(json(plan([line(1,"Recibido","whatsapp")]).deliveries.map(x=>x.channel)),["whatsapp"]);
  const row = line(1,"Recibido"); row[4] = "one@example.invalid,two@else.invalid";
  const n = plan([row]);
  assert.equal(n.deliveries[0].address, "");
  const seen = [];
  const out = runtime.lerDispatchNotice_(n, {claim:()=>true, finish:()=>{}}, d=>{seen.push(d.channel); return true;});
  assert.deepEqual(seen,["whatsapp"]);
  assert.equal(out[0].outcome,"missing-contact");
});
test("Pedido wording is not an ETA or a premature pickup; receipt waits for all lines", ()=>{
  const one = (n,state)=>line(n,state,"both","FAKE123",2);
  const partial = [one(1,"Pedido"),one(2,"Pendiente")];
  const requested = plan(partial,"Pedido");
  assert.match(requested.deliveries[0].text, /proveedor.+al menos un libro/);
  assert.doesNotMatch(requested.deliveries[0].text, /Puedes pasar|\d+ días/);
  assert.equal(plan([one(1,"Recibido"),one(2,"Pendiente")]),null);
  const ready = plan([one(1,"Recibido"),one(2,"Recibido")], "Recibido", 3);
  assert.equal(plan([one(1,"Recibido")]),null);
  assert.match(ready.deliveries[0].text, /ya está en la tienda.+Puedes pasar a recogerlo/);
});
test("legacy, malformed, conflicting and stale rows are not eligible", ()=>{
  const late = line(1,"Recibido"); late[1] = "2026-12-09T12:00:00Z";
  const other = line(2,"Recibido"); other[4] = "other@example.invalid";
  for (const rows of [[line(1,"Recibido","")],[late],[line(1,"Recibido"),other],
    [line(1,"Recibido"),line(3,"Recibido")],[line(1,"Recibido"),line(1,"Recibido")],
    [line(1,"Recibido"),line(2,"Recibido","email")],[line(1,"Pedido")]]) {
    assert.equal(plan(rows), null);
  }
  assert.equal(plan([line(1,"Recibido")],"Recibido",2,{cutover:""}),null);
});
test("per-channel claim persists: recursive duplicate and next invocation cannot resend", ()=>{
  const reservations = new Map();
  const ledger = {
    claim(key) { if (reservations.has(key)) return false; reservations.set(key,"sending"); return true; },
    finish(key,outcome) { reservations.set(key,outcome); }
  };
  const ready = plan([line(1,"Recibido")]);
  const issued = [];
  const sender = delivery=>{
    issued.push(delivery.channel);
    assert.equal(delivery.idempotencyKey, "FAKE123:Recibido:"+delivery.channel);
    if (delivery.channel === "email") {
      const duplicate = runtime.lerDispatchNotice_({...ready,deliveries:[ready.deliveries[0]]}, ledger, sender);
      assert.equal(duplicate[0].outcome,"duplicate");
      return true;
    }
    throw new Error("Timeout");
  };
  assert.deepEqual(json(runtime.lerDispatchNotice_(ready,ledger,sender)),[
    {channel:"email",outcome:"accepted"},{channel:"whatsapp",outcome:"uncertain"}
  ]);
  assert.deepEqual(json(runtime.lerDispatchNotice_(ready,ledger,sender)),[
    {channel:"email",outcome:"duplicate"},{channel:"whatsapp",outcome:"duplicate"}
  ]);
  assert.deepEqual(issued, ["email","whatsapp"]);
  assert.equal(reservations.get("FAKE123:Recibido:whatsapp"),"uncertain");
});
