import { mountClientChoice } from "../../web/src/clientChoice";
import { askAction } from "../../web/src/actionDialog";
import { rememberServer } from "./server-picker.js";
const byId = (id) => document.getElementById(id);
const invoke = window.__TAURI__.core.invoke;
let android = false,
  background = false;
const mobile = (action, payload = {}) =>
  invoke("mobile_control", { action, payload });
let refreshToken = "",
  expires = 0;
let sessionOrigin = "";
let accountEmail = "", restoredBinding = "";
let token = "",
  busy = false;
const status = (s) => {
  byId("status").textContent = s;
  window.dispatchEvent(new Event("sync-settings-updated"));
};
const entry = document.querySelector(".sync-entry");
let opening = false;
let readyVault = "";
const preferredVaultKey = () =>
  "android-vault:" + JSON.stringify([sessionOrigin, accountEmail]);
const vaultPicker = mountClientChoice(byId("vault-choice"), "vault", "笔记库", () => {
  restoreFolder();
  byId("diagnostic").textContent = lastReport();
});
const bookOptions = books => books.map(book => ({value: book.id, label: book.name}));
function restoreFolder() {
  byId("root").value = android ? "" : localStorage.getItem("folder:" + vaultPicker.value) || "";
}
const autoKey = () => "foreground-sync:" + JSON.stringify([sessionOrigin, accountEmail || restoredBinding]);
function restoreAutomatic() {
  byId("auto").checked = localStorage.getItem(autoKey()) !== "false";
}
function setAutomatic(enabled) {
  byId("auto").checked = enabled;
  localStorage.setItem(autoKey(), String(enabled));
}
byId("auto").onchange = () => setAutomatic(byId("auto").checked);
const reportKey = () =>
  "sync-report:" +
  JSON.stringify([sessionOrigin, vaultPicker.value]);
const lastReport = () => localStorage.getItem(reportKey()) || "尚无同步记录";
function toggleSettings(on, preparing = false) {
  opening = preparing;
  byId("login").hidden = on;
  byId("settings").hidden = !on;
  byId("device-panel").hidden = !on || opening;
  byId("device-list").replaceChildren();
  byId("diagnostic").textContent = on ? lastReport() : "";
  entry.classList.toggle("android-authenticated", android && on);
  if (!android) return;
  entry.classList.toggle("android-opening", opening);
  vaultPicker.disabled = background && !opening;
  byId("heading").textContent = opening ? "打开笔记库" : on ? "设备与同步" : "登录 WeNote";
  byId("vault-label").hidden = opening && vaultPicker.options.length < 2;
  byId("sync-submit").textContent = opening ? "打开笔记库" : "立即同步";
  byId("open-editor").hidden = !on || opening;
  byId("network").textContent = on ? "当前离线，可以继续编辑本地笔记。" : "当前离线，请联网登录。";
}
function backgroundMode(on) {
  background = on;
  byId("background").checked = on;
  vaultPicker.disabled = on;
}
async function initialize() {
  android = await invoke("is_android");
  if (!android) {
    byId("heading").textContent = "桌面同步";
    const recent = await invoke("recent_notebook");
    if (recent) {
      localStorage.setItem("last-notebook", recent.vault);
      if (!localStorage.getItem("origin")) rememberServer(recent.origin);
    }
    byId("open-editor").hidden = !localStorage.getItem("last-notebook");
    return;
  }
  document.documentElement.classList.add("android-client");
  byId("open-editor").textContent = "打开笔记";
  byId("heading").after(byId("open-editor"));
  byId("folder-label").hidden = true;
  byId("root").required = false;
  byId("background-label").hidden = false;
  toggleSettings(false);
  const session = await mobile("restore");
  if (!session?.token) return;
  sessionOrigin = session.origin;
  rememberServer(sessionOrigin);
  token = session.token;
  accountEmail = session.account || "";
  restoredBinding = session.generation || "";
  restoreAutomatic();
  const books = session.vaults || [{ id: session.vault, name: session.name }];
  vaultPicker.setOptions(bookOptions(books));
  backgroundMode(session.background ?? true);
  if (session.vault && books.some(book => book.id === session.vault)) {
    vaultPicker.value = readyVault = session.vault;
    toggleSettings(true);
    byId("diagnostic").textContent = session.diagnostic || lastReport();
    openEditor();
    if (navigator.onLine) void sync();
  } else await enterLibrary();
}
const initialized = initialize().catch((e) => status(String(e)))
  .finally(() => { byId("login").inert = false; });
