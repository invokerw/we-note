import {bindLocalCleanup, localCleanupOpen, noticeAfterVaultDelete} from "../../web/src/LocalCleanup";
import { bindUpdateSync, installingDesktopUpdate, siteBlocked } from "../../web/src/desktopUpdate";
import { savedVaultQueue } from "./save-sync.js";
import { accountVaults, invoke, preserveRenames } from "./server-request.js";
import { askAction } from "../../web/src/actionDialog";
import { rememberServer } from "./server-picker.js";
import { encryptRefresh, decryptRefresh } from "./session.js";

const el = (id) => document.getElementById(id);

let testOrigin;
const activeKey = () => testOrigin ? "mac-local-test-account" : "mac-active-account";
const settingsKey = (owner) => `${testOrigin ? "mac-local-test-library" : "mac-library"}:${owner}`;
const signInMessage = "测试包已保留本地笔记。请在个人设置中重新登录后同步。";
const read = (key) => JSON.parse(localStorage.getItem(key) || "null");
let account,
  library,
  session,
  mobile = false,
  refreshRequest,
  syncing,
  syncingSaved = false,
  choosing = false;
let pendingPath, editor = false;
const failures = new Map();
const savedVaults = savedVaultQueue({
  automatic: () => editor && library?.auto !== false && !!account,
  busy: () => !!syncing,
  synchronize: (vaults) => syncAll({ open: false, refresh: false, saved: vaults }),
});
function setAutomatic(enabled) {
  library.auto = enabled;
  if (!enabled) savedVaults.clear();
  persist();
}
const persist = () =>
  localStorage.setItem(settingsKey(account.owner), JSON.stringify(library));
const status = (message) => {
  el("status").textContent = message;
  window.dispatchEvent(new Event("sync-settings-updated"));
};
const available = () =>
  library.vaults.filter((v) => library.ready.includes(v.id));

