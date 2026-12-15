import DiffMatchPatch from "diff-match-patch";
import { changedRange } from "../../markdown/textFile";

// Lute serializes the entire document, normalizing e.g. table markers, task
// spacing and the final newline. Retain each original spelling until edited.
export function vditorSource(raw: string, rendered: string) {
  const original: { from: number; to: number; text: string }[] = [];
  let offset = 0;
  for (const [kind, value] of new DiffMatchPatch().diff_main(rendered, raw)) {
    if (kind === 0) {
      offset += value.length;
      continue;
    }
    const previous = original.at(-1);
    const change = previous?.to === offset ? previous : { from: offset, to: offset, text: "" };
    if (change !== previous) original.push(change);
    if (kind > 0) change.text += value;
    else {
      offset += value.length;
      change.to = offset;
    }
  }
  let preserved = original, last = rendered;
  return (next: string) => {
    if (next === rendered) {
      last = rendered;
      preserved = original;
      return raw;
    }
    if (!next) {
      preserved = [];
      last = next;
      return next;
    }
    const { start, oldEnd } = changedRange(last, next);
    const delta = next.length - last.length;
    preserved = preserved.flatMap(part => {
      if (part.to <= start) return [part];
      if (part.from >= oldEnd) return [{ ...part, from: part.from + delta, to: part.to + delta }];
      return [];
    });
    last = next;
    let cursor = 0, result = "";
    for (const { from, to, text } of preserved) {
      result += next.slice(cursor, from) + text;
      cursor = to;
    }
    return result + next.slice(cursor);
  };
}
