import type { EditorView } from "@milkdown/kit/prose/view";

import type { ActionId, ActionOptions, MarkId } from "./toolbar";

export type Span = [number, number];

// Use the surrounding source as-is, including blank lines and trailing whitespace.
export function patchBlocks(
  source: string,
  spans: Span[],
  first: number,
  end: number,
  replacement: string,
) {
  const startOffset = spans[first]?.[0] ?? spans.at(-1)?.[1] ?? 0;
  const endOffset = first < end ? spans[end - 1][1] : startOffset;
  return source.slice(0, startOffset) + replacement + source.slice(endOffset);
}

export type RichWriting = {
  focusedView(): Pick<EditorView, "dom" | "root" | "focus" | "composing"> | undefined;
  compositionEnd(): Promise<void>;
  insertion(): ((markdown: string) => boolean) & { cancel?: () => void };
  paintTags?(ranges: Iterable<Range>): boolean;
  replaceTag?(length: number, value: string): void;
  run?(command: ActionId, options?: ActionOptions): void;
  selectionText(): string;
  focus(): void;
  marks?(): MarkId[];
};
