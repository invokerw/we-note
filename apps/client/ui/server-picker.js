import { mountClientChoice } from "../../web/src/clientChoice";
const el = id => document.getElementById(id);
const originField = el("origin");
const defaultOrigin = originField.defaultValue;
const storageKey = "wenote-custom-servers";
const list = mountClientChoice(el("server-choice"), "server-list", "已保存的服务器", () => {
  el("delete-server").disabled = list.value === defaultOrigin;
});
const dialog = el("server-dialog");
const address = el("server-url");
const servers = new Map([[defaultOrigin, { address: defaultOrigin, name: "WeNote 默认服务器" }]]);

// Match the service roots accepted by sync-core's Api::new.
function serviceOrigin(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
      url.href !== url.origin + "/") return null;
  return url.origin;
}

function saveList() {
  const saved = [...servers.values()].filter(server => server.address !== defaultOrigin);
  localStorage.setItem(storageKey, JSON.stringify(saved));
}

function select(origin) {
  const server = servers.get(origin);
  const changed = originField.value !== server.address;
  if (changed) el("password").value = "";
  // Older sync bindings and per-account preferences use the original spelling.
  originField.value = server.address;
  if (changed) originField.dispatchEvent(new Event("change"));
  const host = new URL(origin).host;
  const name = server.name;
  const summary = el("server-summary");
  summary.textContent = name || host;
  if (name) {
    const detail = document.createElement("small");
    detail.textContent = host;
    summary.append(detail);
  }
}

export function rememberServer(value) {
  const origin = serviceOrigin(value);
  if (!origin) return;
  const existing = servers.get(origin);
  if (existing?.address !== value) {
    servers.set(origin, { address: value, name: existing?.name || "" });
    saveList();
  }
  select(origin);
  localStorage.setItem("origin", value);
}

function showChoices() {
  list.setOptions(Array.from(servers, ([origin, { name }]) => ({
    label: name ? `${name} · ${origin}` : origin, value: origin,
  })), serviceOrigin(originField.value));
  el("delete-server").disabled = list.value === defaultOrigin;
}

export function initServerPicker() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Recover from invalid stored data. */ }
  if (Array.isArray(saved)) {
    for (const item of saved) {
      const origin = serviceOrigin(item?.address);
      if (!origin || typeof item.name !== "string") continue;
      const name = origin === defaultOrigin ? servers.get(defaultOrigin).name : item.name;
      servers.set(origin, { address: item.address, name });
    }
  }
  select(defaultOrigin);
  rememberServer(localStorage.getItem("origin"));
  el("switch-server").onclick = () => {
    showChoices();
    el("add-server").reset();
    address.setCustomValidity("");
    dialog.showModal();
  };
  el("close-servers").onclick = () => dialog.close();
  el("use-server").onclick = () => {
    select(list.value);
    dialog.close();
  };
  el("delete-server").onclick = () => {
    const removed = list.value;
    if (removed === defaultOrigin) return;
    servers.delete(removed);
    if (serviceOrigin(localStorage.getItem("origin")) === removed) localStorage.setItem("origin", defaultOrigin);
    if (serviceOrigin(originField.value) === removed) select(defaultOrigin);
    saveList();
    showChoices();
  };
  address.oninput = () => address.setCustomValidity("");
  el("add-server").onsubmit = event => {
    event.preventDefault();
    const origin = serviceOrigin(address.value.trim());
    if (!origin) {
      address.setCustomValidity("请输入 HTTPS 服务器根地址。本机调试可用 http://localhost 或回环 IP。");
      address.reportValidity();
      return;
    }
    const name = el("server-name").value.trim();
    if (origin !== defaultOrigin) {
      const previous = servers.get(origin);
      servers.set(origin, { address: previous?.address || origin, name: name || previous?.name || "" });
      saveList();
    }
    select(origin);
    dialog.close();
  };
}