function network() {
  byId("network").hidden = navigator.onLine;
  syncInForeground();
}
window.addEventListener("online", network);
window.addEventListener("offline", network);
network();
byId("login").onsubmit = async (event) => {
  event.preventDefault();
  await initialized;
  if (busy || token) return;
  busy = true;
  byId("login").inert = true;
  try {
    const origin = byId("origin").value;
    const email = byId("email").value.trim();
    const session = await invoke("login", {
      origin,
      email,
      password: byId("password").value,
    });

    if (android) {
      await mobile("startSession", {
        origin, account: email.toLowerCase(), token: session.token,
        refresh: session.refresh, expires: Date.parse(session.expires), vaults: session.vaults,
      });
    } else {
      refreshToken = session.refresh;
      expires = Date.parse(session.expires);
    }
    token = session.token;
    accountEmail = email.toLowerCase();
    sessionOrigin = origin;
    restoreAutomatic();
    rememberServer(origin);
    byId("password").value = "";
    vaultPicker.setOptions(bookOptions(session.vaults));
    restoreFolder();
  } catch (error) {
    status(String(error));
    return;
  } finally {
    byId("login").inert = false;
    busy = false;
  }
  await enterLibrary();
};
function accountBooks() {
  return vaultPicker.options.map(option => ({id: option.value, name: option.label}));
}
function saveVaults(selection = {}) {
  return mobile("updateVaults", {
    origin: sessionOrigin,
    vaults: accountBooks(),
    ...selection,
  });
}
async function enterLibrary() {
  status("");
  const vault = vaultPicker;
  toggleSettings(true, android);
  if (!android) {
    if (!vault.options.length) status("请先在网页创建笔记库，再返回这里同步。");
    return;
  }
  if (!vault.options.length) {
    window.dispatchEvent(new CustomEvent("empty-notebooks", {
      detail: {
        email: accountEmail,
        root: "此设备的应用存储空间",
        logout: () => byId("logout").click(),
        create: async (name) => {
          const book = await invoke("account_vaults", {
            origin: sessionOrigin,
            token: await access(),
            create: name,
          });
          vault.setOptions(bookOptions([book]));
          window.dispatchEvent(new Event("close-empty-notebooks"));
          try {
            await saveVaults();
          } catch (error) {
            status(String(error));
          }
          await openSelected();
        },
      },
    }));
    return;
  }
  if (vault.options.length > 1) {
    const previous = localStorage.getItem(preferredVaultKey());
    if (![...vault.options].some(option => option.value === previous)) return;
    vault.value = previous;
  }
  await openSelected();
}
async function openSelected() {
  if (busy || !token || !vaultPicker.value) return;
  if (readyVault !== vaultPicker.value) {
    const ok = await sync();
    if (!ok) {
      if (!navigator.onLine) status("当前离线，请联网后重试同步。");
      if (opening) byId("sync-submit").textContent = "重试同步";
      return;
    }
  }
  if (opening) toggleSettings(true);
  openEditor();
}
let pendingSync;
function sync() {
  if (!pendingSync) pendingSync = synchronize().finally(() => { pendingSync = undefined; });
  return pendingSync;
}
async function synchronize() {
  if (
    busy ||
    !token ||
    !vaultPicker.value
  )
    return;
  if (!android && !byId("root").value.trim()) { status("请输入本地笔记目录。"); return false; }
  if (!navigator.onLine) { status("当前离线，请联网后重试同步。"); return false; }
  busy = true;
  const vault = vaultPicker.value,
    root = android ? "" : byId("root").value;
  vaultPicker.disabled = true;
  byId("sync-submit").disabled = true;
  status("正在同步…");
  try {
    const result = await invoke("sync", {
      origin: sessionOrigin,
      token: await access(),
      vault,
      root,
    });
    localStorage.setItem("vault-name:" + vault, vaultPicker.label);
    if (android) {
      if (readyVault !== vault) await saveVaults({vault, name: vaultPicker.label});
      readyVault = vault;
      localStorage.setItem(preferredVaultKey(), vault);
    } else {
      localStorage.setItem("folder:" + vault, root);
      localStorage.setItem("last-notebook", vault);
    }
    byId("open-editor").hidden = opening;
    const report =
      `上次同步 ${new Date().toLocaleTimeString()} · 上传 ${result.uploaded} · 下载 ${result.downloaded}` +
      (result.conflicts.length
        ? "\n已保留冲突副本\n" + result.conflicts.join("\n")
        : "") +
      ` · 版本 ${result.revision}`;
    status(report);
    localStorage.setItem(reportKey(), report);
    localStorage.setItem(reportKey() + ":device", result.device_id);
    byId("diagnostic").textContent = report;
    window.dispatchEvent(new CustomEvent("notebook-synced", {detail: vault}));
    return true;
  } catch (error) {
    status(String(error));
    byId("diagnostic").textContent = String(error) + "\n" + lastReport();
    return false;
  } finally {
    vaultPicker.disabled = background && !opening;
    byId("sync-submit").disabled = false;
    busy = false;
    window.dispatchEvent(new Event("sync-settings-updated"));
  }
}
byId("settings").onsubmit = (event) => {
  event.preventDefault();
  if (opening) void openSelected();
  else void sync();
};
byId("logout").onclick = async () => {
  await pendingSync;
  if (busy || !token) return;
  if (android) {
    busy = true;
    try {
      const session = await mobile("signOut");
      token = session?.token || token;
      backgroundMode(false);
    } catch (e) {
      status(String(e));
      return;
    } finally {
      busy = false;
    }
  }
  void invoke("logout", { origin: sessionOrigin, token }).catch(
    () => {},
  );
  token = "";
  sessionOrigin = "";
  refreshToken = "";
  readyVault = "";
  restoredBinding = "";
  accountEmail = "";
  if (android) vaultPicker.setOptions([]);
  toggleSettings(false);
  byId("auto").checked = false;
  byId("login").hidden = false;
  status("");
};
function syncInForeground() {
  if (entry.hidden && token && navigator.onLine && !document.hidden && byId("auto").checked) void sync();
}
setInterval(syncInForeground, 15000);

