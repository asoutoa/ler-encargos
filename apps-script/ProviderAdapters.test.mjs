import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {test} from "node:test";

const create = runInNewContext(readFileSync(new URL("./ProviderAdapters.gs", import.meta.url), "utf8") + "\nlerCreateProviderSender_;");
const email = {channel:"email", address:"publico@example.test", text:"Tu encargo ya está en la tienda.", code:"ABC123", state:"Recibido"};
const whatsapp = {...email, channel:"whatsapp", address:"+34600000000"};
const config = {
  enabled:true, email:{enabled:true,from:"avisos@example.test"},
  whatsapp:{enabled:true,apiVersion:"v27.0",phoneNumberId:"1234567",accessToken:"fixture",templates:{Pedido:"ler_pedido",Recibido:"ler_recibido"}},
};
const fake = (code,data) => ({getResponseCode:()=>code,getContentText:()=>JSON.stringify(data)});

test("global and channel gates do not touch providers", () => {
  let calls = 0;
  const never = () => { calls++; throw Error("provider reached"); };
  const services = {email:never,fetch:never,effectiveEmail:never};
  assert.equal(create({...config,enabled:false},services)(email),false);
  assert.equal(create({...config,whatsapp:{...config.whatsapp,enabled:false}},services)(whatsapp),false);
  assert.equal(create(config,services)({...email,state:"Pendiente"}),false);
  assert.equal(calls,0);
});
test("email only uses the explicitly configured shop account and one recipient", () => {
  const sent=[]; const send=create(config,{effectiveEmail:()=>"avisos@example.test",email:m=>sent.push(m)});
  assert.equal(send({...email,address:"a@example.test,b@example.test"}),false);
  assert.equal(create(config,{effectiveEmail:()=>"otra@example.test",email:m=>sent.push(m)})(email),false);
  assert.equal(send(email),true);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,email.address);
  assert.match(sent[0].subject,/recoger/);
});
test("WhatsApp sends the right approved template and requires acknowledgement", () => {
  const bodies=[];
  const send=create(config,{fetch:(url,opt)=>{
    assert.equal(url,"https://graph.facebook.com/v27.0/1234567/messages");
    assert.equal(opt.followRedirects,false);
    bodies.push(JSON.parse(opt.payload));
    return fake(200,{messages:[{id:"wamid.fixture"}]});
  }});
  assert.equal(send({...whatsapp,state:"Pedido"}),true);
  assert.equal(send(whatsapp),true);
  assert.equal(send({...whatsapp,address:"600000000"}),false);
  assert.equal(bodies.map(x=>x.template.name).join(","),"ler_pedido,ler_recibido");
  assert.equal(bodies[0].template.components[0].parameters[0].text,email.code);
  assert.equal(bodies[0].to,"34600000000");
});
test("ambiguous response, provider rejection and errors never claim success or retry themselves", () => {
  for (const fetch of [()=>fake(200,{}),()=>fake(429,{}),()=>{throw Error("timeout");}]) {
    let calls=0;
    assert.equal(create(config,{fetch:(...args)=>{calls++;return fetch(...args);}})(whatsapp),false);
    assert.equal(calls,1);
  }
  assert.equal(create(config,{effectiveEmail:()=>"avisos@example.test",email:()=>{throw Error("fixture");}})(email),false);
});
