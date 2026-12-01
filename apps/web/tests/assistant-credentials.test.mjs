import test from "node:test";
import assert from "node:assert/strict";
import { saveModel, restoreAssistantSettings, loadCredential, readConfig } from "../src/assistant/credentials.ts";

test("a fresh device restores the latest account credential in memory", async () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const model = { api: "openai-responses", baseUrl: "https://model.test/v1", model: "chosen", webSearch: true };
  let remote;
  await saveModel("old", model, "synthetic-secret", false, async (model, key) => { remote = { model, key }; });
  await restoreAssistantSettings("new", remote, () => true);
  assert.deepEqual(readConfig("new"), model);
  assert.deepEqual(await loadCredential("new", model.baseUrl), { key: remote.key, remembered: false });
  assert.equal((await loadCredential("other", model.baseUrl)).key, "");
  assert.equal((await loadCredential("new", "https://other.test")).key, "");
  assert.equal([...values.values()].some(value => value.includes(remote.key)), false);
  await restoreAssistantSettings("new", { ...remote, key: "rotated" }, () => true);
  await restoreAssistantSettings("new", remote, () => false);
  assert.equal((await loadCredential("new", model.baseUrl)).key, "rotated");
  await restoreAssistantSettings("new", { ...remote, key: "" }, () => true);
  assert.equal((await loadCredential("new", model.baseUrl)).key, "");
});
