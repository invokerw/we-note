import { useSyncExternalStore } from "react";
import { useColorScheme } from "../appearance";

export const diagramThemes = [
  { value: "auto", label: "跟随外观" },
  { value: "default", label: "默认" },
  { value: "dark", label: "深色" },
  { value: "forest", label: "森林" },
  { value: "neutral", label: "黑白" },
  { value: "neo", label: "现代" },
  { value: "neo-dark", label: "现代深色" },
] as const;
export type DiagramTheme = typeof diagramThemes[number]["value"];
const key = "wenote-mermaid-theme";
function load(): DiagramTheme {
  try {
    const value = localStorage.getItem(key);
    return diagramThemes.find(theme => theme.value === value)?.value ?? "auto";
  } catch { return "auto"; }
}
let preference = load();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setDiagramTheme(value: DiagramTheme) {
  preference = value;
  try { localStorage.setItem(key, value); } catch { /* Keep the in-memory choice. */ }
  for (const listener of listeners) listener();
}
export function useDiagramTheme() {
  const scheme = useColorScheme();
  const value = useSyncExternalStore(subscribe, () => preference);
  const theme = value === "auto" ? (scheme === "dark" ? "dark" : "default") : value;
  return { value, theme } as const;
}