function page(heading, description, actions = []) {
  el("heading").textContent = heading;
  el("login").hidden = !!account;
  el("storage-setup").hidden = !account;
  el("storage-description").textContent = description;
  for (const id of [
    "pick-storage",
    "create-separate",
    "retry-sync",
    "ready-editor",
    "mac-auto-label",
    "device-panel",
  ])
    el(id).hidden = !actions.includes(id);
  status("");
}
function displayStoragePath(path) {
  const prefix = "\\\\?\\";
  if (!path.startsWith(prefix)) return path;
  const suffix = path.slice(prefix.length);
  if (/^[a-z]:\\/i.test(suffix)) return suffix;
  if (/^UNC\\/i.test(suffix)) return "\\\\" + suffix.slice(4);
  return path;
}
function setup(message = "") {
  const previous = library.root ? `上次使用的位置：${displayStoragePath(library.root)}\n` : "";
  page(
    "选择笔记库存储位置",
    previous +
      `此账号的 ${library.vaults.length} 个笔记库将分别保存在这里。已绑定的旧版笔记库会连同本机修改一起复制到新位置。`,
    ["pick-storage"],
  );
  status(message);
}
function dashboard() {
  const actions = ["retry-sync", "mac-auto-label", "device-panel"];
  if (available().length) actions.push("ready-editor");

  el("retry-sync").textContent = failures.size
    ? "重试未完成的笔记库"
    : "同步所有笔记库";
  page(
    library.vaults.length ? "笔记库同步" : "创建第一个笔记库",
    displayStoragePath(library.root),
    actions,
  );
  el("mac-auto").checked = library.auto !== false;
  el("diagnostic").textContent = library.report || "尚无同步记录";
  status([...failures.values()].join("\n"));
}
function openEditor(id, initial) {
  const who = account;
  const actions = accountVaults(who.origin, () => access(who.owner));
  const books = available();
  const current =
    books.find((v) => v.id === id) ||
    books.find((v) => v.id === library.last) ||
    books[0];
  if (!current) {
    if (library.vaults.length) return;
    window.dispatchEvent(
      new CustomEvent("empty-notebooks", {
        detail: {
          email: who.email,
          root: displayStoragePath(library.root),
          logout,
          create: async (name) => {
            const created = await actions.create(name);
            if (account !== who) return;
            library.vaults = [created];
            persist();
            window.dispatchEvent(new Event("close-empty-notebooks"));
            await syncAll();
          },
        },
      }),
    );
    return;
  }
  const owner = who.owner;
  library.last = current.id;
  persist();
  editor = true;
  window.dispatchEvent(
    new CustomEvent("open-notebook", {
      detail: {
        vault: current.id,
        initial,
        name: current.name,
        account: account.email,
        origin: account.origin,
        owner,
        mobile,
        books,
        switchBook: async (id, _closeEditor, attempt) => {
          if (!library.ready.includes(id)) {
            attempt.setSyncing(true);
            // An in-flight refresh may have listed the account before this book was created.
            await syncing;
            if (who !== account) throw Error("账号已切换");
            if (!library.ready.includes(id)) await syncAll({open: false, onlyMissing: true});
          }
          if (who !== account || !available().some(book => book.id === id))
            throw Error(failures.get(id) || "笔记库尚未同步到此设备");
          const initial = await attempt.prepare();
          attempt.signal.throwIfAborted();
          if (who !== account || !available().some(book => book.id === id)) throw Error("笔记库已不可用");
          openEditor(id, initial);
        },
        vaultManager: testOrigin && !session ? undefined : {
          ...actions,
          rename: async (id, name) => {
            const updated = await actions.rename(id, name);
            if (who !== account) throw Error("账号已切换");
            library.vaults = library.vaults.map(book => book.id === id ? updated : book);
            persist();
            window.dispatchEvent(new CustomEvent("account-vaults-updated", {detail: {owner, books: available()}}));
            return updated;
          },
          remove: async (id, remaining, closeEditor) => {
            const deletedName = library.vaults.find(book => book.id === id)?.name || id;
            await actions.remove(id);
            await syncing;
            if (who !== account) return;
            library.vaults = remaining;
            library.ready = library.ready.filter(key => key !== id);
            library.finished = library.finished.filter(key => key !== id);
            if (library.devices) delete library.devices[id];
            failures.delete(id);
            const wasOpen = library.last === id;
            if (wasOpen) delete library.last;
            persist();
            if (wasOpen) {
              editor = false;
              closeEditor();
              if (available().length || !library.vaults.length) openEditor();
              else await syncAll({onlyMissing: true});
            } else window.dispatchEvent(new CustomEvent("account-vaults-updated", {detail: {owner, books: available()}}));
            void noticeAfterVaultDelete(id, deletedName);
          },
        },
        requiresLogin: !!testOrigin && !session,
        access: () => access(owner),
        logout,
        onSaved: (vault) => { if (account === who) savedVaults.saved(vault); },
        synchronize: () =>
          syncAll({ open: false }).then((ok) => ok && account?.owner === owner),
        syncSettings: {
          read: () => ({
            root: displayStoragePath(library.root),
            automatic: library.auto !== false,
            currentDevices: Object.values(library.devices || {}),
            busy: !!syncing,
            report: syncing ? el("status").textContent : (testOrigin && !session ? signInMessage : library.report || "尚无同步记录"),
            retry: !!failures.size,
          }),
          setAutomatic,
          sync: () => syncAll({open: false, onlyMissing: !!failures.size}),
        },
      },
    }),
  );
}
async function saveRefresh(who, refresh) {
  if (testOrigin) return;
  const saved = await encryptRefresh(who.owner, refresh);
  if (account !== who) return;
  who.credential = saved;
  localStorage.setItem(activeKey(), JSON.stringify(who));
}
async function access(owner) {
  const who = account;
  if (!who || owner !== who.owner) throw Error("请重新登录此账号");
  if (siteBlocked(who.origin)) throw Error("当前服务器要求升级客户端");
  if (testOrigin && !session?.refresh) throw Error(signInMessage);
  if (session?.expires > Date.now() + 60000) return session.token;
  if (!refreshRequest)
    refreshRequest = (async () => {
      if (!who.credential && !session?.refresh)
        throw Error("请退出后重新登录以继续同步");
      const refresh =
        session?.refresh || (await decryptRefresh(owner, who.credential));
      const next = await invoke("refresh", {
        origin: who.origin,
        token: refresh,
      });
      if (account !== who) throw Error("账号已切换");
      session = {
        token: next.access_token,
        refresh: next.refresh_token,
        expires: Date.parse(next.expires_at),
      };
      await saveRefresh(who, session.refresh).catch(() => {});
      return session.token;
    })().finally(() => {
      refreshRequest = null;
    });
  return refreshRequest;
}
async function syncAll({
  open = true,
  refresh = true,
  onlyMissing = false,
  saved,
} = {}) {
  if (testOrigin && !session) return false;
  if (syncing) {
    if (saved || !syncingSaved) return syncing;
    // A timer, reconnect or manual request covers every vault, even during a targeted upload.
    const who = account;
    await syncing;
    if (account !== who) return false;
    return syncAll({ open, refresh, onlyMissing });
  }
  if (installingDesktopUpdate() || siteBlocked(account?.origin)) return false;
  const who = account;
  if (!onlyMissing && !saved) {
    savedVaults.clear();
    library.finished = [];
  }
  if (!editor) library.complete = false;
  persist();
  const job = (async () => {
    if (!editor) page("正在同步笔记库", displayStoragePath(library.root));
    if (!saved) failures.clear();
    try {
      if (refresh) {
        const before = library.vaults;
        const result = await invoke("account_vaults", {
          origin: who.origin,
          token: await access(who.owner),
        });
        if (account !== who) return false;
        library.vaults = preserveRenames(result.vaults, before, library.vaults);
        library.ready = library.ready.filter((id) =>
          library.vaults.some((v) => v.id === id),
        );
      }
      const todo = library.vaults.filter(
        (v) => !library.paused?.includes(v.id) && (saved ? saved.has(v.id) : !onlyMissing || !library.finished.includes(v.id)),
      );
      for (const [index, vault] of todo.entries()) {
        if (account !== who) return false;
        status(`正在同步 ${index + 1}/${todo.length} · ${vault.name}`);
        try {
          const report = await invoke("sync", {
            owner: who.owner,
            origin: who.origin,
            token: await access(who.owner),
            vault: vault.id,
            name: vault.name,
            root: "",
          });
          if (account !== who) return false;
          failures.delete(vault.id);
          window.dispatchEvent(new CustomEvent("notebook-synced", {detail: vault.id}));
          library.devices ||= {};
          library.devices[vault.id] = report.device_id;
          if (!library.ready.includes(vault.id)) library.ready.push(vault.id);
          if (!library.finished.includes(vault.id))
            library.finished.push(vault.id);
          persist();
        } catch (e) {
          if (account !== who) return false;
          library.finished = library.finished.filter(id => id !== vault.id);
          failures.set(vault.id, `${vault.name}：${e}`);
        }
      }
    } catch (e) {
      if (account !== who) return false;
      failures.set("", String(e));
    }
    if (account !== who) return false;
    if (editor)
      window.dispatchEvent(
        new CustomEvent("account-vaults-updated", {
          detail: { owner: who.owner, books: available() },
        }),
      );
    if (!failures.size && !saved) library.complete = true;
    library.report = failures.size
      ? [...failures.values()].join("\n")
      : `上次同步 ${new Date().toLocaleString()} · ${saved ? saved.size : library.vaults.length} 个笔记库`;
    persist();
    if (!editor) {
      dashboard();
      if (open && !failures.size) openEditor();
    }
    return !failures.size;
  })();
  syncing = job;
  syncingSaved = !!saved;
  window.dispatchEvent(new Event("sync-settings-updated"));
  try {
    return await job;
  } finally {
    syncing = null;
    syncingSaved = false;
    queueMicrotask(() => savedVaults.finished());
    window.dispatchEvent(new Event("sync-settings-updated"));
  }
}
async function bind(path, separate) {
  if (choosing || !account) return;
  const who = account;
  choosing = true;
  try {
    path ||= await invoke("choose_storage");
    if (!path || who !== account) return;
    const root = await invoke("account_location", {
      owner: who.owner,
      path,
      separate,
    });
    if (who !== account) return;
    Object.assign(library, { root, ready: [], finished: [], complete: false });
    pendingPath = null;
    persist();
    await syncAll();
  } catch (e) {
    if (who !== account) return;
    setup(String(e));
    if (/已有文件|其他账号正在使用/.test(String(e))) {
      pendingPath = path;
      el("create-separate").hidden = false;
    }
  } finally {
    choosing = false;
  }
}
async function enter(restoring) {
  const who = account;
  const paused = await invoke("cleanup_paused", {owner: who.owner}).catch(() => null);
  if (account !== who) return;
  if (Array.isArray(paused)) {library.paused = paused; library.ready = library.ready.filter(id => !paused.includes(id));}
  if (restoring && testOrigin && !available().length) {
    await logout();
    return;
  }
  try {
    library.root = await invoke("account_location", { owner: who.owner });
  } catch (e) {
    if (testOrigin) {
      if (account === who) page("无法打开测试笔记目录", String(e));
      return;
    }
    if (mobile && !library.root) {
      try {
        const path = await invoke("choose_storage");
        if (!path) {
          if (account === who) setup();
          return;
        }
        await bind(path, false);
      } catch (error) {
        if (account === who) setup(String(error));
      }
      return;
    }
    if (account === who) setup(library.root ? String(e) : "");
    return;
  }
  if (account !== who) return;
  if (restoring && (library.complete || testOrigin) && available().length) {
    openEditor();
    if (!testOrigin && navigator.onLine) void syncAll({ open: false });
  } else {
    await syncAll({ refresh: restoring, onlyMissing: restoring });
  }
}
async function logout() {
  const who = account,
    token = session?.token;
  if (who) window.dispatchEvent(new CustomEvent("wenote-account-signout", {detail: [who.origin, who.owner]}));
  account = null;
  savedVaults.clear();
  localStorage.removeItem(activeKey());
  editor = false;
  page("登录 WeNote", "");
  el("login").inert = true;
  el("device-list").replaceChildren();
  if (who && token)
    void invoke("logout", { origin: who.origin, token }).catch(() => {});
  await Promise.allSettled([syncing, refreshRequest]);
  session = null;
  library = null;
  pendingPath = null;
  failures.clear();
  el("login").inert = false;
}
export async function start(localTestOrigin) {
  testOrigin = localTestOrigin;
  bindLocalCleanup(() => {
    if (!account) return;
    const who = account;
    return {
      ...who,
      access: () => access(who.owner),
      drain: async () => {
        await syncing;
      },
      changed: async (removed, resumed) => {
        if (who !== account) throw Error("账号已切换");
        savedVaults.clear();
        library.paused = [
          ...new Set([...(library.paused || []), ...removed]),
        ].filter((id) => id !== resumed);
        library.ready = library.ready.filter((id) => !removed.includes(id));
        library.finished = library.finished.filter(
          (id) => !removed.includes(id),
        );
        removed.forEach((id) => {
          failures.delete(id);
          if (library.devices) delete library.devices[id];
        });
        const close = removed.includes(library.last);
        if (close) {
          delete library.last;
          editor = false;
          window.dispatchEvent(new Event("close-empty-notebooks"));
        }
        persist();
        if (resumed) {
          const ok = await syncAll({ open: false, onlyMissing: true });
          if (!ok) throw Error(failures.get(resumed) || "请重试同步");
        }
        if (!editor) {
          dashboard();
          openEditor();
        } else
          window.dispatchEvent(
            new CustomEvent("account-vaults-updated", {
              detail: { owner: who.owner, books: available() },
            }),
          );
      },
    };
  });
  bindUpdateSync(async () => { await syncing; });
  mobile = await invoke("is_mobile").catch(() => false);
  el("login").onsubmit = async (event) => {
    event.preventDefault();
    if (el("login").inert) return;
    el("login").inert = true;
    try {
      const origin = testOrigin || el("origin").value;
      if (siteBlocked(origin)) throw Error("当前服务器要求升级客户端");
      const email = el("email").value.trim().toLowerCase();
      const result = await invoke("login", {
        origin,
        email,
        password: el("password").value,
      });
      account = { owner: result.owner, email, origin: new URL(origin).origin };
      if (!testOrigin) rememberServer(account.origin);
      el("password").value = "";
      session = {
        token: result.token,
        refresh: result.refresh,
        expires: Date.parse(result.expires),
      };
      library = read(settingsKey(account.owner)) || { ready: [], finished: [] };
      library.vaults = result.vaults;
      persist();
      localStorage.setItem(activeKey(), JSON.stringify(account));
      // This session remains usable when the WebView cannot persist a device key.
      await saveRefresh(account, result.refresh).catch(() => {});
      await enter(false);
    } catch (e) {
      status(String(e));
    } finally {
      el("login").inert = false;
    }
  };
  el("pick-storage").onclick = () => bind(null, false);
  el("create-separate").onclick = () => bind(pendingPath, true);
  el("retry-sync").onclick = () => {
    if (!failures.size) library.finished = [];
    return syncAll({ onlyMissing: !!failures.size });
  };
  el("ready-editor").onclick = () => openEditor();
  el("mac-logout").onclick = logout;
  el("mac-auto").onchange = () => setAutomatic(el("mac-auto").checked);
  el("devices").onclick = async () => {
    const who = account;
    try {
      const args = { origin: who.origin, token: await access(who.owner) };
      const { devices } = await invoke("devices", args);
      if (who !== account) return;
      el("device-list").replaceChildren(
        ...devices.map((d) => {
          const li = document.createElement("li");
          li.textContent = d.name + " · " + d.id;
          if (!Object.values(library.devices || {}).includes(d.id)) {
            const button = document.createElement("button");
            button.textContent = "移除";
            button.onclick = async () => {
              if (account === who && (await askAction(`移除设备 ${d.name}？`, "移除设备"))) {
                try {
                  await invoke("devices", { ...args, remove: d.id });
                  li.remove();
                } catch (e) {
                  status(String(e));
                }
              }
            };
            li.append(button);
          }
          return li;
        }),
      );
    } catch (e) {
      if (account === who) status(String(e));
    }
  };
  const online = () => {
    el("network").hidden = navigator.onLine;
  };
  window.addEventListener("online", () => {
    online();
    if (!localCleanupOpen() && editor && library.auto !== false) void syncAll({ open: false });
  });
  window.addEventListener("offline", online);
  setInterval(() => {
    if (!localCleanupOpen() && editor && library.auto !== false && navigator.onLine && !document.hidden)
      void syncAll({ open: false });
  }, 15000);
  online();
  account = read(activeKey());
  if (testOrigin && account) {
    const {owner, email, origin} = account;
    account = origin === testOrigin ? {owner, email, origin} : null;
    if (account) {
      el("email").value = email;
      localStorage.setItem(activeKey(), JSON.stringify(account));
    } else {
      localStorage.removeItem(activeKey());
    }
  }
  if (account && (library = read(settingsKey(account.owner)))) {
    if (!testOrigin) rememberServer(account.origin);
    await enter(true);
  } else {
    account = null;
    page("登录 WeNote", "");
  }
  el("login").inert = false;
}
