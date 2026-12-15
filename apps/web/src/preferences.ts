import { normalizeMarkdownTheme, type MarkdownTheme } from "./markdown/themes";
export type { MarkdownTheme } from "./markdown/themes";
import { normalizeMarkdownMode, markdownWritingMode, type MarkdownMode, type DocumentMode } from "./markdown/modes";
export type MarkdownFontSize = "small" | "medium" | "large";

export type MarkdownPreferences = {
  theme: MarkdownTheme;
  defaultMode: MarkdownMode;
  rememberNoteMode: boolean;
  splitRatio: number;
  syncScroll: boolean;
  fontSize: MarkdownFontSize;
  autoFormatOnSave: boolean;
  cjkLatinSpacing: boolean;
  cjkDigitSpacing: boolean;
  latinDigitSpacing: boolean;
  trimTrailingWhitespace: boolean;
  normalizeBlankLines: boolean;
};

export type UserPreferences = {
  version: 1;
  plugins: Record<string, unknown>;
};

export const defaultMarkdownPreferences: MarkdownPreferences = {
  theme: "clean",
  defaultMode: "crepe",
  rememberNoteMode: true,
  splitRatio: 50,
  syncScroll: true,
  fontSize: "medium",
  autoFormatOnSave: true,
  cjkLatinSpacing: true,
  cjkDigitSpacing: true,
  latinDigitSpacing: true,
  trimTrailingWhitespace: true,
  normalizeBlankLines: true,
};

export const defaultUserPreferences: UserPreferences = {
  version: 1,
  plugins: {
    "com.wenote.md": defaultMarkdownPreferences,
  },
};

const localKey = "wenote-user-preferences-v1";
const noteModeKey = "wenote-note-modes-v1";

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function markdown(value: unknown): MarkdownPreferences {
  const input = object(value);
  const fontSize = input.fontSize;
  return {
    theme: normalizeMarkdownTheme(input.theme),
    defaultMode: normalizeMarkdownMode(input.defaultMode) ?? defaultMarkdownPreferences.defaultMode,
    rememberNoteMode: input.rememberNoteMode !== false,
    splitRatio:
      typeof input.splitRatio === "number"
        ? Math.max(25, Math.min(75, Math.round(input.splitRatio)))
        : 50,
    syncScroll: input.syncScroll !== false,
    fontSize:
      fontSize === "small" || fontSize === "large" ? fontSize : "medium",
    autoFormatOnSave: input.autoFormatOnSave !== false,
    cjkLatinSpacing: input.cjkLatinSpacing !== false,
    cjkDigitSpacing: input.cjkDigitSpacing !== false,
    latinDigitSpacing: input.latinDigitSpacing !== false,
    trimTrailingWhitespace: input.trimTrailingWhitespace !== false,
    normalizeBlankLines: input.normalizeBlankLines !== false,
  };
}

export function normalizePreferences(value: unknown): UserPreferences {
  const input = object(value),
    plugins = object(input.plugins);
  return {
    version: 1,
    plugins: {
      ...plugins,
      "com.wenote.md": markdown(plugins["com.wenote.md"]),
    },
  };
}

export function markdownPreferences(
  value: UserPreferences,
): MarkdownPreferences {
  return markdown(value.plugins["com.wenote.md"]);
}

export function updatePluginPreferences(
  value: UserPreferences,
  pluginId: string,
  settings: unknown,
): UserPreferences {
  return normalizePreferences({
    ...value,
    plugins: { ...value.plugins, [pluginId]: settings },
  });
}

export function loadLocalPreferences(): UserPreferences {
  try {
    return normalizePreferences(
      JSON.parse(localStorage.getItem(localKey) || "null"),
    );
  } catch {
    return defaultUserPreferences;
  }
}

export function saveLocalPreferences(value: UserPreferences) {
  localStorage.setItem(localKey, JSON.stringify(normalizePreferences(value)));
}

export function mergeRemotePreferences(
  current: UserPreferences,
  remote: unknown,
): UserPreferences {
  const plugins = object(object(remote).plugins);
  return normalizePreferences({
    ...current,
    plugins: { ...current.plugins, ...plugins },
  });
}

function noteModes(key: string): Record<string, unknown> {
  try {
    return object(JSON.parse(localStorage.getItem(key) || "null"));
  } catch {
    return {};
  }
}

// New writes use the original Markdown mode names. Fall back to Vditor-only history
// for notes that have no shared entry yet, leaving old clients' data untouched.
export function noteMode(
  vault: string, fileId: string, settings: MarkdownPreferences, vditor: boolean, writing = false,
): DocumentMode {
  const id = vault + ":" + fileId;
  const remembered = settings.rememberNoteMode
    ? normalizeMarkdownMode(noteModes(noteModeKey)[id]) ?? normalizeMarkdownMode(noteModes("wenote-vditor-modes-v1")[id])
    : undefined;
  const mode = writing ? markdownWritingMode(remembered, settings.defaultMode) : remembered ?? settings.defaultMode;
  return vditor && mode === "crepe" ? "ir" : mode;
}

export function saveNoteMode(vault: string, fileId: string, mode: DocumentMode) {
  const modes = noteModes(noteModeKey);
  modes[vault + ":" + fileId] = normalizeMarkdownMode(mode);
  localStorage.setItem(noteModeKey, JSON.stringify(modes));
}
