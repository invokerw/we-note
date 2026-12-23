import { bodyTagNames, indexedTags } from "./markdown/document";

// A single draft needs the literal spellings in prose. Library batches use
// canonical labels from both front matter and prose.
self.onmessage = ({ data }: MessageEvent<string | string[]>) => {
  self.postMessage(typeof data === "string" ? bodyTagNames(data) : data.map(indexedTags));
};
