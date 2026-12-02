import { useEffect, useState } from "react";
import { baseModels, fetchCatalog, withEfforts, type ModelOption } from "./catalog";
import { catalogVersion } from "./clientVersion";
import { readCredential } from "./credentials";
import { checkedConfig, type Config } from "./policy";
import { missingKeyHint } from "./Settings";

export function useCatalog(
  owner: string,
  config: Config,
  open: boolean,
  revision: number,
) {
  const [options, setOptions] = useState<ModelOption[]>([]),
    [notice, setNotice] = useState("");
  const scope = JSON.stringify([
    owner,
    config.baseUrl,
    config.api,
    config.usesApiKey,
    open,
    revision,
  ]);
  const [loadedScope, setLoadedScope] = useState("");
  useEffect(() => {
    setLoadedScope(scope);
    const controller = new AbortController();
    const signal = controller.signal;
    setOptions([]);
    setNotice("");
    if (!open || !config.baseUrl) return;
    async function load() {
      const { baseUrl } = checkedConfig(config, false);
      const key = readCredential(owner, baseUrl);
      signal.throwIfAborted();
      if (config.usesApiKey && !key) throw Error(missingKeyHint);
      setNotice("正在获取模型…");
      const base = baseModels(await fetchCatalog(baseUrl, key, signal));
      signal.throwIfAborted();
      setOptions(base);
      setNotice(base.length ? "" : "暂无可选模型，可手动输入模型 ID。");
      if (!base.length) return;
      try {
        const version = await catalogVersion();
        signal.throwIfAborted();
        const enriched = withEfforts(base, await fetchCatalog(baseUrl, key, signal, version));
        if (!signal.aborted) setOptions(enriched);
      } catch {
        /* extensions are optional on OpenAI-compatible gateways */
      }
    }
    void load().catch((e) => {
      if (!signal.aborted)
        setNotice(e instanceof Error ? e.message : String(e));
    });
    return () => controller.abort();
  }, [owner, config.baseUrl, config.api, config.usesApiKey, open, revision]);
  return loadedScope === scope
    ? { options, notice }
    : { options: [], notice: "" };
}