let renewal;
async function access() {
  if (!token) throw Error("请登录笔记库以访问在线资源");
  if (android) return (await mobile("access")).token;
  if (Date.now() + 60000 < expires) return token;
  if (!renewal) {
    const original = refreshToken;
    renewal = invoke("refresh", {
      origin: sessionOrigin,
      token: original,
    })
      .then((s) => {
        if (refreshToken !== original) throw Error("账户已切换");
        token = s.access_token;
        refreshToken = s.refresh_token;
        expires = Date.parse(s.expires_at);
        return token;
      })
      .finally(() => {
        renewal = undefined;
      });
  }
  return renewal;
}
function openEditor() {
  if (android && (!token || !readyVault || readyVault !== vaultPicker.value)) return;
  const vault = token
    ? vaultPicker.value
    : localStorage.getItem("last-notebook");
  window.dispatchEvent(
    new CustomEvent("open-notebook", {
      detail: {
        vault,
        name: (token && vaultPicker.label) || localStorage.getItem("vault-name:" + vault) || vault,
        synchronize: sync,
        syncSettings: token ? {
          read: () => ({
            root: android ? "此设备的应用存储空间" : byId("root").value,
            automatic: byId("auto").checked,
            background,
            currentDevices: [localStorage.getItem(reportKey() + ":device")],
            busy,
            report: byId("status").textContent || byId("diagnostic").textContent || lastReport(),
          }),
          setRoot: android ? undefined : value => { byId("root").value = value; },
          setAutomatic,
          setBackground: android ? setBackground : undefined,
          diagnostics: android ? async () => background ? (await mobile("restore"))?.diagnostic : "" : undefined,
          sync,
        } : undefined,
        account: token ? accountEmail : "local",
        origin: sessionOrigin,
        restoredBinding: token && !accountEmail ? restoredBinding : "",
        android,
        books: token ? accountBooks() : undefined,
        refreshBooks: android ? async () => {
          const { vaults } = await invoke("account_vaults", {origin: sessionOrigin, token: await access()});
          return vaults;
        } : undefined,
        switchBook: android ? switchAndroidBook : (id, closeEditor) => {
          if (busy) throw Error("正在同步，请稍后再切换笔记库。");
          closeEditor();
          vaultPicker.value = id;
          restoreFolder();
          toggleSettings(true);
          status("");
        },
        access: async () => {
          if (vault !== vaultPicker.value)
            throw Error("请登录这个笔记库以访问在线资源");
          return access();
        },
      },
    }),
  );
}
function switchAndroidBook(id, closeEditor, books) {
  if (busy) throw Error("正在同步，请稍后再切换笔记库。");
  closeEditor();
  vaultPicker.setOptions(bookOptions(books), id);
  toggleSettings(true, true);
  void openSelected();
}
byId("open-editor").onclick = () => {
  void initialized
    .then(() => android ? openSelected() : openEditor())
    .catch(error => status(String(error)));
};

byId("background").onchange = () => setBackground(byId("background").checked);
async function setBackground(enable) {
  backgroundMode(background);
  if (busy) return;
  if (enable) {
    const vault = vaultPicker.value;
    if (
      !(await sync()) ||
      readyVault !== vault
    )
      return;
  }
  busy = true;
  try {
    if (enable) {
      await mobile("enable", {
        vault: vaultPicker.value,
        origin: sessionOrigin,
      });
    } else {
      await mobile("disable");
    }
    backgroundMode(enable);
  } catch (e) {
    status(String(e));
  } finally {
    busy = false;
  }
}
byId("devices").onclick = async () => {
  async function show(remove) {
    const origin = sessionOrigin;
    const { devices } = await invoke("devices", {
      origin,
      token: await access(),
      remove,
    });
    byId("device-list").replaceChildren(
      ...devices.map((d) => {
        const li = document.createElement("li");
        li.textContent = d.name + " · " + d.id;
        if (d.id === localStorage.getItem(reportKey() + ":device")) {
          li.append(" · 当前设备");
          return li;
        }
        const btn = document.createElement("button");
        btn.textContent = "移除";
        btn.onclick = async () => {
          if (
            (await askAction("移除设备 " + d.id + "？该设备的现有绑定将无法继续同步。", "移除设备"))
          )
            show(d.id).catch((e) => status(String(e)));
        };
        li.append(btn);
        return li;
      }),
    );
    if (background) {
      const s = await mobile("restore");
      byId("diagnostic").textContent = [lastReport(), s?.diagnostic]
        .filter(Boolean)
        .join("\n");
    }
  }
  try {
    await show(null);
  } catch (e) {
    status(String(e));
  }
};
