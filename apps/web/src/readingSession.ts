// A window owns its own grants. They never enter browser storage or the assistant transport.
export const readingGrants = new Map<string, string>();
export function readingHeader() {
  return [...readingGrants.values()].join(",");
}
