// Native commands return display strings on failure. Read the selected server's
// structured policy again in case its minimum changed during an open session.
export async function invoke(command, args) {
  try {
    return await window.__TAURI__.core.invoke(command, args);
  } catch (error) {
    const origin = document.getElementById('origin');
    if (args?.origin && args.origin === origin.value && navigator.onLine) {
      origin.dispatchEvent(new Event('change'));
    }
    throw error;
  }
}

export function accountVaults(origin, access) {
  async function request(action) {
    if (!navigator.onLine) throw Error("当前离线，请联网后管理笔记库");
    return invoke("account_vaults", {origin, token: await access(), ...action});
  }
  return {
    list: async () => (await request({})).vaults,
    create: name => request({create: name}),
    remove: id => request({remove: id}),
  };
}
