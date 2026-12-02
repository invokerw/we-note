import { modelFetch } from "./modelFetch.ts";
import type { Config } from "./policy";
export type ModelOption = {
  id: string;
  label: string;
  levels: string[];
  defaultLevel?: string;
  webSearch?: boolean;
};
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}
export async function fetchCatalog(baseUrl: string, key: string, signal: AbortSignal, version?: string) {
  const url = `${baseUrl}/models${version ? `?client_version=${version}` : ""}`;
  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
  const response = await modelFetch(baseUrl, key)(url, {
    signal: requestSignal,
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403)
    throw Error("无法获取模型，请检查服务地址和 API Key。");
  if (response.status === 404 || response.status === 405)
    throw Error("此服务未提供模型列表。");
  if (!response.ok) throw Error(`模型列表读取失败（HTTP ${response.status}）`);
  try {
    return (await response.json()) as unknown;
  } catch {
    requestSignal.throwIfAborted();
    throw Error("模型列表格式无效。");
  }
}

function webSearchCapability(row: Record<string, unknown>): boolean | undefined {
  const flag = row.supports_web_search ?? object(row.capabilities).web_search;
  if (typeof flag === "boolean") return flag;
  if (Array.isArray(row.supported_tools)) {
    return row.supported_tools.some(tool => {
      const type = typeof tool === "string" ? tool : object(tool).type;
      return type === "web_search";
    });
  }
}

export function baseModels(payload: unknown): ModelOption[] {
  const { data } = object(payload);
  if (!Array.isArray(data)) throw Error("此服务未提供兼容的模型列表");
  const seen = new Map<string, ModelOption>();
  for (const row of data) {
    const model = object(row);
    const { id, display_name } = model;
    if (typeof id !== "string" || !id.trim() || seen.has(id)) continue;
    const webSearch = webSearchCapability(model);
    seen.set(id, {
      id,
      label:
        typeof display_name === "string" && display_name ? display_name : id,
      levels: [],
      ...(webSearch !== undefined && { webSearch }),
    });
  }
  return [...seen.values()];
}
export function withEfforts(
  base: ModelOption[],
  payload: unknown,
): ModelOption[] {
  const { models } = object(payload);
  if (!Array.isArray(models)) return base;
  const bySlug = new Map(
    models.map((value) => {
      const row = object(value);
      return [row.slug, row];
    }),
  );
  return base.map((model) => {
    const row = bySlug.get(model.id);
    if (!Array.isArray(row?.supported_reasoning_levels)) return model;
    const levels = [
      ...new Set(
        row.supported_reasoning_levels
          .map((v) => object(v).effort)
          .filter((v): v is string => typeof v === "string" && !!v.trim()),
      ),
    ];
    const def = row.default_reasoning_level;
    return {
      ...model,
      levels,
      defaultLevel:
        typeof def === "string" && levels.includes(def) ? def : undefined,
    };
  });
}
export function reasoningPayload(
  payload: unknown,
  api: Config["api"],
  effort?: string,
) {
  if (!effort) return payload;
  const body = object(payload);
  return api === "openai-responses"
    ? { ...body, reasoning: { ...object(body.reasoning), effort } }
    : { ...body, reasoning_effort: effort };
}
