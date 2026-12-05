export function newReadingPasswordError(password: string, repeated: string) {
  const minimumLength = 3;
  if ([...password].length < minimumLength) {
    return `阅读密码至少需要 ${minimumLength} 个字符`;
  }
  if (password !== repeated) return "两次输入的阅读密码不一致";
  return "";
}
