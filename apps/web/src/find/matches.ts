import { changedRange } from "../markdown/textFile";

export function literalPattern(term: string) {
  return new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
}

export type Field = { key: string; text: string; heading?: boolean };
export type Hit = { key: string; from: number; to: number; index: number };
type Chunk = { from: number; end: number; first: number; count: number };
type FoundField = Field & { chunks: Chunk[] };
const chunkSize = 32768;

// Keep counts and the first match offset per chunk. A 16 MiB document of repeated
// letters need not allocate millions of match objects or DOM ranges to navigate it.
export class Matches {
  readonly fields = new Map<string, FoundField>();
  private readonly ordered: { field: FoundField; chunk: Chunk }[] = [];
  total = 0;
  constructor(readonly term: string) {}

  static async scan(input: Iterable<Field>, term: string, signal: AbortSignal) {
    const result = new Matches(term);
    if (!term) return result;
    const regex = literalPattern(term);
    let sliceStart = performance.now();
    for (const { key, text, heading } of input) {
      const field: FoundField = { key, text, heading, chunks: [] };
      let from = 0;
      while (from < text.length) {
        if (signal.aborted) return;
        // Stop before starting a match in the next chunk, but include enough
        // text to finish a literal spanning the boundary (including surrogates).
        const end = Math.min(text.length, from + chunkSize);
        const part = text.slice(from, end + term.length + 1);
        regex.lastIndex = 0;
        let count = 0,
          consumed = 0,
          firstOffset = 0;
        for (let m; (m = regex.exec(part)) && from + m.index < end;) {
          if (!count) firstOffset = m.index;
          count++;
          consumed = regex.lastIndex;
        }
        if (count) {
          const chunk = { from: from + firstOffset, end, first: result.total, count };
          field.chunks.push(chunk);
          result.ordered.push({ field, chunk });
          result.total += count;
          result.fields.set(key, field);
        }
        from = Math.max(end, from + consumed);
        if (performance.now() - sliceStart >= 9) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          if (signal.aborted) return;
          sliceStart = performance.now();
        }
      }
    }
    return signal.aborted ? undefined : result;
  }

  private *inChunk(field: Field, chunk: Chunk): Generator<Hit> {
    const regex = literalPattern(this.term);
    regex.lastIndex = chunk.from;
    for (let i = 0; i < chunk.count; i++) {
      const match = regex.exec(field.text)!;
      yield { key: field.key, from: match.index, to: regex.lastIndex, index: chunk.first + i };
    }
  }

  *within(key: string, from = 0, to = Infinity): Generator<Hit> {
    const field = this.fields.get(key);
    if (!field) return;
    for (const chunk of field.chunks) {
      if (chunk.from >= to) break;
      if (chunk.end + this.term.length <= from) continue;
      for (const hit of this.inChunk(field, chunk)) {
        if (hit.from >= to) break;
        if (hit.to > from) yield hit;
      }
    }
  }

  at(index: number) {
    if (index < 0 || index >= this.total) return;
    let lo = 0,
      hi = this.ordered.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.ordered[mid].chunk.first <= index) lo = mid;
      else hi = mid;
    }
    const { field, chunk } = this.ordered[lo];
    for (const hit of this.inChunk(field, chunk)) if (hit.index === index) return hit;
  }

  indexAt(key: string, from: number) {
    const hit = this.within(key, from, from + 1).next().value;
    return hit?.from === from ? hit.index : undefined;
  }

  afterEdit(old: Matches, active: Hit) {
    const field = this.fields.get(active.key);
    if (field) {
      let position = active.from;
      const before = old.fields.get(active.key)!.text;
      if (before !== field.text) {
        const { start, oldEnd, newEnd } = changedRange(before, field.text);
        if (active.from >= oldEnd) position += newEnd - oldEnd;
        else if (active.to > start) position = start;
      }
      const next = this.within(active.key, position).next().value;
      if (next) return next.index;
      const last = field.chunks.at(-1)!;
      return (last.first + last.count) % this.total;
    }
    return active.index < this.total ? active.index : 0;
  }
}

export type Paint = { matches: Matches; current: Hit; all: boolean };
export interface FindSurface {
  sourceText?: boolean;
  fields(): Iterable<Field>;
  paint(state: Paint | null, reveal: boolean): void;
  finish(hit: Hit): void;
  selection?(): string | (Field & { from: number });
  message?: string;
}
