import { Button, ConfigProvider, Modal, Typography, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { createRoot } from 'react-dom/client';
import { DesktopUpdatePanel } from './DesktopUpdatePanel';
import { checkDesktopUpdate, meetsVersion, setSiteUpgrade, useDesktopUpdate } from './desktopUpdate';
import { useEffect, useState } from 'react';
import { useColorScheme } from './appearance';
type UpgradeNotice = { required?: boolean; version?: string; current?: string; url?: string };

type NativeCheck = {
  origin: HTMLInputElement;
  check: (origin: string) => Promise<UpgradeNotice>;
  switchServer: HTMLButtonElement;
};

function dismissalKey(origin: string, version?: string) {
  return `wenote-upgrade-later:${JSON.stringify([origin, version])}`;
}

function UpgradeDialog({ native }: { native: NativeCheck }) {
  const scheme = useColorScheme();
  const desktop = useDesktopUpdate();
  const [details, setDetails] = useState(false);
  const [localSite, setLocalSite] = useState('');
  const [dismissed, setDismissed] = useState('');
  const login = document.getElementById('check-desktop-update') as HTMLButtonElement | null;
  useEffect(() => {
    if (!login || !desktop.info) return;
    login.hidden = false;
    const open = () => {
      setDetails(true);
      void checkDesktopUpdate();
    };
    login.addEventListener('click', open);
    return () => {
      login.hidden = true;
      login.removeEventListener('click', open);
    };
  }, [login, desktop.info]);
  const [notice, setNotice] = useState<UpgradeNotice & { origin: string }>();
  useEffect(() => {
    let sequence = 0;
    let origin = '';
    async function check() {
      const current = ++sequence;
      const selected = native.origin.value;
      if (selected !== origin) {
        setNotice(undefined);
        setSiteUpgrade(selected);
        setLocalSite('');
      }
      origin = selected;
      try {
        const result = await native.check(selected);
        if (current !== sequence) return;
        setSiteUpgrade(selected, result);
        const show =
          result.required ||
          (result.version && !sessionStorage.getItem(dismissalKey(origin, result.version)));
        setNotice(show ? { ...result, origin } : undefined);
      } catch {
        /* Offline or legacy server. Preserve any confirmed requirement. */
      }
    }
    const resume = () => {
      if (!document.hidden) void check();
    };
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', resume);
    native.origin.addEventListener('change', check);
    void check();
    return () => {
      ++sequence;
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', resume);
      native.origin.removeEventListener('change', check);
    };
  }, [native]);

  const siteKey = JSON.stringify([notice?.origin, notice?.version]);
  useEffect(() => {
    const edit = () => {
      setDetails(false);
      if (notice?.required) setLocalSite(siteKey);
    };
    window.addEventListener('desktop-update-edit', edit);
    return () => window.removeEventListener('desktop-update-edit', edit);
  }, [siteKey, notice?.required]);
  if (desktop.info) {
    const required = notice?.required;
    const mandatory = !!required && localSite !== siteKey;
    const openBook = desktop.editorOpen;
    const offered = desktop.policy?.version || desktop.candidate?.version;
    const offerKey = dismissalKey(
      desktop.policy?.version ? desktop.origin || 'stable' : 'stable',
      offered,
    );
    const hint =
      offered &&
      !details &&
      !mandatory &&
      !required &&
      dismissed !== offerKey &&
      !sessionStorage.getItem(offerKey);
    const manual = notice?.url && /^https?:\/\//i.test(notice.url) ? notice.url : undefined;
    const themeConfig = { algorithm: scheme === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm };
    return (
      <ConfigProvider locale={zhCN} theme={themeConfig}>
        {hint && (
          <aside className="desktop-update-notice" aria-label="可用更新">
            <span>
              {desktop.candidate?.ready &&
              (!desktop.policy?.version ||
                meetsVersion(desktop.candidate.version, desktop.policy.version))
                ? `新版已就绪 · ${desktop.candidate.version}`
                : `发现新版 · ${offered}`}
            </span>
            <Button size="small" onClick={() => setDetails(true)}>
              查看更新
            </Button>
            <Button
              size="small"
              type="text"
              onClick={() => {
                sessionStorage.setItem(offerKey, '1');
                setDismissed(offerKey);
              }}
            >
              稍后
            </Button>
          </aside>
        )}
        {required && localSite === siteKey && (
          <aside className="desktop-update-notice">
            此站点要求升级
            <Button size="small" onClick={() => setLocalSite('')}>
              查看更新
            </Button>
          </aside>
        )}
        <Modal
          open={details || mandatory}
          centered
          zIndex={4000}
          title={mandatory ? '需要升级 WeNote' : '客户端更新'}
          keyboard={!mandatory}
          closable={!mandatory}
          mask={{ closable: !mandatory }}
          onCancel={() => setDetails(false)}
          footer={
            mandatory
              ? [
                  openBook && (
                    <Button
                      key="local"
                      onClick={() => {
                        setLocalSite(siteKey);
                        setDetails(false);
                      }}
                    >
                      返回本地笔记
                    </Button>
                  ),
                  native.switchServer.offsetWidth > 0 && (
                    <Button key="switch" onClick={() => native.switchServer.click()}>
                      切换服务器
                    </Button>
                  ),
                  <Button
                    key="retry"
                    onClick={() => {
                      native.origin.dispatchEvent(new Event('change'));
                      void checkDesktopUpdate();
                    }}
                  >
                    重新检查
                  </Button>,
                ]
              : null
          }
        >
          {notice?.version && (
            <p>
              {required ? '此服务器要求的最低版本' : '此服务器推荐的版本'} {notice.version}
            </p>
          )}
          <DesktopUpdatePanel />
          {manual && (
            <>
              <p>站点提供的手动下载地址</p>
              <Typography.Paragraph copyable style={{ overflowWrap: 'anywhere' }}>
                {manual}
              </Typography.Paragraph>
            </>
          )}
          {required && !manual && !desktop.candidate?.ready && <p>也可联系服务器管理员获取安装包。</p>}
        </Modal>
      </ConfigProvider>
    );
  }
  if (!notice) return null;
  const { required, version, current, url } = notice;
  const download = typeof url === 'string' && /^https?:\/\//i.test(url) ? url : undefined;
  function later() {
    if (!notice || notice.required) return;
    sessionStorage.setItem(dismissalKey(notice.origin, notice.version), '1');
    setNotice(undefined);
  }
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{ algorithm: scheme === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm }}
    >
      <Modal
        open
        centered
        zIndex={4000}
        title={required ? '需要升级 WeNote' : '发现新版 WeNote'}
        closable={!required}
        keyboard={!required}
        mask={{ closable: !required }}
        onCancel={later}
        footer={[
          !required && (
            <Button key="later" onClick={later}>
              稍后再说
            </Button>
          ),
          required && native.switchServer.offsetWidth ? (
            <Button key="switch" onClick={() => native.switchServer.click()}>
              切换服务器
            </Button>
          ) : null,
          required && (
            <Button key="retry" onClick={() => native.origin.dispatchEvent(new Event('change'))}>
              重新检查
            </Button>
          ),
        ]}
      >
        <p>
          {required
            ? `此服务器需要${version ? ` WeNote ${version} 或更高版本` : '新版 WeNote'}，请升级后再连接。`
            : `服务器已更新至 WeNote ${version}，你可以继续使用当前版本。`}
        </p>
        {current && <p>当前客户端版本 {current}</p>}
        {download ? (
          <>
            <p>复制下载地址，在浏览器中打开并安装新版。</p>
            <Typography.Paragraph copyable style={{ overflowWrap: 'anywhere' }}>
              {download}
            </Typography.Paragraph>
          </>
        ) : (
          <p>请联系服务器管理员获取新版安装包。</p>
        )}
      </Modal>
    </ConfigProvider>
  );
}

export function mountClientUpgrade(host: HTMLElement, native: NativeCheck) {
  createRoot(host).render(<UpgradeDialog native={native} />);
}
