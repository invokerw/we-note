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

export function isPortablePath(path: string) {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  return !(
    bytes(path) > 2048 ||
    /[\\:*?"<>|\u0000-\u001f\u007f]/.test(path) ||
    path
      .split("/")
      .some(
        (s) =>
          !s ||
          s === "." ||
          s === ".." ||
          bytes(s) > 255 ||
          /[. ]$/.test(s) ||
          /^(?:\.git|\.wenote)$/i.test(s) ||
          /^(?:con|aux|prn|nul|conin\$|conout\$|lpt[1-9]|com[1-9])(?:\.|$)/i.test(
            s,
          ),
      )
  );
}

export function entryPathOccupied(path: string, paths: readonly string[]) {
  const key = (value: string) => value.replace(/\/$/, "").normalize().toLowerCase();
  const target = key(path);
  return paths.some(entry => {
    const other = key(entry);
    return other === target || other.startsWith(target + "/") || (!isFolder(entry) && target.startsWith(other + "/"));
  });
}
