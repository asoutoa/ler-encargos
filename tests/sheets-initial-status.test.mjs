import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";

import { exportOrder } from "../lib/sheets.ts";

test("exports new lines as Pendiente without changing the order or row IDs", async (t) => {
  const priorConfig = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const priorId = process.env.GOOGLE_SHEETS_ID;
  t.after(() => {
    if (priorConfig === undefined) delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    else process.env.GOOGLE_SERVICE_ACCOUNT_JSON = priorConfig;
    if (priorId === undefined) delete process.env.GOOGLE_SHEETS_ID;
    else process.env.GOOGLE_SHEETS_ID = priorId;
  });
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    client_email: "ler-test@example.invalid", private_key: privateKey,
  });
  process.env.GOOGLE_SHEETS_ID = "fixture-sheet";

  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push({ url, init });
    if (requests.length === 1) {
      assert.equal(url, "https://oauth2.googleapis.com/token");
      return Response.json({ access_token: "mock-token" });
    }
    assert.equal(requests.length, 2);
    assert.match(url, /^https:\/\/sheets\.googleapis\.com\/v4\/spreadsheets\/fixture-sheet\/values\/Encargos!A:[A-Z]+:append\?/);
    return Response.json({});
  });

  await exportOrder("ABC123", {
    name: "Cliente ficticio", phone: "600000001", email: "fixture@example.invalid",
  }, [
    { title: "Primer libro", quantity: 1 },
    { title: "Segundo libro", quantity: 2 },
  ]);

  assert.equal(requests.length, 2);
  const { values } = JSON.parse(requests[1].init.body);
  assert.deepEqual(values.map((row) => [row[0], row[5], row[8], row[9], row[12]]), [
    ["ABC123", "Primer libro", 1, "Pendiente", "ABC123-1"],
    ["ABC123", "Segundo libro", 2, "Pendiente", "ABC123-2"],
  ]);
});
