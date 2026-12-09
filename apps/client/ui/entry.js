import { mountLocalCleanup } from "../../web/src/LocalCleanup";
import { listenForDesktopClose } from "../../web/src/desktopClose";
import { startDesktopUpdates } from "../../web/src/desktopUpdate";
import { mountClientUpgrade } from "../../web/src/UpgradeDialog";
import "./auth-style.js";
import { syncMobileBars } from "./mobile-bars.js";

import { initServerPicker } from "./server-picker.js";

const invoke = window.__TAURI__.core.invoke;
const optional = (command) => invoke(command).catch(() => false);

async function start() {
  if (await mountLocalCleanup()) return;
  const testOrigin = await invoke("macos_local_test_origin");
  const origin = document.getElementById("origin");
  const switchServer = document.getElementById("switch-server");
  if (testOrigin) {
    origin.value = testOrigin;
    switchServer.hidden = true;
    document.getElementById("server-summary").textContent = `本地测试服务器 · ${testOrigin}`;
    document.title = "WeNote Local";
  } else {
    initServerPicker();
    void startDesktopUpdates();
  }
  mountClientUpgrade(document.getElementById("client-upgrade"), {
    origin, switchServer,
    check: value => invoke("client_upgrade", { origin: value }),
  });
  const [supported, mobile, android] = await Promise.all([
    invoke("account_storage_available"), optional("is_mobile"), optional("is_android"),
  ]);
  if (mobile) {
    document.documentElement.classList.add(android ? "android-client" : "ios-client");
    syncMobileBars(invoke);
  }
  if (!mobile && !android) {
    await listenForDesktopClose().catch(error => {
      document.getElementById("status").textContent = `窗口关闭提醒初始化失败：${error}`;
    });
  }
  if (supported) await (await import("./desktop-storage.js")).start(testOrigin);
  else await import("./app.js");
}
start().catch(error => { document.getElementById("status").textContent = String(error); });
