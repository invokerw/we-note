// Bundled only into the disposable rehearsal app by desktop-update-install.py.
(async () => {
  const config = window.rehearsalConfig;
  const { feed, origin, root, email, password, vault } = config;
  async function invoke(command, args) {
    try {
      return await window.__TAURI__.core.invoke(command, args);
    } catch (error) {
      throw Error(`${args?.operation?.action || command}: ${error}`);
    }
  }
  async function report(event, detail = '') {
    console.info('rehearsal', event);
    const response = await fetch(`${feed}/${event}`, { method: 'POST', body: detail });
    if (!response.ok) throw Error(`Could not report ${event} (${response.status})`);
  }
  try {
    await report('opened');
    const { current } = await invoke('client_upgrade', { origin });
    const file = 'offline.md';
    const notebook = (owner, action, args = {}) =>
      invoke('notebook', { owner, vault, operation: { action, ...args } });
    if (current === '1.2.1') {
      const { owner, token, refresh } = await invoke('login', { origin, email, password });
      // The released client can migrate an existing vault, including its cached attachments.
      await invoke('sync', { vault, origin, token, root: config.legacyRoot });
      const image = await notebook(null, 'stage_image', {
        name: 'dot.png', media: 'image/png', data: config.image,
      });
      const directory = await invoke('account_location', { owner, path: root });
      await invoke('sync', { owner, vault, origin, token, name: 'Rehearsal', root: '' });
      const { hash } = await notebook(owner, 'read_bytes', { path: file });
      await notebook(owner, 'save', {
        path: file,
        base: hash,
        text: `Offline edit\n\n![dot](${image})\n`,
      });
      localStorage.setItem('rehearsal', JSON.stringify({ owner, refresh, image, directory }));
      await report('baseline-ready');
      return;
    }
    const info = await invoke('desktop_update_info');
    const { owner, refresh, image, directory } = JSON.parse(localStorage.getItem('rehearsal'));
    const location = await invoke('account_location', { owner });
    const { data } = await notebook(owner, 'read_bytes', { path: file });
    if (location !== directory || !atob(data).includes('Offline edit') || info.previous)
      throw Error('Local state did not survive app replacement');
    const cached = await notebook(owner, 'image', { url: image, token: '' });
    if (cached.data !== config.image) throw Error('Offline attachment was not preserved');
    if (info.current === '1.3.0') {
      const restaged = await notebook(owner, 'stage_image', {
        name: 'dot.png', media: 'image/png', data: config.image,
      });
      if (restaged !== image) throw Error('Could not update the migrated attachment cache');
      await report('manual-upgrade-verified');
      const target = await invoke('desktop_update_check');
      if (target?.version !== '1.3.1') throw Error('Missing signed update');
      const download = () =>
        invoke('desktop_update_download', {
          version: target.version,
          progress: new window.__TAURI__.core.Channel(),
        });
      async function mustReject(action) {
        try {
          await action();
        } catch {
          return;
        }
        throw Error('Unexpected update acceptance');
      }
      await report('corrupt');
      await mustReject(download);
      await report('stable');
      await download();
      await report('withdraw');
      const install = () =>
        invoke('desktop_update_install', { version: target.version, minimum: '1.3.1' });
      await mustReject(install);
      await report('stable');
      await invoke('desktop_update_check');
      await download();
      await report('offline');
      await install();
    } else if (info.current === '1.3.1') {
      const session = await invoke('refresh', { origin, token: refresh });
      await invoke('sync', {
        owner,
        vault,
        origin,
        token: session.access_token,
        name: 'Rehearsal',
        root: '',
      });
      await report('passed', location);
    } else throw Error('Unexpected running version: ' + info.current);
  } catch (e) {
    document.body.textContent = String(e);
    await report('failed', e?.message || String(e));
  }
})();
