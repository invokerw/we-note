import { Alert, Badge, Button, Progress, Typography } from 'antd';
import { DesktopOutlined, ReloadOutlined } from '@ant-design/icons';
import { SettingsSwitchRow } from './SettingsSwitchRow';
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
    <div className="desktop-update-panel">
      <section className="settings-overview" aria-label="客户端版本">
        <div className="settings-overview-heading">
          <DesktopOutlined aria-hidden="true" />
          <div>
            <small>当前客户端版本</small>
            <strong>{info.current}</strong>
          </div>
        </div>
        <Button
          type={usable ? 'default' : 'primary'}
          icon={<ReloadOutlined aria-hidden="true" />}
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
        {candidate ? (
          <output>
            <Badge
              status={candidate.ready ? 'success' : 'warning'}
              text={`${candidate.ready ? '新版已就绪' : '可用版本'} · ${candidate.version}`}
            />
          </output>
        ) : checked && !error && (
          <output>
            <Badge
              status={policy?.version ? 'warning' : 'success'}
              text={policy?.version ? '官方暂无满足此站点要求的新版。' : '已是最新版本'}
            />
          </output>
        )}
      </section>
      {candidate?.notes && <Typography.Paragraph className="update-notes">{candidate.notes}</Typography.Paragraph>}
      {candidate && !usable && <Alert type="warning" showIcon title="官方包尚未达到此服务器要求的版本。" />}
      {!info.configured && <Alert type="info" showIcon title="此构建尚未配置更新公钥，请使用发布页安装。" />}
      {info.previous && (
        <Alert
          type="warning"
          showIcon
          title={`上次尝试安装 ${info.previous}，当前仍运行 ${info.current}。可重试或手动安装。`}
        />
      )}
      {error && <Alert type="error" showIcon role="alert" title={error} />}
      {action === 'downloading' && (
        <div role="status">
          正在下载 {((progress?.received || 0) / 1048576).toFixed(1)} MiB
          {percent !== undefined && <Progress percent={percent} size="small" />}
        </div>
      )}
      {settings && (
        <SettingsSwitchRow
          label="自动下载更新"
          description="下载完成后，点击「重启并更新」安装。"
          checked={automatic}
          onChange={setAutoDownload}
        />
      )}
      {(error || info.previous || !info.configured) && (
        <Typography.Paragraph copyable>
          https://github.com/invokerw/we-note/releases
        </Typography.Paragraph>
      )}
    </div>
  );
}
