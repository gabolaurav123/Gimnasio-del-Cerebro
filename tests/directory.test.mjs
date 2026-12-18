import assert from "node:assert/strict";
import test from "node:test";
import { fromMessage, fromForm, senderPhone, normalized } from "../lib/inbox/intake.mjs";

test("procesa datos expresos sin guardar texto libre del chat",()=>{
  const item=fromMessage("Me llamo María Pérez, vivo en Colombia. Mi correo es HOLA+qr@example.org. Mi teléfono es +57 310 555 1212.\nCiudad: Medellín.\nConsulta privada", "Nombre del perfil");
  assert.equal(item.email,"hola+qr@example.org");
  assert.equal(item.country,"Colombia");
  assert.equal(item.name,"María Pérez");
  assert.equal(item.phone,"+57 310 555 1212");
  assert.match(item.notes || "", /Medellín/);
  assert.doesNotMatch(JSON.stringify(item),/privada/);
  assert.equal(fromMessage("Soy de Perú").country,"Perú");
  assert.equal(fromMessage("País: AR").country,"Argentina");
  assert.equal(fromMessage("Chile").country,"Chile");
  assert.equal(fromMessage("Hola soy Marcos de Colombia").country,"Colombia");
  assert.equal(fromMessage("soy paciente","Perfil").name,"Perfil");
  assert.equal(fromMessage("el pedido 12345678 llegó").phone,"");
});
test("distingue teléfono, identificador privado de WhatsApp y grupos",()=>{
  assert.equal(senderPhone("12345678901234@lid"),"");
  assert.equal(senderPhone("12345678@g.us"),"");
  assert.equal(senderPhone("987654321@lid","123456789:1@s.whatsapp.net"),"123456789");
  assert.throws(()=>normalized({email:"dato erróneo"},true));
});
test("los campos del formulario de Meta conservan país y nombre",()=>{
  const data=fromForm([{name:"first_name",values:["Ana"]},{name:"last_name",values:["Pérez"]},{name:"phone_number",values:["12345678"]},{name:"country",values:["BO"]}]);
  assert.equal(data.country,"Bolivia");
  assert.equal(data.name,"Ana Pérez");
  assert.equal(data.phone,"12345678");
});
