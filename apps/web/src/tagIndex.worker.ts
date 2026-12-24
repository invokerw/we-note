import { bodyTagNames, indexedMarkdown } from "./markdown/document";
import { mindFields } from "./quickSearch";

// A single draft needs the literal spellings in prose. Library batches use
// canonical labels from both front matter and prose.
self.onmessage = ({ data }: MessageEvent<string | { path: string; text: string }[]>) => {
  self.postMessage(
    typeof data === "string"
      ? bodyTagNames(data)
      : data.map(({ path, text }) => {
          if (/\.mind\.json$/i.test(path)) {
            let mind: string[] = [];
            try {
              mind = mindFields(JSON.parse(text));
            } catch {
              /* Incomplete maps are still searchable by name. */
            }
            return { tags: [], headings: [], mind };
          }
          return indexedMarkdown(text);
        }),
  );
};
