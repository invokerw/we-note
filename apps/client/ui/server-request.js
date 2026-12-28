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

// A sync can finish with a list fetched before a rename was acknowledged.
// Only preserve names changed during this request. Membership still comes from the server.
export function preserveRenames(incoming, before, current) {
  if (before === current) return incoming;
  const names = new Map(before.map(book => [book.id, book.name]));
  const changed = new Map();
  for (const {id, name} of current) {
    if (names.has(id) && names.get(id) !== name) changed.set(id, name);
  }
  return incoming.map(book => changed.has(book.id) ? {...book, name: changed.get(book.id)} : book);
}

export function accountVaults(origin, access) {
  async function request(action) {
    if (!navigator.onLine) throw Error("当前离线，请联网后管理笔记库");
    return invoke("account_vaults", {origin, token: await access(), ...action});
  }
  return {
    list: async () => (await request({})).vaults,
    create: name => request({create: name}),
    rename: (id, name) => request({rename: {id, name}}),
    remove: id => request({remove: id}),
  };
}
