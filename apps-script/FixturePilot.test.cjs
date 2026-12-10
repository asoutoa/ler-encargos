const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");
const {test} = require("node:test");
const runtime = vm.createContext({});
const core = fs.readFileSync(path.join(__dirname, "avisos.gs"), "utf8");
const pilot = fs.readFileSync(path.join(__dirname, "FixturePilot.gs"), "utf8");
vm.runInContext(core+"\n"+pilot,runtime);

function fixture(opts={}){
  const values = new Map(Object.entries({
    LER_NOTICE_MODE:"fixture-pilot", LER_NOTICE_SPREADSHEET_ID:"non-pilot-id",
    LER_PILOT_FIXTURE_SPREADSHEET_ID:"fixture-id", LER_PILOT_FIXTURE_TRIGGER_UID:"test-trigger",
    LER_PILOT_CUTOVER:"2026-12-10T00:00:00Z", LER_PILOT_TEST_EMAIL:"approved@example.invalid",
    LER_PILOT_TEST_WHATSAPP:"+34600000000", LER_PILOT_LEDGER_KEY:"a".repeat(43),
    LER_PILOT_FROM_EMAIL:"fixture@example.invalid", LER_PILOT_WA_API_VERSION:"v25.0",
    LER_PILOT_WA_ACCESS_TOKEN:"fake", LER_PILOT_WA_PHONE_NUMBER_ID:"123456",
    LER_PILOT_WA_TEMPLATE_RECIBIDO:"ler_piloto_recibido", ...opts.props
  }));
  const issued = [];
  let activeLock = false;
  const services = {
    properties:{
      getProperty:key => values.get(key) ?? null,
      setProperty(key,value){
        assert.equal(activeLock,true);
        if(opts.ledgerQuota) throw Error("quota");
        values.set(key,value);
      },
    },
    locks:{getScriptLock:()=>({
      tryLock:()=>{if(opts.lockBusy || activeLock)return false; activeLock=true; return true;},
      releaseLock:()=>{assert.equal(activeLock,true);activeLock=false;}
    })},
    hmac:(id,key)=>crypto.createHmac("sha256",key).update(id).digest("base64url"),
    emailQuota:()=>opts.emailQuota ?? 1,
    createSender:config=>d=>{
      assert.equal(activeLock,false);
      assert.equal(config.enabled,true);
      assert.match(d.text,/^\[PRUEBA\]/);
      assert.equal(d.code, "PILOTO-FAKE");
      issued.push({channel:d.channel,address:d.address});
      return !opts.uncertain;
    }
  };
  const id = opts.code ?? "PILOTO-FAKE";
  const sheet = {
    getName:()=>"Encargos", getLastColumn:()=>15, getLastRow:()=>2,
    getRange:(row)=>({getDisplayValues:()=>row===1?[["Canal de aviso","Total de líneas"]]:
      [[id,"2026-12-11T00:00:00Z","Fixture",opts.phone ?? "+34600000000",opts.email ?? "approved@example.invalid","Libro","","","1","Recibido","","",id+"-1","both","1"]]})
  };
  const event = {
    source:{getId:()=>opts.id ?? "fixture-id"},triggerUid:opts.trigger ?? "test-trigger",value:"Recibido",oldValue:"Pendiente",
    range:{getSheet:()=>sheet,getColumn:()=>10,getRow:()=>2,getNumRows:()=>1,getNumColumns:()=>1}
  };
  return {values,issued,run:()=>runtime.lerRunFixturePilot_(event,services)};
}
const plain = v => JSON.parse(JSON.stringify(v));
test("pilot dispatches only two allowed channels, once, and stores HMACs rather than IDs",()=>{
  const f=fixture();
  assert.deepEqual(plain(f.run()),[{channel:"email",outcome:"accepted"},{channel:"whatsapp",outcome:"accepted"}]);
  assert.deepEqual(plain(f.run()),[{channel:"email",outcome:"duplicate"},{channel:"whatsapp",outcome:"duplicate"}]);
  assert.equal(f.issued.length,2);
  const keys=[...f.values.keys()].filter(x=>x.startsWith("LER_PILOT_LEDGER_V1_"));
  assert.equal(keys.length,2);
  for(const key of keys) {
    assert.match(key,/^LER_PILOT_LEDGER_V1_[A-Za-z0-9_-]{43}$/);
    assert.doesNotMatch(key,/PILOTO-FAKE|approved/);
    assert.equal(f.values.get(key),"accepted");
  }
});
test("rejects wrong mode, sheet, trigger, non-pilot order, arbitrary recipients and missing quota",()=>{
  for(const options of [{props:{LER_NOTICE_MODE:"production"}},{id:"real-id"},{trigger:"wrong-id"},
    {props:{LER_NOTICE_SPREADSHEET_ID:"fixture-id"}},{code:"ORDER123"},{email:"other@example.invalid"},
    {props:{LER_PILOT_TEST_WHATSAPP:""}},{emailQuota:0},{props:{LER_PILOT_LEDGER_KEY:"short"}},
    {props:{LER_PILOT_WA_TEMPLATE_RECIBIDO:"real_template"}}]) {
    const f=fixture(options); assert.equal(f.run(),undefined); assert.equal(f.issued.length,0);
  }
});
test("normalizes the WhatsApp international 00 prefix before exact recipient check",()=>{
  const f=fixture({phone:"0034 600 000 000"});
  assert.deepEqual(plain(f.run()).map(x=>x.outcome),["accepted","accepted"]);
  assert.equal(f.issued[1].address,"+34600000000");
});
test("lock contention or Properties quota error prevents all sends",()=>{
  for(const options of [{lockBusy:true},{ledgerQuota:true}]){
    const f=fixture(options);assert.deepEqual(plain(f.run()),[{outcome:"pilot-failed-closed"}]);
    assert.equal(f.issued.length,0);
  }
});
test("ambiguous response remains on the durable ledger and is never retried",()=>{
  const f=fixture({uncertain:true});
  assert.deepEqual(plain(f.run()).map(x=>x.outcome),["uncertain","uncertain"]);
  assert.deepEqual(plain(f.run()).map(x=>x.outcome),["duplicate","duplicate"]);
  assert.equal(f.issued.length,2);
});
