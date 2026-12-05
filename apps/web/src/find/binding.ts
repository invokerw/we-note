import { createContext, useContext, useEffect } from "react";
import type { FindSurface } from "./matches";

export const FindBinding = createContext<{
  attach(surface: FindSurface): () => void;
  changed(): void;
} | null>(null);

export function useFindMessage(message?: string) {
  const binding = useContext(FindBinding);
  useEffect(() => {
    if (message) return binding?.attach({ message, fields: () => [], paint() {}, finish() {} });
  }, [binding, message]);
}
