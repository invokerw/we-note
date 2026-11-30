import "./auth-style.js";

import { initServerPicker } from "./server-picker.js";

initServerPicker();
const invoke = window.__TAURI__.core.invoke;
const optional = (command) => invoke(command).catch(() => false);
Promise.all([
  invoke("account_storage_available"),
  optional("is_mobile"),
  optional("is_android"),
])
  .then(async ([supported, mobile, android]) => {
    if (mobile)
      document.documentElement.classList.add(android ? "android-client" : "ios-client");
    if (supported) await (await import("./desktop-storage.js")).start();
    else await import("./app.js");
  })
  .catch((error) => {
    document.getElementById("status").textContent = String(error);
  });
