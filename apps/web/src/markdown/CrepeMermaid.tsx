import { LanguageDescription, LanguageSupport, StreamLanguage } from "@codemirror/language";
import type { CodeBlockConfig } from "@milkdown/kit/component/code-block";
import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { commonLanguageDescriptions, commonLanguageLabels } from "./codeHighlight";
import { MermaidDiagram } from "./MermaidDiagram";

const mermaidLanguage = LanguageDescription.of({
  name: "mermaid",
  support: new LanguageSupport(
    StreamLanguage.define({
      token(stream) {
        stream.skipToEnd();
        return null;
      },
    }),
  ),
});

const markerClass = "crepe-mermaid-preview";
let nextPreviewId = 0;

export function withMermaid(config: CodeBlockConfig): CodeBlockConfig {
  return {
    ...config,
    languages: [...config.languages, ...commonLanguageDescriptions, mermaidLanguage],
    renderLanguage: (language, selected) => {
      const key = language.toLowerCase();
      return key === "mermaid"
        ? "Mermaid"
        : commonLanguageLabels[key] ?? config.renderLanguage(language, selected);
    },
    renderPreview(language, content, applyPreview) {
      if (language.toLowerCase() !== "mermaid")
        return config.renderPreview(language, content, applyPreview);
      if (!content.trim()) return null;
      // Crepe sanitizes and clones preview markup. Pass the source as inert text.
      const marker = document.createElement("span");
      marker.className = markerClass;
      marker.id = `wenote-mermaid-preview-${++nextPreviewId}`;
      const source = document.createElement("span");
      source.hidden = true;
      source.textContent = content;
      marker.append(source);
      return marker;
    },
  };
}

export function CrepeMermaidPreviews({ editor }: { editor: RefObject<HTMLElement | null> }) {
  const [hosts, setHosts] = useState<HTMLElement[]>([]);
  useEffect(() => {
    const root = editor.current!;
    const selector = `.${markerClass}`;
    const sync = () => setHosts(Array.from(root.querySelectorAll<HTMLElement>(selector)));
    const containsPreview = (node: Node) =>
      node instanceof Element && (node.matches(selector) || node.querySelector(selector) !== null);
    // Crepe also mounts and removes code blocks as they scroll in and out of view.
    const observer = new MutationObserver((changes) => {
      for (const { addedNodes, removedNodes } of changes) {
        if ([...addedNodes, ...removedNodes].some(containsPreview)) {
          sync();
          break;
        }
      }
    });
    observer.observe(root, { childList: true, subtree: true });
    sync();
    return () => observer.disconnect();
  }, [editor]);
  return hosts.map(host => createPortal(
    <MermaidDiagram source={host.firstElementChild?.textContent ?? ""} editing />,
    host,
    host.id,
  ));
}
