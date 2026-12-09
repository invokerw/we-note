export type CloudCopies = {
  vaults?: { id: string }[];
  deleted?: string[];
} | null;
export function cloudStatus(vault: string, cloud: CloudCopies) {
  if (cloud?.vaults?.some((book) => book.id === vault)) return '云端可用';
  return cloud?.deleted?.includes(vault) ? '云端已删除' : '状态待确认';
}
export function defaultSelection(
  copies: {
    key: string;
    vault: string;
    risks: string[];
    paused?: boolean;
    problem?: string;
  }[],
  cloud: CloudCopies,
) {
  return copies
    .filter(
      (copy) =>
        !copy.paused &&
        !copy.problem &&
        !copy.risks.length &&
        cloudStatus(copy.vault, cloud) === '云端已删除',
    )
    .map((copy) => copy.key);
}
