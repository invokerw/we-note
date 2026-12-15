import { useContext, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button } from "antd";
import Vditor from "vditor";
import "vditor/dist/index.css";
import "vditor/dist/js/i18n/zh_CN.js";
import "vditor/dist/js/icons/ant.js";
import luteURL from "vditor/dist/js/lute/lute.min.js?url";
import { getColorScheme, useColorScheme } from "../../appearance";
import { FindBinding } from "../../find/binding";
import { readSurface } from "../../find/dom";
import type { RichWriting } from "../../markdown/crepeSource";
import type { MarkdownIO } from "../../markdown/MarkdownView";
import { bindImages } from "./images";
import { vditorSource } from "./source";
import "./editor.css";

type WritingMode = "ir" | "wysiwyg";
type Props = {
  mode: WritingMode;
  text: string;
  edit: (text: string) => void;
  writing?: RefObject<RichWriting | null>;
  imageURL?: (url: string) => Promise<string>;
  insertImage: () => void;
  link?: MarkdownIO["link"];
  changeMode: (mode: WritingMode | "split") => void;
  toggleTheme: () => void;
};

const shortcuts: Partial<Record<string, WritingMode | "split">> = {
  Digit7: "wysiwyg", Digit8: "ir", Digit9: "split",
};

// Load the parser as a same-origin classic script. Vditor recognizes this ID
// and skips its own async loader. Never mount an editor after its note closed.
let lute: Promise<void> | undefined;
function loadLute() {
  return lute ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = luteURL;
    function failed() {
      script.remove();
      lute = undefined;
      reject(Error("无法加载 Markdown 解析器"));
    }
    script.onload = () => {
      if (typeof Lute === "undefined" || typeof Lute.New !== "function") return failed();
      script.id = "vditorLuteScript";
      resolve();
    };
    script.onerror = failed;
    document.head.append(script);
  });
}

function toolbarAction(name: string, tip: string, icon: string, click: () => void) {
  return { name, tip, icon: `<svg><use href="#vditor-icon-${icon}"></use></svg>`, click };
}

