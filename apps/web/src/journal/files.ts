import { normalized } from "../batchEntries.ts";
import { isFolder, isPortablePath } from "../entryPaths.ts";

export const defaultJournalDirectory = "日记";

export function journalPath(directory: string, period: string) {
  return `${directory ? directory + "/" : ""}${period}.md`;
}

export function journalDirectory(input: string, paths: string[] = []) {
  const value = input.trim().replace(/\/$/, "").normalize("NFC");
  if (!isPortablePath(journalPath(value, "2000-12-31")) || input.trim().startsWith("/"))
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
