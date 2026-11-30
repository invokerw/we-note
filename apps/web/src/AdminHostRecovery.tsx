import { useState } from "react";
import { Alert, Button, Form, Input, Space } from "antd";
import { base64, request } from "./api";
import { formatBytes, formatDate } from "./AdminUI";

type Preview = {
  id: string;
  created_at: string;
  users: number;
  vaults: number;
  assets: number;
  bytes: number;
};
export function AdminHostRecovery({
  back,
  restored,
}: {
  back: () => void;
  restored: () => void;
}) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [token, setToken] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (!file || !token) return;
    setBusy(true);
    setError("");
    const path = "/api/v1/admin/bootstrap/recovery/";
    try {
      if (preview) {
        await request("", path + "apply", "POST", undefined, {
          "X-Setup-Token": token,
          "X-Recovery-ID": preview.id,
        });
        restored();
      } else {
        const response = await request("", path + "preview", "POST", file, {
          "X-Setup-Token": token,
          "X-Recovery-Passphrase": base64(new TextEncoder().encode(passphrase)),
        });
        setPreview(await response.json());
        setPassphrase("");
      }
    } catch (e) {
      setError(String(e));
      setPreview(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Form layout="vertical" onFinish={submit} disabled={busy}>
      {error && <Alert type="error" showIcon title={error} />}
      {preview ? (
        <>
          <h2>确认备份内容</h2>
          <p>
            {formatDate(preview.created_at)} · {preview.users} 个账号 ·{" "}
            {preview.vaults} 个笔记库 · {preview.assets} 个附件 · 文件共{" "}
            {formatBytes(preview.bytes)}
          </p>
          <p>恢复后使用原账号登录。邮件和异机备份需在此服务器重新配置。若正文含旧域名的图片链接，请将原域名指向新机。</p>
        </>
      ) : (
        <>
          <Form.Item
            label="新服务器初始化令牌"
            htmlFor="recovery-token"
            extra="从新服务器数据目录的 setup.token 读取。"
          >
            <Input.Password
              id="recovery-token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="off"
              required
            />
          </Form.Item>
          <Form.Item label="备份包" htmlFor="recovery-file">
            <input
              id="recovery-file"
              type="file"
              disabled={busy}
              onChange={(e) => setFile(e.target.files?.[0])}
            />
            {file && <small>{file.name}</small>}
          </Form.Item>
          <Form.Item
            label="恢复口令"
            htmlFor="recovery-pass"
            extra="仅加密包需要。"
          >
            <Input.Password
              id="recovery-pass"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              autoComplete="off"
            />
          </Form.Item>
        </>
      )}
      <Space wrap>
        <Button
          type="primary"
          htmlType="submit"
          disabled={!file || !token}
          loading={busy}
        >
          {preview ? "确认恢复站点" : "上传并校验"}
        </Button>
        <Button onClick={() => (preview ? setPreview(undefined) : back())}>
          {preview ? "重新选择" : "返回"}
        </Button>
      </Space>
    </Form>
  );
}