export default function VditorEditor(props: Props) {
  const { mode, writing, text } = props;
  const latest = useRef(props);
  latest.current = props;
  const root = useRef<HTMLDivElement>(null);
  const find = useContext(FindBinding);
  const theme = useColorScheme() === "dark" ? "dark" : "classic";
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const editor = useRef<Vditor | null>(null);
  const source = useRef(text);
  const convert = useRef<(value: string) => string>(null);

  // Vditor debounces its input callback for undo. Reflect DOM edits in the
  // host draft immediately, even if Save or a mode switch follows the input.
  function sync() {
    const instance = editor.current;
    if (!instance || !convert.current || instance.vditor[mode]!.composingLock) return;
    const next = convert.current(instance.getValue());
    if (next === source.current) return;
    source.current = next;
    latest.current.edit(next);
    find?.changed();
  }

  useLayoutEffect(() => {
    let active = true, instance: Vditor | undefined;
    let detach: (() => void) | undefined;
    let releaseImages: (() => void) | undefined;
    const host = root.current!;
    function closeMenu(event: Event) {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      const panels = host.querySelectorAll<HTMLElement>(".vditor-toolbar .vditor-hint");
      const open = Array.from(panels).find(item => item.getClientRects().length);
      if (!open) return;
      event.preventDefault();
      open.style.display = "none";
      open.parentElement?.querySelector("button")?.focus({ preventScroll: true });
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing) closeMenu(event);
    }
    window.addEventListener("keydown", escape);
    window.addEventListener("wenote-choice-back", closeMenu);
    loadLute().then(() => {
      if (!active) return;
      source.current = latest.current.text;
      instance = new Vditor(host, {
        mode, value: "", height: "100%", width: "100%",
        placeholder: "开始写作…", cache: { enable: false },
        theme: getColorScheme() === "dark" ? "dark" : "classic",
        i18n: window.VditorI18n, icon: undefined, cdn: ".",
        // Code, math and diagrams are rendered by WeNote in split/read mode.
        preview: {
          mode: "editor", theme: { current: "" }, hljs: { enable: false },
          markdown: { sanitize: true, codeBlockPreview: false, mathBlockPreview: false, inlineMath: false, toc: false },
          render: { media: { enable: false } },
        },
        link: { isOpen: false, click(element) {
          const href = element.getAttribute("href") ?? element.textContent ?? "";
          if (!href || latest.current.link?.(href, element.textContent ?? "")) return;
          if (/^https?:\/\//i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
        } },
        toolbar: [
          "headings", "bold", "italic", "|", "check", "list", "ordered-list", "|",
          "link", toolbarAction("picture", "插入图片", "upload", () => latest.current.insertImage()),
          "|", "undo", "redo",
          { name: "more", tip: "更多格式", toolbar: ["strike", "quote", "inline-code", "code", "table", "line"] },
          toolbarAction("wenote-theme", "主题", "theme", () => latest.current.toggleTheme()),
        ],
        input: () => { if (active) sync(); },
        after() {
          if (!active || !instance) return;
          const current = instance;
          editor.current = current;
          const view = current.vditor[mode]!;
          const dom = view.element;
          dom.setAttribute("aria-label", "Vditor Markdown 正文");
          dom.setAttribute("role", "textbox");
          dom.setAttribute("aria-multiline", "true");
          if (latest.current.imageURL) releaseImages = bindImages(dom, current.vditor.lute, latest.current.imageURL);
          if (source.current) current.setValue(source.current, true);
          convert.current = vditorSource(source.current, current.getValue());
          detach = find?.attach(readSurface(dom, dom));
          if (writing) writing.current = {
            focusedView: () => document.activeElement === dom
              ? { dom, root: document, composing: view.composingLock, focus: () => current.focus() } : undefined,
            async compositionEnd() {
              if (view.composingLock) {
                dom.blur();
                await new Promise(resolve => setTimeout(resolve, 0));
                if (view.composingLock) throw Error("请先完成输入再保存");
              }
              if (active) sync();
            },
            insertion() {
              const selection = window.getSelection();
              const range = selection?.rangeCount && dom.contains(selection.anchorNode)
                ? selection.getRangeAt(0).cloneRange() : view.range?.cloneRange();
              return markdown => {
                if (!active) return false;
                if (range && dom.contains(range.commonAncestorContainer)) {
                  selection?.removeAllRanges();
                  selection?.addRange(range);
                  view.range = range;
                }
                current.insertMD(markdown);
                sync();
                return true;
              };
            },
            focus: () => current.focus(),
            selectionText: () => current.getSelection(),
          };
          setReady(true);
        },
      });
    }).catch(() => { if (active) setError("Vditor 加载失败，仍可在分屏编辑中修改原文。"); });
    return () => {
      active = false;
      window.removeEventListener("keydown", escape);
      window.removeEventListener("wenote-choice-back", closeMenu);
      detach?.();
      releaseImages?.();
      if (writing) writing.current = null;
      editor.current = null;
      instance?.destroy();
    };
  }, [mode, find, writing]);

  useLayoutEffect(() => { editor.current?.setTheme(theme); }, [theme]);
  useLayoutEffect(() => {
    const current = editor.current;
    if (!current || source.current === text) return;
    current.setValue(text, true);
    source.current = text;
    convert.current = vditorSource(text, current.getValue());
    find?.changed();
  }, [text, ready, find]);

  return <section className="vditor-document" aria-label="Vditor Markdown"
    onInput={sync} onCompositionEnd={sync} onClick={sync} onBlur={sync}
    onKeyDownCapture={event => {
      // Keep Vditor mode shortcuts in sync with WeNote's mode menu.
      if (event.nativeEvent.isComposing || !(event.metaKey || event.ctrlKey) || !event.altKey || event.shiftKey) return;
      const next = shortcuts[event.code];
      if (!next) return;
      event.preventDefault();
      event.stopPropagation();
      sync();
      props.changeMode(next);
    }}>
    {error ? <p role="alert">{error} <Button onClick={() => props.changeMode("split")}>打开分屏编辑</Button></p>
      : !ready && <p role="status">正在载入 Vditor Markdown…</p>}
    <div ref={root} />
  </section>;
}
