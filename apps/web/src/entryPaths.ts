export function isFolder(path: string) {
  return !path || path.endsWith("/");
}
export function entryName(path: string) {
  return path.replace(/\/$/, "").split("/").at(-1) || "我的文件夹";
}
export function parentFolder(path: string) {
  const p = path.replace(/\/$/, "");
  return p.slice(0, p.lastIndexOf("/") + 1);
}
export function containsEntry(source: string, path: string) {
  return source === path || (isFolder(source) && path.startsWith(source));
}
