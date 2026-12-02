import test from "node:test";
import assert from "node:assert/strict";
import { saveModel, restoreAssistantSettings, readCredential, readConfig, clearCredential } from "../src/assistant/credentials.ts";

test("a fresh device restores the latest account credential in memory", async () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const model = { api: "openai-responses", baseUrl: "https://model.test/v1", model: "chosen", webSearch: true };
  let remote;
  await saveModel("old", model, "synthetic-secret", async (model, key) => { remote = { model, key }; });
  restoreAssistantSettings("new", remote);
  assert.deepEqual(readConfig("new"), model);
  assert.equal(readCredential("new", model.baseUrl), remote.key);
  assert.equal(readCredential("other", model.baseUrl), "");
  assert.equal(readCredential("new", "https://other.test"), "");
  assert.equal([...values.values()].some(value => value.includes(remote.key)), false);
  restoreAssistantSettings("new", { ...remote, key: "rotated" });
  assert.equal(readCredential("new", model.baseUrl), "rotated");
  clearCredential();
  assert.equal(readCredential("new", model.baseUrl), "");
  restoreAssistantSettings("new", remote);
  restoreAssistantSettings("new", { ...remote, key: "" });
  assert.equal(readCredential("new", model.baseUrl), "");
});

test("opening a legacy device configuration discards its saved key and preserves its model", () => {
  const model = { api: "openai-completions", baseUrl: "https://legacy.test/v1", model: "legacy" };
  const slot = "wenote-assistant-model:alice";
  const values = new Map([[slot, JSON.stringify({ model, savedKey: { iv: [1], data: [2] } })]]);
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readConfig("alice"), model);
  assert.deepEqual(JSON.parse(values.get(slot)), { model });
});
