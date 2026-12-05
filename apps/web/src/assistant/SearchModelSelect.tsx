import { useEffect, useState } from "react";
import { Button, Form } from "antd";
import Choice from "../Choice";
import { baseModels, fetchCatalog, type ModelOption } from "./catalog";
import { checkedBaseUrl } from "./policy";

type Props = {
  url: string;
  apiKey: string;
  value: string;
  onChange: (id: string) => void;
  checking: string;
  onCheck: (id: string) => void;
};

function option(model: ModelOption) {
  const label = model.label === model.id ? model.id : `${model.label}（${model.id}）`;
  return { value: model.id, label };
}

export function SearchModelSelect({ url, apiKey, value, onChange, checking, onCheck }: Props) {
  const [revision, reload] = useState(0);
  const [models, setModels] = useState<ModelOption[]>();
  const [catalogError, setCatalogError] = useState("");
  const [verificationError, setVerificationError] = useState("");

  useEffect(() => {
    if (!revision) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setCatalogError("");
      try {
        const payload = await fetchCatalog(checkedBaseUrl(url), apiKey, signal);
        if (!signal.aborted) {
          setModels(baseModels(payload).filter(model => model.webSearch !== false));
        }
      } catch (e) {
        if (!signal.aborted) setCatalogError(e instanceof Error ? e.message : String(e));
      }
    }
    void load();
    return () => controller.abort();
  }, [revision, url, apiKey]);

  useEffect(() => {
    if (!checking) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function verify() {
      try {
        const { verifySearchModel } = await import("./webSearch");
        signal.throwIfAborted();
        await verifySearchModel(checkedBaseUrl(url), apiKey, checking, signal);
        if (signal.aborted) return;
        setModels(list => list?.map(model =>
          model.id === checking ? { ...model, webSearch: true } : model,
        ));
        onChange(checking);
      } catch (e) {
        if (!signal.aborted) setVerificationError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!signal.aborted) onCheck("");
      }
    }
    void verify();
    return () => controller.abort();
  }, [checking, url, apiKey, onChange, onCheck]);

  const supported = models?.filter(model => model.webSearch).map(option) ?? [];
  const unknown = models?.filter(model => !model.webSearch).map(option) ?? [];
  const loading = revision > 0 && !models && !catalogError;
  const error = catalogError || verificationError;
  let hint = "";
  if (checking) hint = `正在验证 ${checking} 的网络搜索能力…`;
  else if (loading) hint = "正在读取模型列表…";
  else if (models?.length === 0) hint = "当前地址和 Key 没有可选的搜索模型。";
  else if (models && value && !models.some(model => model.id === value)) hint = "当前目录未列出已保存的搜索模型。";

  return (
    <Form.Item
      label="搜索模型"
      htmlFor="assistant-web-search-model"
      validateStatus={error ? "error" : undefined}
      help={error ? (
        <span role="alert">
          {error}
          {catalogError && (
            <Button type="link" size="small" onClick={() => reload(n => n + 1)}>重试</Button>
          )}
        </span>
      ) : hint && <span role="status">{hint}</span>}
    >
      <Choice<string>
        id="assistant-web-search-model"
        value={value}
        loading={loading || !!checking}
        showSearch={{ optionFilterProp: "label" }}
        onFocus={() => reload(n => n || 1)}
        options={[
          { value: "", label: "使用当前聊天模型" },
          ...(supported.length ? [{ label: "支持网络搜索", options: supported }] : []),
          ...(unknown.length ? [{ label: "待验证（选择时调用一次网络搜索，可能计费）", options: unknown }] : []),
        ]}
        onSelect={id => {
          setVerificationError("");
          if (id && models?.find(model => model.id === id)?.webSearch !== true) {
            onCheck(id);
          } else {
            onCheck("");
            onChange(id);
          }
        }}
      />
    </Form.Item>
  );
}
