import { useState } from "react";
import { Modal, Form, Input, Checkbox, Select } from "antd";
import { SearchModelSelect } from "./SearchModelSelect";
import { checkedConfig, type Config } from "./policy";
import { readCredential, readConfig, saveModel } from "./credentials";
export const missingKeyHint =
  "请打开笔记助手右上角的模型设置，填写 API Key 并保存，然后重新发送。";
export function gatewayNeedsKey(error: unknown, key: string) {
  return (
    !key &&
    /\b401\b/.test(String(error)) &&
    /\bAPI_KEY_REQUIRED\b/i.test(String(error))
  );
}
export function ModelSettings({
  owner,
  close,
  saveConfig,
}: {
  owner: string;
  close: () => void;
  saveConfig?: (config: Config, key: string) => Promise<void>;
}) {
  const [initial] = useState(() => readConfig(owner));
  const [api, setApi] = useState(initial.api),
    [webSearch, setWebSearch] = useState(initial.webSearch === true),
    [webSearchModel, setWebSearchModel] = useState(initial.webSearchModel ?? "");
  const [{ url, key, revision }, setConnection] = useState(() => ({
    url: initial.baseUrl,
    key: readCredential(owner, initial.baseUrl),
    revision: 0,
  }));
  const [checking, setChecking] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  function changeConnection(url: string, key: string) {
    setConnection(previous => ({ url, key, revision: previous.revision + 1 }));
    setChecking("");
    setWebSearchModel("");
    setError("");
  }
  async function submit() {
    if (busy || checking) return;
    setBusy(true);
    try {
      const connection = checkedConfig(
        {
          api,
          baseUrl: url,
          model: "",
          usesApiKey: !!key.trim(),
          webSearch,
          webSearchModel,
        },
        false,
      );
      if (connection.baseUrl === initial.baseUrl)
        connection.model = readConfig(owner).model;
      await saveModel(owner, connection, key.trim(), saveConfig);
      window.dispatchEvent(new Event("wenote-model"));
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }
  return (
    <Modal
      className="assistant-settings"
      open
      title="模型设置"
      width={420}
      onCancel={() => {
        if (!busy) close();
      }}
      onOk={submit}
      okText="保存模型设置"
      okButtonProps={{ disabled: busy || !!checking || !owner }}
      cancelText="取消"
    >
      <Form
        layout="vertical"
        disabled={busy}
        onFinish={submit}
        className="assistant-config"
      >
        <Form.Item
          label="服务地址"
          htmlFor="assistant-url"
          validateStatus={error ? "error" : undefined}
          help={error && <span role="alert">{error}</span>}
        >
          <Input
            id="assistant-url"
            autoFocus
            placeholder="http://localhost:11434/v1"
            value={url}
            onChange={e => changeConnection(e.target.value, "")}
          />
        </Form.Item>
        <Form.Item label="API Key（可选）" htmlFor="assistant-key">
          <Input.Password
            id="assistant-key"
            autoComplete="off"
            value={key}
            onChange={e => changeConnection(url, e.target.value)}
          />
        </Form.Item>
        <Checkbox
          checked={webSearch}
          onChange={e => {
            setWebSearch(e.target.checked);
            if (e.target.checked) setApi("openai-responses");
            setChecking("");
          }}
        >
          启用网络搜索（OpenAI Search）
        </Checkbox>
        {webSearch && (
          <SearchModelSelect
            key={revision}
            url={url}
            apiKey={key.trim()}
            value={webSearchModel}
            onChange={setWebSearchModel}
            checking={checking}
            onCheck={setChecking}
          />
        )}
        <details>
          <summary>高级设置</summary>
          <Form.Item label="接口协议" htmlFor="assistant-api">
            <Select<Config["api"]>
              id="assistant-api"
              value={api}
              onChange={setApi}
              options={[
                {
                  value: "openai-completions",
                  label: "OpenAI Chat Completions",
                  disabled: webSearch,
                },
                { value: "openai-responses", label: "OpenAI Responses" },
              ]}
            />
          </Form.Item>
        </details>
      </Form>
    </Modal>
  );
}
