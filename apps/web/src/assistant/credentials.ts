import { deviceKey } from "../deviceKey.ts";
import { checkedConfig, type Config } from "./policy.ts";

export const assistantSettingsPath = "/api/v1/me/assistant-settings";
const legacyKey = "wenote-assistant-model";
const blank: Config = { api: "openai-completions", baseUrl: "", model: "" };
type Encrypted = { iv: number[]; data: number[] };
type Settings = { model: Config; savedKey?: Encrypted };
let session: { owner: string; url: string; key: string } | undefined;

export function modelSettingsKey(owner: string) {
  return `${legacyKey}:${owner}`;
}
function read(owner: string): Settings {
  const local = localStorage.getItem(modelSettingsKey(owner));
  if (local) return JSON.parse(local);
  return {
    model: JSON.parse(localStorage.getItem(legacyKey) || "null") ?? blank,
  };
}
export type RemoteAssistantSettings = { model: Config; key: string };
export type AssistantSettingsStore = {
  load: () => Promise<RemoteAssistantSettings | null>;
  save: (model: Config, key: string) => Promise<void>;
  select: (model: Config) => Promise<void>;
};

export function readConfig(owner: string): Config {
  try {
    return read(owner).model;
  } catch {
    return blank;
  }
}
export function clearCredential() {
  session = undefined;
}

function algorithm(owner: string, url: string, iv: Uint8Array<ArrayBuffer>) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: new TextEncoder().encode(JSON.stringify([owner, url])),
  };
}
export async function loadCredential(owner: string, url: string) {
  const saved = read(owner);
  if (owner && saved.savedKey && saved.model.baseUrl === url) {
    try {
      const { iv, data } = saved.savedKey;
      const wrappingKey = await deviceKey(false);
      const bytes = await crypto.subtle.decrypt(
        algorithm(owner, url, Uint8Array.from(iv)),
        wrappingKey,
        Uint8Array.from(data),
      );
      return { key: new TextDecoder().decode(bytes), remembered: true };
    } catch {
      throw Error(
        "无法读取本机密钥，请在「笔记助手 → 模型设置」重新填写 API Key 并保存。",
      );
    }
  }
  if (session?.owner === owner && session.url === url)
    return { key: session.key, remembered: false };
  return { key: "", remembered: false };
}
async function prepareSettings(
  owner: string,
  model: Config,
  key: string,
  remember: boolean,
) {
  if (!owner) throw Error("请等待账号加载完成后保存。");
  const normalized = checkedConfig(model, false);
  const next: Settings = { model: normalized };
  if (remember && key) {
    const previous = read(owner);
    if (previous.savedKey && previous.model.baseUrl === normalized.baseUrl) {
      const existing = await loadCredential(owner, normalized.baseUrl).catch(() => undefined);
      if (existing?.key === key) return { ...next, savedKey: previous.savedKey };
    }
    const wrappingKey = await deviceKey(true);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt(
      algorithm(owner, normalized.baseUrl, iv),
      wrappingKey,
      new TextEncoder().encode(key),
    );
    next.savedKey = { iv: [...iv], data: [...new Uint8Array(data)] };
  }
  return next;
}

function applySettings(owner: string, settings: Settings, key: string) {
  const slot = modelSettingsKey(owner);
  const encoded = JSON.stringify(settings);
  if (localStorage.getItem(slot) !== encoded) localStorage.setItem(slot, encoded);
  session = settings.savedKey ? undefined : { owner, url: settings.model.baseUrl, key };
}

export async function saveModel(
  owner: string, model: Config, key: string, remember: boolean,
  persist?: AssistantSettingsStore["save"],
) {
  const next = await prepareSettings(owner, model, key, remember);
  await persist?.(next.model, key);
  applySettings(owner, next, key);
}

export async function restoreAssistantSettings(
  owner: string, remote: RemoteAssistantSettings, active: () => boolean,
) {
  const saved = read(owner);
  const remember = !!saved.savedKey && saved.model.baseUrl === remote.model.baseUrl;
  const next = await prepareSettings(owner, remote.model, remote.key, remember);
  if (active()) applySettings(owner, next, remote.key);
}

export function saveSelection(owner: string, connection: Config, id: string) {
  const saved = read(owner);
  if (
    saved.model.baseUrl !== connection.baseUrl ||
    saved.model.api !== connection.api
  )
    return;
  saved.model = { ...saved.model, model: id };
  localStorage.setItem(modelSettingsKey(owner), JSON.stringify(saved));
  return saved.model;
}
