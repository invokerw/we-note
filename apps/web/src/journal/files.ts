import { normalized } from "../batchEntries.ts";
import { isFolder, isPortablePath } from "../entryPaths.ts";

export const defaultJournalDirectory = "日记";
export const journalKinds = {day: "日记", month: "月记", year: "年记"} as const;
export type JournalKind = keyof typeof journalKinds;
export const journalShortcuts: Record<JournalKind, string> = {day: "今日", month: "今月", year: "今年"};
export type JournalFormats = Record<JournalKind, string>;
export const defaultJournalFormats: JournalFormats = {day: "YYYY-MM-DD", month: "YYYY-MM", year: "YYYY"};

export function localDate(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

export function journalPeriod(date: string, kind: JournalKind) {
  return date.slice(0, {day: 10, month: 7, year: 4}[kind]);
}

export function journalPath(directory: string, period: string, formats = defaultJournalFormats) {
  const [year, month, day] = period.split("-");
  const kind = day ? "day" : month ? "month" : "year";
  const values: Record<string, string | undefined> = {
    YYYY: year, YY: year.slice(-2), MM: month, M: month && String(Number(month)), DD: day, D: day && String(Number(day)),
  };
  const seen = new Set<string>();
  const pattern = formats[kind].trim().replace(/\.md$/i, "");
  const stem = pattern.replace(/\[([^\[\]]*)\]|YYYY|YY|MM|M|DD|D|[A-Za-z\[\]]/g, (token, literal?: string) => {
    if (literal !== undefined) return literal;
    const value = values[token];
    if (value === undefined) throw Error(`此格式不支持 ${token}，固定英文可放在方括号中`);
    seen.add(token[0]);
    return value;
  });
  if (!seen.has("Y") || (month && !seen.has("M")) || (day && !seen.has("D"))) {
    const required = day ? "年、月和日" : month ? "年和月" : "年";
    throw Error(`格式需要包含${required}`);
  }
  const path = `${directory ? directory + "/" : ""}${stem}.md`.normalize("NFC");
  const name = stem.split("/").at(-1);
  if (!name || name === "." || name === ".." || !isPortablePath(path))
    throw Error("格式必须生成有效的库内相对文件路径");
  return path;
}

export function validateJournalFormats(formats: JournalFormats, directory: string) {
  // Check both the longest paths and single-digit M/D, which can form reserved names like COM1.
  const samples: Record<JournalKind, string[]> = {day: ["2000-12-31", "2000-01-01"], month: ["2000-12", "2000-01"], year: ["2000"]};
  for (const kind of Object.keys(samples) as JournalKind[]) {
    try { for (const period of samples[kind]) journalPath(directory, period, formats); }
    catch (error) { throw Error(`${journalKinds[kind]}：${error instanceof Error ? error.message : String(error)}`); }
  }
  return formats;
}

export function journalDirectory(input: string, paths: string[] = []) {
  const value = input.trim().replace(/\/$/, "").normalize("NFC");
  if (!isPortablePath(`${value ? value + "/" : ""}2000-12-31.md`) || input.trim().startsWith("/"))
    throw Error("请输入笔记库内的有效相对目录");
  const prefix = normalized(value + "/");
  if (paths.some(path => !isFolder(path) && prefix.startsWith(normalized(path) + "/")))
    throw Error("这个目录路径已被文件占用");
  return value;
}

// Both stores provide create-only writes. Re-read after a race or a lost reply to open the winner.
export async function ensureJournalFile<T>(
  existing: T | undefined,
  create: () => Promise<void>,
  find: () => Promise<T | undefined>,
): Promise<T> {
  if (existing !== undefined) return existing;
  try {
    await create();
  } catch (error) {
    const other = await find();
    if (other !== undefined) return other;
    throw error;
  }
  const file = await find();
  if (file === undefined) throw Error("找不到刚创建的日记，请重试");
  return file;
}
