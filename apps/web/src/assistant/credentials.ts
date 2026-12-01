import { checkedConfig, type Config } from "./policy.ts";

export const assistantSettingsPath = "/api/v1/me/assistant-settings";
const legacyKey = "wenote-assistant-model";
const blank: Config = { api: "openai-completions", baseUrl: "", model: "" };
let session: { owner: string; url: string; key: string } | undefined;

export function modelSettingsKey(owner: string) {
  return `${legacyKey}:${owner}`;
}
export type RemoteAssistantSettings = { model: Config; key: string };
export type AssistantSettingsStore = {
  load: () => Promise<RemoteAssistantSettings | null>;
  save: (model: Config, key: string) => Promise<void>;
  select: (model: Config) => Promise<void>;
};

export function readConfig(owner: string): Config {
  try {
    const slot = modelSettingsKey(owner);
    const local = localStorage.getItem(slot);
    if (!local) return JSON.parse(localStorage.getItem(legacyKey) || "null") ?? blank;
    const saved = JSON.parse(local);
    if ("savedKey" in saved) localStorage.setItem(slot, JSON.stringify({ model: saved.model }));
    return saved.model;
  } catch {
    return blank;
  }
}
export function clearCredential() {
  session = undefined;
}
export function readCredential(owner: string, url: string): string {
  return session?.owner === owner && session.url === url ? session.key : "";
}

function writeConfig(owner: string, model: Config) {
  const slot = modelSettingsKey(owner);
  const encoded = JSON.stringify({ model });
  if (localStorage.getItem(slot) !== encoded) localStorage.setItem(slot, encoded);
}

function applySettings(owner: string, model: Config, key: string) {
  writeConfig(owner, model);
  session = { owner, url: model.baseUrl, key };
}

export async function saveModel(
  owner: string, model: Config, key: string, persist?: AssistantSettingsStore["save"],
) {
  if (!owner) throw Error("请等待账号加载完成后保存。");
  const normalized = checkedConfig(model, false);
  await persist?.(normalized, key);
  applySettings(owner, normalized, key);
}

export function restoreAssistantSettings(owner: string, remote: RemoteAssistantSettings) {
  applySettings(owner, checkedConfig(remote.model, false), remote.key);
}

export function saveSelection(owner: string, connection: Config, id: string) {
  const saved = readConfig(owner);
  if (saved.baseUrl !== connection.baseUrl || saved.api !== connection.api) return;
  const model = { ...saved, model: id };
  writeConfig(owner, model);
  return model;
}
