import {bindLocalCleanup, localCleanupOpen, noticeAfterVaultDelete} from "../../web/src/LocalCleanup";
import { savedVaultQueue } from "./save-sync.js";
import { accountVaults, invoke, preserveRenames } from "./server-request.js";
import { mountClientChoice } from "../../web/src/clientChoice";
import { askAction } from "../../web/src/actionDialog";
import { rememberServer } from "./server-picker.js";
const byId = (id) => document.getElementById(id);

let android = false,
  background = false;
const mobile = (action, payload = {}) =>
  invoke("mobile_control", { action, payload });
let refreshToken = "",
  expires = 0;
let sessionOrigin = "";
let cleanupOwner = "";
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
let cachedVaults = new Set();
let devicesByVault = {};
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
  if (!enabled) savedVaults.clear();
  localStorage.setItem(autoKey(), String(enabled));
}
byId("auto").onchange = () => setAutomatic(byId("auto").checked);
const reportKey = (vault = vaultPicker.value) =>
  "sync-report:" +
  JSON.stringify([sessionOrigin, vault]);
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
  cleanupOwner = session.owner || "";
  restoredBinding = session.generation || "";
  restoreAutomatic();
  cachedVaults = new Set(session.ready || (session.vault ? [session.vault] : []));
  devicesByVault = session.devices || {};
  const books = session.vaults || [{ id: session.vault, name: session.name }];
  vaultPicker.setOptions(bookOptions(books));
  backgroundMode(session.background ?? true);
  const selected = books.find(book => book.id === session.vault && cachedVaults.has(book.id))
    || books.find(book => cachedVaults.has(book.id));
  if (selected) {
    vaultPicker.value = readyVault = selected.id;
    if (selected.id !== session.vault) await saveVaults({vault: selected.id, name: selected.name});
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
        origin, owner:session.owner, account: email.toLowerCase(), token: session.token,
        refresh: session.refresh, expires: Date.parse(session.expires), vaults: session.vaults,
      });
    } else {
      refreshToken = session.refresh;
      expires = Date.parse(session.expires);
    }
    token = session.token;
    accountEmail = email.toLowerCase();
    cleanupOwner = session.owner || "";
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
  if (!vault.options.length) {
    window.dispatchEvent(new CustomEvent("empty-notebooks", {
      detail: {
        email: accountEmail,
        root: android ? "此设备的应用存储空间" : "创建后选择本地笔记目录",
        logout: () => byId("logout").click(),
        create: async (name) => {
          const book = await accountVaults(sessionOrigin, access).create(name);
          vault.setOptions(bookOptions([book]));
          window.dispatchEvent(new Event("close-empty-notebooks"));
          if (!android) { restoreFolder(); toggleSettings(true); return; }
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
  if (!android) return;
  if (vault.options.length > 1) {
    const previous = localStorage.getItem(preferredVaultKey());
    if (vault.options.some(option => option.value === previous)) vault.value = previous;
  }
  await openSelected();
}
async function openSelected() {
  if (busy || !token || !vaultPicker.value) return;
  if (readyVault !== vaultPicker.value) {
    const ok = await sync();
    if (!ok && !cachedVaults.has(vaultPicker.value)) {
      if (!navigator.onLine) status("当前离线，请联网后重试同步。");
      if (opening) byId("sync-submit").textContent = "重试同步";
      return;
    }
  }
  if (opening) toggleSettings(true);
  openEditor();
}
let pendingSync;
let saveSession = {};
const savedVaults = savedVaultQueue({
  automatic: () => !!token && byId("auto").checked,
  busy: () => !!pendingSync,
  synchronize: sync,
});
function sync(requested) {
  if (!pendingSync) {
    const vaults = savedVaults.take();
    for (const id of requested || [vaultPicker.value]) vaults.add(id);
    const job = async () => {
      if (android) return synchronize();
      let ok = true;
      for (const id of vaults) {
        if (!await synchronize(id)) ok = false;
      }
      return ok;
    };
    pendingSync = job().finally(() => {
      pendingSync = undefined;
      savedVaults.finished();
    });
  }
  return pendingSync;
}
async function syncAndroidAccount() {
  const before = accountBooks();
  const {vaults: incoming, reports, errors, paused = []} = await invoke("sync_android_account", {origin: sessionOrigin, token: await access()});
  const vaults = preserveRenames(incoming, before, accountBooks());
  const ready = vaults.filter(book => !paused.includes(book.id) && (reports[book.id] || cachedVaults.has(book.id)));
  const readyIds = new Set(ready.map(book => book.id));
  const messages = [];
  let uploaded = 0, downloaded = 0;
  for (const book of vaults) {
    const result = reports[book.id];
    if (!result) { if (errors[book.id]) messages.push(`${book.name} · ${errors[book.id]}`); continue; }
    uploaded += result.uploaded;
    downloaded += result.downloaded;
    devicesByVault[book.id] = result.device_id;
    for (const path of result.conflicts) messages.push(`${book.name} · 已保留冲突副本 ${path}`);
    window.dispatchEvent(new CustomEvent("notebook-synced", {detail: book.id}));
  }
  // A refresh must not switch an open editor, even if its access has just changed.
  const current = vaultPicker.value;
  const selected = opening && !readyIds.has(current) && ready.length ? ready[0].id : current;
  const selectedBook = ready.find(book => book.id === selected);
  // Restore reads names from vaults. After opening, only navigation may change the saved selection.
  const selection = opening && selectedBook ? {vault: selected, name: selectedBook.name} : {};
  await saveVaults({...selection, vaults, ready: [...readyIds], devices: devicesByVault});
  cachedVaults = readyIds;
  vaultPicker.setOptions(bookOptions(vaults), opening ? selected : vaultPicker.value);
  if (selection.vault) {
    readyVault = selected;
    localStorage.setItem(preferredVaultKey(), selected);
  }
  window.dispatchEvent(new CustomEvent("account-vaults-updated", {detail: {books: ready}}));
  const summary = `上次同步 ${new Date().toLocaleTimeString()} · ${Object.keys(reports).length}/${vaults.length} 个笔记库 · 上传 ${uploaded} · 下载 ${downloaded}`;
  const report = [summary, ...messages].join("\n");
  status(report);
  byId("diagnostic").textContent = report;
  localStorage.setItem(reportKey(), report);
  return Object.keys(errors).length === 0 && !!selectedBook;
}
async function synchronize(vault = vaultPicker.value) {
  if (
    busy ||
    !token ||
    (!android && !vault)
  )
    return;
  const selected = vault === vaultPicker.value;
  const root = android ? "" : selected ? byId("root").value : localStorage.getItem("folder:" + vault);
  if (!android && !root?.trim()) { status("请输入本地笔记目录。"); return false; }
  if (!navigator.onLine) { status("当前离线，请联网后重试同步。"); return false; }
  busy = true;
  vaultPicker.disabled = true;
  byId("sync-submit").disabled = true;
  status("正在同步…");
  try {
    if (android) return await syncAndroidAccount();
    const result = await invoke("sync", {
      origin: sessionOrigin,
      token: await access(),
      vault,
      root,
    });
    if (selected) {
      // Single-folder clients sync files by ID, so fetch display names separately.
      const before = accountBooks();
      const incoming = await accountVaults(sessionOrigin, access).list().catch(() => null);
      if (incoming?.some(book => book.id === vault)) {
        const books = preserveRenames(incoming, before, accountBooks());
        vaultPicker.setOptions(bookOptions(books), vault);
        window.dispatchEvent(new CustomEvent("account-vaults-updated", {detail: {books}}));
      }
      localStorage.setItem("vault-name:" + vault, vaultPicker.label);
      localStorage.setItem("folder:" + vault, root);
      localStorage.setItem("last-notebook", vault);
      byId("open-editor").hidden = opening;
    }
    const report =
      `上次同步 ${new Date().toLocaleTimeString()} · 上传 ${result.uploaded} · 下载 ${result.downloaded}` +
      (result.conflicts.length
        ? "\n已保留冲突副本\n" + result.conflicts.join("\n")
        : "") +
      ` · 版本 ${result.revision}`;
    localStorage.setItem(reportKey(vault), report);
    localStorage.setItem(reportKey(vault) + ":device", result.device_id);
    if (selected) {
      status(report);
      byId("diagnostic").textContent = report;
    }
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
  savedVaults.clear();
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
  saveSession = {};
  savedVaults.clear();
  window.dispatchEvent(new CustomEvent("wenote-account-signout", {detail: [sessionOrigin, accountEmail || restoredBinding]}));
  token = "";
  sessionOrigin = "";
  refreshToken = "";
  readyVault = "";
  cachedVaults.clear();
  devicesByVault = {};
  restoredBinding = "";
  accountEmail = "";
  if (android) vaultPicker.setOptions([]);
  toggleSettings(false);
  byId("auto").checked = false;
  byId("login").hidden = false;
  status("");
};
function syncInForeground() {
  if (localCleanupOpen()) return;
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
function openEditor(initial) {
  const session = saveSession;
  const actions = accountVaults(sessionOrigin, async () => {
    if (session !== saveSession) throw Error("账号已切换");
    return access();
  });
  if (android && (!token || !readyVault || readyVault !== vaultPicker.value)) return;
  const vault = token
    ? vaultPicker.value
    : localStorage.getItem("last-notebook");
  window.dispatchEvent(
    new CustomEvent("open-notebook", {
      detail: {
        vault,
        initial,
        name: (token && vaultPicker.label) || localStorage.getItem("vault-name:" + vault) || vault,
        onSaved: (id) => { if (session === saveSession) savedVaults.saved(id); },
        synchronize: sync,
        syncSettings: token ? {
          read: () => ({
            root: android ? "此设备的应用存储空间" : byId("root").value,
            automatic: byId("auto").checked,
            background,
            currentDevices: [...Object.values(devicesByVault), localStorage.getItem(reportKey() + ":device")],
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
        books: token ? accountBooks().filter(book => !android || cachedVaults.has(book.id)) : undefined,
        vaultManager: token ? {
          list: actions.list,
          create: async name => {
            const book = await actions.create(name);
            if (session !== saveSession) throw Error("账号已切换");
            if (!android) vaultPicker.setOptions(bookOptions([...accountBooks(), book]), vaultPicker.value);
            return book;
          },
          rename: async (id, name) => {
            const updated = await actions.rename(id, name);
            if (session !== saveSession) throw Error("账号已切换");
            const books = accountBooks().map(book => book.id === id ? updated : book);
            vaultPicker.setOptions(bookOptions(books), vaultPicker.value);
            if (android) {
              await saveVaults(id === vaultPicker.value ? {vault: id, name: updated.name} : {})
                .catch(error => status(`笔记库已重命名，本机同步状态保存失败：${error}`));
            } else if (localStorage.getItem("last-notebook") === id) {
              localStorage.setItem("vault-name:" + id, updated.name);
            }
            if (session !== saveSession) throw Error("账号已切换");
            const ready = books.filter(book => !android || cachedVaults.has(book.id));
            window.dispatchEvent(new CustomEvent("account-vaults-updated", {detail: {books: ready}}));
            return updated;
          },
          remove: async (id, remaining, closeEditor) => {
            const deletedName = accountBooks().find(book => book.id === id)?.name || id;
            await actions.remove(id);
            await pendingSync;
            if (session !== saveSession) return;
            cachedVaults.delete(id);
            delete devicesByVault[id];
            const ready = remaining.filter(book => !android || cachedVaults.has(book.id));
            const next = ready.find(book => book.id === vaultPicker.value) || ready[0];
            vaultPicker.setOptions(bookOptions(remaining), next?.id || remaining[0]?.id || "");
            if (android) {
              readyVault = next?.id || "";
              localStorage.setItem(preferredVaultKey(), readyVault);
              await saveVaults({ready: [...cachedVaults], devices: devicesByVault,
                ...(next ? {vault:next.id, name:next.name} : {clearSelection:true})})
                .catch(error => status(`笔记库已删除，本机同步状态保存失败：${error}`));
            } else if (localStorage.getItem("last-notebook") === id) {
              localStorage.removeItem("last-notebook");
              byId("open-editor").hidden = true;
            }
            if (vault === id) {
              closeEditor();
              if (next && android) openEditor();
              else { restoreFolder(); await enterLibrary(); }
            } else window.dispatchEvent(new CustomEvent("account-vaults-updated", {detail:{books:ready}}));
            void noticeAfterVaultDelete(id, deletedName);
          },
        } : undefined,
        refreshBooks: android ? async () => {
          const {vaults} = await invoke("account_vaults", {origin: sessionOrigin, token: await access()});
          const known = accountBooks();
          if (vaults.length !== known.length || vaults.some((book, index) => book.id !== known[index].id || book.name !== known[index].name)) await sync();
          return accountBooks().filter(book => cachedVaults.has(book.id));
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
async function switchAndroidBook(id, _closeEditor, attempt) {
  const session = saveSession;
  if (!cachedVaults.has(id)) {
    attempt.setSyncing(true);
    await pendingSync;
    attempt.signal.throwIfAborted();
    if (token && session === saveSession && !cachedVaults.has(id)) await sync();
  }
  if (!token || session !== saveSession || !cachedVaults.has(id)) throw Error("笔记库尚未同步到此设备");
  const initial = await attempt.prepare();
  attempt.signal.throwIfAborted();
  const book = accountBooks().find(book => book.id === id);
  if (!book || session !== saveSession || !cachedVaults.has(id)) throw Error("笔记库已不可用");
  await mobile("updateVaults", {origin:sessionOrigin, vault:id, name:book.name});
  attempt.signal.throwIfAborted();
  if (session !== saveSession) throw Error("账号已切换");
  vaultPicker.value = readyVault = id;
  localStorage.setItem(preferredVaultKey(), id);
  openEditor(initial);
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
  busy = true;
  try {
    if (enable) {
      await mobile("enable", {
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

bindLocalCleanup(() => {
  if (!token) return;
  const active = saveSession;
  return {
    owner: cleanupOwner,
    origin: sessionOrigin,
    email: accountEmail,
    access,
    drain: async () => {
      await pendingSync;
    },
    changed: async (removed, resumed, folder) => {
      if (active !== saveSession) throw Error("账号已切换");
      savedVaults.clear();
      const selected = vaultPicker.value;
      for (const id of removed) {
        cachedVaults.delete(id);
        delete devicesByVault[id];
      }
      if (removed.includes(localStorage.getItem("last-notebook")))
        localStorage.removeItem("last-notebook");
      if (android) {
        const next =
          accountBooks().find(
            (b) => b.id === selected && cachedVaults.has(b.id),
          ) || accountBooks().find((b) => cachedVaults.has(b.id));
        await saveVaults({
          ready: [...cachedVaults],
          devices: devicesByVault,
          ...(next
            ? { vault: next.id, name: next.name }
            : { clearSelection: true }),
        });
        readyVault = next?.id || "";
        if (next) vaultPicker.value = next.id;
      }
      if (removed.includes(selected)) {
        window.dispatchEvent(new Event("close-empty-notebooks"));
        toggleSettings(true);
        if (android && readyVault) openEditor();
      }
      if (resumed) {
        vaultPicker.value = resumed;
        if (!android && folder)
          localStorage.setItem("folder:" + resumed, folder);
        restoreFolder();
        if (!(await sync())) throw Error("请检查本地目录并重试同步");
      }
      window.dispatchEvent(
        new CustomEvent("account-vaults-updated", {
          detail: {
            books: accountBooks().filter(
              (b) => !android || cachedVaults.has(b.id),
            ),
          },
        }),
      );
    },
  };
});
