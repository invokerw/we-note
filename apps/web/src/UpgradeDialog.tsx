import { Button, ConfigProvider, Modal, Typography, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { useColorScheme } from './appearance';
import { request, upgradeEvent, type UpgradeNotice } from './api';
import { CLIENT_VERSION } from './clientVersion';

type NativeCheck = {
  origin: HTMLInputElement;
  check: (origin: string) => Promise<UpgradeNotice>;
  switchServer: HTMLButtonElement;
};

async function webCheck(): Promise<UpgradeNotice> {
  const config = await (await request('', '/api/v1/config')).json();
  return { version: config.recommended_client_version, url: config.upgrade_url, current: CLIENT_VERSION };
}

function dismissalKey(origin: string, version?: string) {
  return `wenote-upgrade-later:${JSON.stringify([origin, version])}`;
}

export function UpgradeDialog({ native }: { native?: NativeCheck }) {
  const scheme = useColorScheme();
  const [notice, setNotice] = useState<(UpgradeNotice & { origin: string })>();
  useEffect(() => {
    let sequence = 0;
    let origin = '';
    async function check() {
      const current = ++sequence;
      const selected = native?.origin.value || location.origin;
      if (selected !== origin) setNotice(undefined);
      origin = selected;
      try {
        const result = native ? await native.check(selected) : await webCheck();
        if (current !== sequence) return;
        const show = result.required || (result.version && !sessionStorage.getItem(dismissalKey(origin, result.version)));
        setNotice(show ? { ...result, origin } : undefined);
      } catch { /* Offline or legacy server. Preserve any confirmed requirement. */ }
    }
    function requireUpgrade(event: Event) {
      ++sequence; // A concurrent successful config response may predate this rejection.
      setNotice({ ...(event as CustomEvent<UpgradeNotice>).detail, origin });
    }
    const resume = () => { if (!document.hidden) void check(); };
    window.addEventListener(upgradeEvent, requireUpgrade);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', resume);
    native?.origin.addEventListener('change', check);
    void check();
    return () => {
      ++sequence;
      window.removeEventListener(upgradeEvent, requireUpgrade);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', resume);
      native?.origin.removeEventListener('change', check);
    };
  }, [native]);

  if (!notice) return null;
  const { required, version, current, url } = notice;
  const download = typeof url === 'string' && /^https?:\/\//i.test(url) ? url : undefined;
  function later() {
    if (!notice || notice.required) return;
    sessionStorage.setItem(dismissalKey(notice.origin, notice.version), '1');
    setNotice(undefined);
  }
  return <ConfigProvider locale={zhCN} theme={{algorithm: scheme === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm}}>
    <Modal open centered zIndex={4000} title={required ? '需要升级 WeNote' : '发现新版 WeNote'}
      closable={!required} keyboard={!required} mask={{closable: !required}} onCancel={later} footer={[
        !required && <Button key="later" onClick={later}>稍后再说</Button>,
        required && native?.switchServer.offsetWidth ? <Button key="switch" onClick={() => native.switchServer.click()}>切换服务器</Button> : null,
        download && !native && <Button key="download" href={download} target="_blank" rel="noopener noreferrer">下载新版客户端</Button>,
        !native && <Button key="reload" type="primary" onClick={() => location.reload()}>刷新网页版</Button>,
        native && required && <Button key="retry" onClick={() => native.origin.dispatchEvent(new Event('change'))}>重新检查</Button>,
      ]}>
      <p>{required ? `此服务器需要${version ? ` WeNote ${version} 或更高版本` : '新版 WeNote'}，请升级后再连接。` : `服务器已更新至 WeNote ${version}，你可以继续使用当前版本。`}</p>
      {current && <p>当前客户端版本 {current}</p>}
      {native && (download ? <><p>复制下载地址，在浏览器中打开并安装新版。</p><Typography.Paragraph copyable style={{overflowWrap: 'anywhere'}}>{download}</Typography.Paragraph></> : <p>请联系服务器管理员获取新版安装包。</p>)}
    </Modal>
  </ConfigProvider>;
}

export function mountClientUpgrade(host: HTMLElement, native: NativeCheck) {
  createRoot(host).render(<UpgradeDialog native={native} />);
}
