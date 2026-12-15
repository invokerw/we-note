import { useContext, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button } from "antd";
import Vditor from "vditor";
import "vditor/dist/index.css";
import "vditor/dist/js/i18n/zh_CN.js";
import "vditor/dist/js/icons/ant.js";
import { loadLute, transformIR } from "./lute";
import { textareaSurface } from "../../find/textareaFind";
import { sourceCommand } from "./sourceCommand";
import { getColorScheme, useColorScheme } from "../../appearance";
import { FindBinding } from "../../find/binding";
import { readSurface } from "../../find/dom";
import type { RichWriting } from "../../markdown/crepeSource";
import type { MarkdownIO } from "../../markdown/MarkdownView";
import { bindImages } from "./images";
import { useWikiCompletion } from "./useWikiCompletion";
import { irFindExcluded, IRPreviews, prepareIR } from "./IRPreviews";
import { vditorSource } from "./source";
import "./editor.css";

type Props = {
  text: string;
  onSource?: (source: HTMLTextAreaElement | null) => void;
  focusSource?: boolean;
  edit: (text: string) => void;
  writing?: RefObject<RichWriting | null>;
  imageURL?: (url: string) => Promise<string>;
  insertImage: () => void;
  link?: MarkdownIO["link"];
  wikiLinks?: readonly string[];
  resolveNote?: (raw: string) => string | undefined;
  openSplit: () => void;
  toggleTheme: () => void;
};

// Mirror the textarea's wrapping so a logical line keeps one gutter number
// even when it spans several rows. The mirror never receives input or focus.
function SourceLines({ input, text }: { input: HTMLTextAreaElement; text: string }) {
  const gutter = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = gutter.current!;
    const sync = () => { el.scrollTop = input.scrollTop; };
    const resize = new ResizeObserver(() => { el.style.width = `${input.clientWidth}px`; sync(); });
    resize.observe(input);
    input.addEventListener("scroll", sync, { passive: true });
    return () => { resize.disconnect(); input.removeEventListener("scroll", sync); };
  }, [input]);
  useLayoutEffect(() => { gutter.current!.scrollTop = input.scrollTop; }, [input, text]);
  return <div className="vditor-lines" ref={gutter} aria-hidden="true">
    {text.split("\n").map((line, index) => <div key={index} data-number={index + 1}>{line || "\u200b"}</div>)}
  </div>;
}

// The editor clips anything above the toolbar. Keep Vditor’s labels and shortcuts.
function toolbarItem(name: string, tipPosition: "s" | "se" | "sw" = "s") {
  return { name, tipPosition };
}

function toolbarAction(tip: string, icon: string, click: () => void) {
  return { tip, icon: `<svg><use href="#vditor-icon-${icon}"></use></svg>`, click };
}

// Four leading ASCII spaces would turn a paragraph into a Markdown code block.
function atParagraphStart(root: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.isCollapsed || !selection.rangeCount) return false;
  const before = selection.getRangeAt(0).cloneRange();
  const node = before.startContainer;
  if (node === root) return !root.textContent;
  const paragraph = (node instanceof Element ? node : node.parentElement)?.closest("p");
  if (paragraph?.parentElement !== root) return false;
  before.setStart(paragraph, 0);
  return /(^|\n)[\u200b\u3000]*$/.test(before.toString());
}

