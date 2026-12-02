import { Alert, Button, Progress, Space, Switch, Typography } from 'antd';
import {
  checkDesktopUpdate,
  downloadDesktopUpdate,
  installDesktopUpdate,
  meetsVersion,
  setAutoDownload,
  useDesktopUpdate,
} from './desktopUpdate';

export function DesktopUpdatePanel({ settings = true }: { settings?: boolean }) {
  const { info, candidate, action, automatic, policy, progress, error, checked } = useDesktopUpdate();
  if (!info) return null;
  const usable = candidate && meetsVersion(candidate.version, policy?.version);
  const percent = progress?.total
    ? Math.min(99, Math.floor((progress.received * 100) / progress.total))
    : undefined;
  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <span>当前客户端版本 {info.current}</span>
      {candidate && (
        <>
          <strong>
            {candidate.ready ? '新版已就绪' : '可用版本'} · {candidate.version}
          </strong>
          {candidate.notes && (
            <Typography.Paragraph
              style={{ whiteSpace: 'pre-wrap', maxHeight: 180, overflow: 'auto', margin: 0 }}
            >
              {candidate.notes}
            </Typography.Paragraph>
          )}
          {!usable && <span>官方包尚未达到此服务器要求的版本。</span>}
        </>
      )}
      {!info.configured && <span>此构建尚未配置更新公钥，请使用发布页安装。</span>}
      {checked && !candidate && !error && (
        <span>{policy?.version ? '官方暂无满足此站点要求的新版。' : '已是最新版本'}</span>
      )}
      {info.previous && (
        <Alert
          type="warning"
          title={`上次尝试安装 ${info.previous}，当前仍运行 ${info.current}。可重试或手动安装。`}
        />
      )}
      {error && <Alert type="error" role="alert" title={error} />}
      {action === 'downloading' && (
        <div role="status">
          正在下载 {((progress?.received || 0) / 1048576).toFixed(1)} MiB
          {percent !== undefined && <Progress percent={percent} size="small" />}
        </div>
      )}
      {settings && (
        <label>
          <Switch aria-label="自动下载更新" checked={automatic} onChange={setAutoDownload} />{' '}
          自动下载更新
        </label>
      )}
      <Space wrap>
        <Button
          disabled={!!action || !info.configured}
          loading={action === 'checking'}
          onClick={() => void checkDesktopUpdate()}
        >
          检查更新
        </Button>
        {usable &&
          (candidate.ready ? (
            <Button
              type="primary"
              loading={action === 'installing'}
              disabled={!!action}
              onClick={() => void installDesktopUpdate()}
            >
              重启并更新
            </Button>
          ) : (
            <Button type="primary" disabled={!!action} onClick={() => void downloadDesktopUpdate()}>
              下载更新
            </Button>
          ))}
      </Space>
      {(error || info.previous || !info.configured) && (
        <Typography.Paragraph copyable style={{ overflowWrap: 'anywhere' }}>
          https://github.com/invokerw/we-note/releases
        </Typography.Paragraph>
      )}
    </Space>
  );
}
