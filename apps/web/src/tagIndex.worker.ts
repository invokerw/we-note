import { indexedTags } from "./markdown/document";

self.onmessage = ({ data }: MessageEvent<string[]>) => {
  self.postMessage(data.map(indexedTags));
};
