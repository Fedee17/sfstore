// Mobile review 31/12/2026: a failed shipping calculation tells the buyer what to do, never a technical message.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

function load(file, modules = {}) {
  const exports = {};
  const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  new Function("require", "exports", ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(name => modules[name], exports);
  return exports;
}
const feedback = load("lib/checkout/feedback.ts");
const { postShippingAction } = load("lib/checkout/shipping-client.ts", { "./feedback": feedback });

async function outcome(fetchStub) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchStub;
  try { return await postShippingAction("/x", {}, "No pudimos calcular el envío.").catch(error => error.message); } finally { globalThis.fetch = original; }
}

test("each failure has its own message", async () => {
  const json = (body, status = 200) => async () => Response.json(body, { status });
  assert.deepEqual(await outcome(json({ rates: [] })), { rates: [] });
  assert.match(await outcome(json({ code: "CHECKOUT_INVALID_DESTINATION" }, 400)), /provincia, la localidad y el código postal/);
  assert.equal(await outcome(json({ code: "CHECKOUT_UNAVAILABLE" }, 503)), "No pudimos calcular el envío.");
  assert.equal(await outcome(async () => new Response("<html>", { status: 502 })), "No pudimos calcular el envío.");
  assert.equal(await outcome(async () => { throw new TypeError("Failed to fetch"); }), feedback.checkoutConnectionError);
});
