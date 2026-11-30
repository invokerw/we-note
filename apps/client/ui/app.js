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
};
const entry = document.querySelector(".sync-entry");
let opening = false;
let readyVault = "";
const preferredVaultKey = () =>
  "android-vault:" + JSON.stringify([sessionOrigin, accountEmail]);
function restoreFolder() {
  byId("root").value = android ? "" : localStorage.getItem("folder:" + byId("vault").value) || "";
}
byId("vault").onchange = () => {
  restoreFolder();
  byId("diagnostic").textContent = lastReport();
};
const reportKey = () =>
  "sync-report:" +
  JSON.stringify([sessionOrigin, byId("vault").value]);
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
  byId("vault").disabled = background && !opening;
  byId("heading").textContent = opening ? "打开笔记库" : on ? "设备与同步" : "登录 WeNote";
  byId("vault-label").hidden = opening && byId("vault").length < 2;
  byId("sync-submit").textContent = opening ? "打开笔记库" : "立即同步";
  byId("open-editor").hidden = !on || opening;
  byId("network").textContent = on ? "当前离线，可以继续编辑本地笔记。" : "当前离线，请联网登录。";
}
function backgroundMode(on) {
  background = on;
  byId("background").checked = on;
  byId("vault").disabled = on;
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
  const books = session.vaults || [{ id: session.vault, name: session.name }];
  byId("vault").replaceChildren(...books.map(book => new Option(book.name, book.id)));
  backgroundMode(session.background ?? true);
  if (session.vault && books.some(book => book.id === session.vault)) {
    byId("vault").value = readyVault = session.vault;
    toggleSettings(true);
    byId("diagnostic").textContent = session.diagnostic || lastReport();
    openEditor();
  } else await enterLibrary();
}
const initialized = initialize().catch((e) => status(String(e)))
  .finally(() => { byId("login").inert = false; });
function network() {
  byId("network").hidden = navigator.onLine;
  if (!opening && navigator.onLine && byId("auto").checked) sync();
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
    rememberServer(origin);
    byId("password").value = "";
    byId("vault").replaceChildren(
      ...session.vaults.map((v) => new Option(v.name, v.id)),
    );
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
  return Array.from(byId("vault").options, option => ({id: option.value, name: option.text}));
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
  const vault = byId("vault");
  toggleSettings(true, android);
  if (!android) {
    if (!vault.length) status("请先在网页创建笔记库，再返回这里同步。");
    return;
  }
  if (!vault.length) {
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
          vault.add(new Option(book.name, book.id));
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
  if (vault.length > 1) {
    const previous = localStorage.getItem(preferredVaultKey());
    if (![...vault.options].some(option => option.value === previous)) return;
    vault.value = previous;
  }
  await openSelected();
}
async function openSelected() {
  if (busy || !token || !byId("vault").value) return;
  if (readyVault !== byId("vault").value) {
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
async function sync() {
  if (
    !navigator.onLine ||
    busy ||
    !token ||
    !byId("vault").value ||
    !byId("settings").reportValidity()
  )
    return;
  busy = true;
  const vault = byId("vault").value,
    root = android ? "" : byId("root").value;
  byId("vault").disabled = true;
  byId("sync-submit").disabled = true;
  status("正在同步…");
  try {
    const result = await invoke("sync", {
      origin: sessionOrigin,
      token: await access(),
      vault,
      root,
    });
    localStorage.setItem("vault-name:" + vault, byId("vault").selectedOptions[0].text);
    if (android) {
      if (readyVault !== vault) await saveVaults({vault, name: byId("vault").selectedOptions[0].text});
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
    return true;
  } catch (error) {
    status(String(error));
    byId("diagnostic").textContent = String(error) + "\n" + lastReport();
    return false;
  } finally {
    byId("vault").disabled = background && !opening;
    byId("sync-submit").disabled = false;
    busy = false;
  }
}
byId("settings").onsubmit = (event) => {
  event.preventDefault();
  if (opening) void openSelected();
  else void sync();
};
byId("logout").onclick = async () => {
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
  if (android) byId("vault").replaceChildren();
  toggleSettings(false);
  byId("auto").checked = false;
  byId("login").hidden = false;
  status("");
};
setInterval(() => {
  if (!opening && byId("auto").checked) sync();
}, 15000);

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
  if (android && (!token || !readyVault || readyVault !== byId("vault").value)) return;
  const vault = token
    ? byId("vault").value
    : localStorage.getItem("last-notebook");
  window.dispatchEvent(
    new CustomEvent("open-notebook", {
      detail: {
        vault,
        name: (token && byId("vault").selectedOptions[0]?.text) || localStorage.getItem("vault-name:" + vault) || vault,
        synchronize: sync,
        account: token ? accountEmail : "local",
        origin: sessionOrigin,
        restoredBinding: token && !accountEmail ? restoredBinding : "",
        android,
        books: android ? accountBooks() : undefined,
        refreshBooks: android ? async () => {
          const { vaults } = await invoke("account_vaults", {origin: sessionOrigin, token: await access()});
          return vaults;
        } : undefined,
        switchBook: android ? switchAndroidBook : undefined,
        access: async () => {
          if (vault !== byId("vault").value)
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
  byId("vault").replaceChildren(...books.map(book => new Option(book.name, book.id)));
  byId("vault").value = id;
  toggleSettings(true, true);
  void openSelected();
}
byId("open-editor").onclick = () => {
  void initialized
    .then(() => android ? openSelected() : openEditor())
    .catch(error => status(String(error)));
};

byId("background").onchange = async () => {
  const enable = byId("background").checked;
  backgroundMode(background);
  if (busy) return;
  if (enable) {
    const vault = byId("vault").value;
    if (
      !navigator.onLine ||
      !(await sync()) ||
      readyVault !== vault
    )
      return;
  }
  busy = true;
  try {
    if (enable) {
      await mobile("enable", {
        vault: byId("vault").value,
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
};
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
        btn.onclick = () => {
          if (
            confirm("移除设备 " + d.id + "？该设备的现有绑定将无法继续同步。")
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
