import { startDesktopUpdates } from "../../web/src/desktopUpdate";
import { mountClientUpgrade } from "../../web/src/UpgradeDialog";
import "./auth-style.js";
import { syncMobileBars } from "./mobile-bars.js";

import { initServerPicker } from "./server-picker.js";

initServerPicker();
void startDesktopUpdates();
mountClientUpgrade(document.getElementById("client-upgrade"), {
  origin: document.getElementById("origin"),
  switchServer: document.getElementById("switch-server"),
  check: origin => window.__TAURI__.core.invoke("client_upgrade", { origin }),
});
const invoke = window.__TAURI__.core.invoke;
const optional = (command) => invoke(command).catch(() => false);
Promise.all([
  invoke("account_storage_available"),
  optional("is_mobile"),
  optional("is_android"),
])
  .then(async ([supported, mobile, android]) => {
    if (mobile) {
      document.documentElement.classList.add(android ? "android-client" : "ios-client");
      syncMobileBars(invoke);
    }
    if (supported) await (await import("./desktop-storage.js")).start();
    else await import("./app.js");
  })
  .catch((error) => {
    document.getElementById("status").textContent = String(error);
  });