export default function VditorEditor(props: Props) {
  const { writing, text, onSource } = props;
  const mode = onSource ? "sv" : "ir";
  const latest = useRef(props);
  latest.current = props;
  const root = useRef<HTMLDivElement>(null);
  const find = useContext(FindBinding);
  const theme = useColorScheme() === "dark" ? "dark" : "classic";
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const editor = useRef<Vditor | null>(null);
  const wiki = useWikiCompletion(editor, props.wikiLinks, props.resolveNote);
  const source = useRef(text);
  const convert = useRef<(value: string) => string>(null);
  const [attempt, retry] = useState(0);

  // Vditor debounces its input callback for undo. Reflect DOM edits in the
  // host draft immediately, even if Save or a mode switch follows the input.
  function sync() {
    const instance = editor.current;
    if (!instance || instance.vditor[mode]!.composingLock) return;
    // getValue() adds a final newline in SV. The textarea holds the exact input.
    const next = mode === "sv" ? instance.vditor.sv!.element.value : convert.current!(instance.getValue());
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
        tab: "    ",
        placeholder: "开始写作…", cache: { enable: false },
        theme: getColorScheme() === "dark" ? "dark" : "classic",
        i18n: window.VditorI18n, icon: undefined, cdn: ".",
        // Both preview panes use Vditor.md2html with local math and diagram renderers.
        preview: {
          mode: "editor", theme: { current: "" }, hljs: { enable: false },
          markdown: { sanitize: true, codeBlockPreview: true, mathBlockPreview: true, inlineMath: true, toc: false },
          render: { media: { enable: false } },
        },
        link: { isOpen: false, click(element) {
          const href = element.getAttribute("href") ?? element.textContent ?? "";
          if (!href || latest.current.link?.(href, element.textContent ?? "")) return;
          if (/^https?:\/\//i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
        } },
        toolbar: [
          toolbarItem("headings", "se"), toolbarItem("bold"), toolbarItem("italic"), "|",
          toolbarItem("check"), toolbarItem("list"), toolbarItem("ordered-list"), "|", toolbarItem("link"),
          { ...toolbarItem("picture"), ...toolbarAction("插入图片", "upload", () => latest.current.insertImage()) },
          "|", toolbarItem("undo"), toolbarItem("redo"),
          { ...toolbarItem("more"), tip: "更多格式", toolbar: ["strike", "quote", "inline-code", "code", "table", "line"] },
          { ...toolbarItem("wenote-theme", "sw"), ...toolbarAction("正文样式", "theme", () => latest.current.toggleTheme()) },
        ],
        input: () => { if (active) sync(); },
        after() {
          if (!active || !instance) return;
          const current = instance;
          editor.current = current;
          const view = current.vditor[mode]!;
          const dom = view.element;
          dom.setAttribute("aria-label", onSource ? "笔记源码" : "Vditor Markdown 正文");
          dom.setAttribute("role", "textbox");
          dom.setAttribute("aria-multiline", "true");
          if (!onSource) {
            transformIR(current.vditor.lute, prepareIR);
            if (latest.current.imageURL) releaseImages = bindImages(dom, current.vditor.lute, latest.current.imageURL);
          }
          if (source.current) current.setValue(source.current, true);
          if (dom instanceof HTMLTextAreaElement) {
            onSource?.(dom);
            detach = find?.attach(textareaSurface(dom));
            if (latest.current.focusSource) current.focus();
          } else {
            convert.current = vditorSource(source.current, current.getValue());
            detach = find?.attach(readSurface(dom, dom, irFindExcluded));
          }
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
            run: dom instanceof HTMLTextAreaElement ? (id, options) => sourceCommand(current, dom, id, options) : undefined,
            insertion() {
              if (dom instanceof HTMLTextAreaElement) {
                const { selectionStart, selectionEnd } = dom;
                return markdown => {
                  if (!active) return false;
                  dom.setSelectionRange(selectionStart, selectionEnd);
                  current.insertMD(markdown);
                  sync();
                  return true;
                };
              }
              const ir = current.vditor.ir!;
              const selection = window.getSelection();
              const range = selection?.rangeCount && dom.contains(selection.anchorNode)
                ? selection.getRangeAt(0).cloneRange() : ir.range?.cloneRange();
              return markdown => {
                if (!active) return false;
                if (range && dom.contains(range.commonAncestorContainer)) {
                  selection?.removeAllRanges();
                  selection?.addRange(range);
                  ir.range = range;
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
    }).catch(() => { if (active) setError("Vditor 加载失败。"); });
    return () => {
      active = false;
      window.removeEventListener("keydown", escape);
      window.removeEventListener("wenote-choice-back", closeMenu);
      detach?.();
      releaseImages?.();
      if (writing) writing.current = null;
      onSource?.(null);
      editor.current = null;
      instance?.destroy();
    };
  }, [find, writing, mode, onSource, attempt]);

  useLayoutEffect(() => { editor.current?.setTheme(theme); }, [theme]);
  useLayoutEffect(() => {
    const current = editor.current;
    if (!current || source.current === text) return;
    const input = mode === "sv" ? current.vditor.sv!.element : null;
    const position = input && [input.selectionStart, input.selectionEnd, input.scrollTop];
    current.setValue(text, true);
    if (input && position) {
      input.setSelectionRange(position[0], position[1]);
      input.scrollTop = position[2];
    }
    source.current = text;
    if (!input) convert.current = vditorSource(text, current.getValue());
    find?.changed();
  }, [text, ready, find, mode]);

  function input() {
    sync();
    wiki.update();
  }

  // Chromium redirects key presses on editable descendants to the editor.
  // Only suspend editing while the link itself has keyboard focus.
  function focusWiki(event: React.FocusEvent<HTMLElement>) {
    if (!event.target.dataset.wikiHref) return;
    if (event.type === "focus") event.target.contentEditable = "false";
    else event.target.removeAttribute("contenteditable");
  }

  function openWiki(event: React.MouseEvent | React.KeyboardEvent) {
    if (event.shiftKey || !(event.target instanceof HTMLElement)) return;
    const href = event.target.dataset.wikiHref;
    if (!href || !props.link?.(href, event.target.textContent ?? "")) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return <section className="vditor-document" aria-label="Vditor Markdown"
    onInput={input} onCompositionStart={wiki.close} onCompositionEnd={input} onClick={sync}
    onBlur={() => { sync(); wiki.close(); }}
    onFocusCapture={focusWiki} onBlurCapture={focusWiki}
    onClickCapture={event => { if (window.getSelection()?.isCollapsed) openWiki(event); }}
    onKeyUpCapture={event => {
      if (event.target instanceof HTMLElement && event.target.dataset.wikiHref) event.stopPropagation();
    }}
    onKeyDownCapture={event => {
      if (wiki.keyDown(event)) return;
      if (event.target instanceof HTMLElement && event.target.dataset.wikiHref) {
        event.stopPropagation();
        if (event.key === "Enter" && !event.nativeEvent.isComposing) openWiki(event);
        return;
      }
      if (event.key === "Tab" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.nativeEvent.isComposing) {
        const ir = editor.current?.vditor.ir?.element;
        if (ir && event.target === ir && atParagraphStart(ir)) {
          event.preventDefault();
          event.stopPropagation();
          document.execCommand("insertText", false, "\u3000\u3000");
          return;
        }
      }
      // Intercept all native mode shortcuts to keep the host in control of the active mode.
      if (!(event.metaKey || event.ctrlKey) || !event.altKey || event.shiftKey || !/^Digit[7-9]$/.test(event.code)) return;
      event.preventDefault();
      event.stopPropagation();
      if (mode === "ir" && event.code === "Digit9" && !event.nativeEvent.isComposing) {
        sync();
        props.openSplit();
      }
    }}>
    {error ? <p role="alert">{error} {onSource
      ? <Button onClick={() => { setError(""); retry(n => n + 1); }}>重新加载编辑器</Button>
      : <Button onClick={props.openSplit}>打开分屏编辑</Button>}</p>
      : !ready && <p role="status">正在载入 Vditor Markdown…</p>}
    <div ref={root} />
    {!onSource && ready && editor.current?.vditor.ir && <IRPreviews root={editor.current.vditor.ir.element} />}
    {wiki.popup}
    {onSource && ready && editor.current?.vditor.sv && <SourceLines input={editor.current.vditor.sv.element} text={text} />}
  </section>;
}
