import { TagCompletion } from "./TagCompletion";
import { useTags } from "../TagLibrary";
import { TemplateInsert } from "../journal/TemplateInsert";
import { readSurface } from "../find/dom";
import { FindBinding, useFindMessage } from "../find/binding";
import { createPortal } from "react-dom";
import { boardText, boardStrokes, Whiteboard } from "./Whiteboard";
import type { DocumentMode } from "./modes";
import type { RichWriting } from "./crepeSource";
import { lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import SplitEditor from "./SplitEditor";
import { inspect, linkTarget, taskCheckChange, taskOffset, type Branch } from "./document";
import Source, { captureInsertion } from "./Source";
import { sourceMarks } from "./format";
import { sourceAction } from "./sourceToolbar";
import { MarkdownThemePanel } from "./MarkdownThemePicker";
import { pictureTypes } from "../api";
import { LinkDialog } from "./LinkDialog";
import { useOpenNoteFind } from "../find/NoteFind";
import type { ActionId, ActionOptions, MarkId } from "./toolbar";
import "./toolbar.css";
import { EditorView } from "@codemirror/view";
import { MarkdownView, TagLink, type MarkdownIO } from "./MarkdownView";
import { MarkdownToolbar } from "./MarkdownToolbar";
import type { MarkdownTheme } from "./themes";
import {
  defaultMarkdownPreferences,
  type MarkdownPreferences,
} from "../preferences";
export { MarkdownView, type MarkdownIO } from "./MarkdownView";

function Branches({
  items,
  jump,
}: {
  items: Branch[];
  jump: (n: Branch) => void;
}) {
  return (
    <ul>
      {items.map((n) => (
        <li key={n.offset}>
          {n.children.length ? (
            <details open>
              <summary>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    jump(n);
                  }}
                >
                  {n.title}
                </button>
              </summary>
              <Branches items={n.children} jump={jump} />
            </details>
          ) : (
            <button onClick={() => jump(n)}>{n.title}</button>
          )}
        </li>
      ))}
    </ul>
  );
}
const CrepeEditor = lazy(() => import("./CrepeEditor"));
const VditorPreview = lazy(() => import("../plugins/vditor/Preview"));
const VditorEditor = lazy(() => import("../plugins/vditor/Editor"));
export type Mode = DocumentMode | "edit";
export function Document({
  text,
  edit,
  mode,
  setMode,
  io,
  editor,
  markdown = true, vditor = false, templateFile = false,
  focusSource = false,
  writing, upload, imageURL,
  metadataHost, resolveNote, openOutline, wikiLinks,
  attach,
  preferences = defaultMarkdownPreferences,
  onPreferencesChange,
}: {
  text: string;
  edit: (s: string) => void;
  mode: Mode;
  setMode: (m: Mode) => void;
  io: MarkdownIO;
  editor: RefObject<EditorView | null>;
  markdown?: boolean;
  vditor?: boolean;
  templateFile?: boolean;
  focusSource?: boolean;
  writing?: RefObject<RichWriting | null>;
  upload?: (file: File) => Promise<string>;
  imageURL?: (url: string) => Promise<string>;
  metadataHost?: HTMLElement | null;
  openOutline?: () => void;
  resolveNote?: (raw: string) => string | undefined;
  wikiLinks?: readonly string[];
  attach?: (file: File, bookmark: ReturnType<RichWriting["insertion"]>) => void;
  preferences?: MarkdownPreferences;
  onPreferencesChange?: (patch: Partial<MarkdownPreferences>) => void;
}) {
  const library = useTags();
  const previewIO = library && markdown ? { ...io, tag: library.open } : io;
  const metadataText =
    markdown && metadataHost !== null ? text : "";
  const info = useMemo(() => inspect(metadataText), [metadataText]);
  const root = useRef<HTMLDivElement>(null);
  const [themePreview, setThemePreview] = useState<MarkdownTheme | null>(null);
  const theme = markdown ? themePreview ?? preferences.theme : undefined;
  const [themeOpen, openTheme] = useState(false);
  const shell = useRef<HTMLDivElement>(null), themeButton = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  const [width, setWidth] = useState(0);
  const [link, setLink] = useState<{ text: string; insert: (s: string) => boolean; cancel?: () => void } | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const pendingImage = useRef<ReturnType<RichWriting["insertion"]> | undefined>(undefined);
  useEffect(() => {
    const input = imageInput.current;
    const cancel = () => { pendingImage.current?.cancel?.(); pendingImage.current = undefined; };
    input?.addEventListener("cancel", cancel);
    return () => { input?.removeEventListener("cancel", cancel); cancel(); };
  }, [mode]);
  const [hint, setHint] = useState("");
  const [marks, setMarks] = useState<MarkId[]>([]);
  const openFind = useOpenNoteFind();
  const drawer = width < (mode === "split" ? 920 : 680);
  function closeTheme() {
    openTheme(false);
    setThemePreview(null);
    requestAnimationFrame(() => themeButton.current?.focus({ preventScroll: true }));
  }
  function applyTheme() {
    if (themePreview) onPreferencesChange?.({ theme: themePreview });
    closeTheme();
  }
  useEffect(() => {
    if ((!themeOpen && !themePreview) || link) return;
    const back = (event: Event) => {
      if (document.querySelector("dialog[open]:not(.markdown-theme-panel), .ant-dropdown:not(.ant-dropdown-hidden)")) return;
      event.preventDefault(); closeTheme();
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) back(event); };
    window.addEventListener("keydown", escape);
    window.addEventListener("wenote-choice-back", back);
    return () => { window.removeEventListener("keydown", escape); window.removeEventListener("wenote-choice-back", back); };
  }, [themeOpen, themePreview, link]);
  useEffect(() => () => link?.cancel?.(), [link]);
  const previousMode = useRef(mode);
  const focusFrom = useRef<Element | null>(null);
  useLayoutEffect(() => {
    focusFrom.current = mode === "crepe" && previousMode.current !== mode
      ? document.activeElement : null;
    previousMode.current = mode;
  }, [mode]);
  const [sourceInput, setSourceInput] = useState<HTMLTextAreaElement | null>(null);
  const jumpOffset = useRef<number | null>(null);
  const scrollToHeading = useCallback(() => {
    if (mode === "read" && jumpOffset.current !== null) {
      root.current
        ?.querySelector(`[data-block-start="${jumpOffset.current}"]`)
        ?.scrollIntoView({ block: "center" });
      jumpOffset.current = null;
    }
  }, [mode]);
  useEffect(() => { if (!vditor) scrollToHeading(); }, [vditor, scrollToHeading]);
  function jump({ offset }: Pick<Branch, "offset">) {
    if (sourceInput) {
      sourceInput.focus();
      sourceInput.setSelectionRange(offset, offset);
      const lineNumber = text.slice(0, offset).split("\n").length;
      const line = root.current?.querySelector<HTMLElement>(`.vditor-lines [data-number="${lineNumber}"]`);
      if (line) sourceInput.scrollTop = line.offsetTop - sourceInput.clientHeight / 2;
      return;
    }
    const cm = editor.current;
    if (cm) {
      cm.dispatch({
        selection: { anchor: offset },
        effects: EditorView.scrollIntoView(offset, { y: "center" }),
      });
      cm.focus();
      return;
    }
    if (mode === "read")
      root.current
        ?.querySelector(`[data-block-start="${offset}"]`)
        ?.scrollIntoView({ block: "center" });
    else {
      jumpOffset.current = offset;
      setMode("read");
    }
  }
  const toggle = (offset: number) => {
    const change = taskCheckChange(text, offset);
    if (change)
      edit(text.slice(0, change.from) + change.insert + text.slice(change.to));
  };
  function refreshMarks() {
    const next = editor.current ? sourceMarks(editor.current.state) : writing?.current?.marks?.() ?? [];
    setMarks(previous => previous.join() === next.join() ? previous : next);
  }
  useEffect(() => {
    document.addEventListener("selectionchange", refreshMarks);
    return () => document.removeEventListener("selectionchange", refreshMarks);
  }, [mode, editor, writing]);
  function command(id: ActionId, options?: ActionOptions) {
    const cm = editor.current, rich = writing?.current;
    const selection = window.getSelection();
    if (mode === "split" && !selection?.isCollapsed && selection?.anchorNode && root.current?.querySelector(".split-preview")?.contains(selection.anchorNode)) {
      setHint("请在源码栏选择文字"); return;
    }
    if (cm?.composing || rich?.focusedView()?.composing) {
      const view = cm ?? rich?.focusedView();
      if (view) {
        view.dom.addEventListener("compositionend", () => setTimeout(() => {
          if (view.dom.isConnected) command(id, options);
        }, 0), { once: true });
        (view.dom.ownerDocument.activeElement as HTMLElement | null)?.blur();
      }
      return;
    }
    if (!cm && !rich) { setHint("请在分屏编辑的源码栏修改"); return; }
    setHint("");
    if (id === "image") {
      pendingImage.current?.cancel?.();
      pendingImage.current = rich?.insertion() ?? captureInsertion(cm);
      if (pendingImage.current) imageInput.current?.click();
      return;
    }
    if (id === "link") {
      const captured = rich?.insertion() ?? captureInsertion(cm);
      if (captured) setLink({ text: rich?.selectionText() ?? cm!.state.sliceDoc(cm!.state.selection.main.from, cm!.state.selection.main.to),
        insert: captured, cancel: captured.cancel });
      return;
    }
    if (cm) sourceAction(cm, id, options);
    else rich?.run?.(id, options);
    refreshMarks();
  }
  const vditorEditor = (source: boolean) => (
    <Suspense fallback="正在载入 Vditor Markdown…">
      <VditorEditor text={text} edit={edit} writing={writing} focusSource={focusSource}
        wikiLinks={source ? undefined : wikiLinks} resolveNote={resolveNote}
        onSource={source ? setSourceInput : undefined} imageURL={imageURL} insertImage={() => command("image")} link={io.link}
        openSplit={() => setMode("split")} toggleTheme={() => themeOpen ? closeTheme() : openTheme(true)} />
    </Suspense>
  );
  const sourcePane = vditor ? vditorEditor(true) : (
    <Source
      editor={editor}
      focus={focusSource}
      language={markdown ? "markdown" : "text"}
      label={markdown ? "笔记源码" : "纯文本正文"}
      text={text}
      onChange={edit}
      wikiLinks={wikiLinks}
    />
  );
  const strokes = markdown ? boardStrokes(text) : null;
  const inVditor = mode === "ir";
  const preview = vditor && !strokes ? (
    <Suspense fallback="正在载入预览…">
      <VditorPreview text={text} io={previewIO} outline={info.outline} onReady={scrollToHeading}
        toggle={mode === "split" ? (index, count) => {
          const offset = taskOffset(text, index, count);
          if (offset !== undefined) toggle(offset);
        } : undefined} />
    </Suspense>
  ) : <MarkdownView text={text} io={previewIO} toggle={mode === "split" ? toggle : undefined} />;
  const board = !!strokes && (inVditor || mode === "crepe" || mode === "read");
  const hasTools = markdown && !!onPreferencesChange && !board;
  useLayoutEffect(() => {
    const element = shell.current;
    if (!hasTools || !element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasTools]);
  const find = useContext(FindBinding);
  useFindMessage(board ? "此画布没有可查找的文字" : undefined);
  useLayoutEffect(() => {
    if (board || vditor || mode !== "read" || !find) return;
    const body = root.current?.querySelector<HTMLElement>(":scope > .reading, :scope > pre");
    if (body) return find.attach(readSurface(body, root.current!));
  }, [mode, board, find, markdown, vditor]);
  useEffect(() => { if (mode === "read") find?.changed(); }, [text, mode, find]);
  if (board)
    return (
      <Whiteboard
        strokes={strokes}
        change={mode !== "read" ? (lines) => edit(boardText(lines)) : undefined}
        activate={() => setMode(vditor ? "ir" : "crepe")}
      />
    );
  const metadata = markdown && (
    <>
      {!!info.outline.length && <Branches items={info.outline} jump={jump} />}
      <dl>
        {Object.entries(info.properties).filter(([key]) => key !== "tags" || !info.tags.length).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{typeof v === "string" ? v : JSON.stringify(v)}</dd>
          </div>
        ))}
      </dl>
      {!metadataHost && info.tags.map((t) => (
        <span className="tag" key={t}>
          #{t}{" "}
        </span>
      ))}
    </>
  );
  const body = (
    <div
      ref={root}
      className={"document-mode mode-" + mode}
      data-markdown-theme={theme}
      data-markdown-font-size={markdown ? preferences.fontSize : undefined}
      onKeyDownCapture={(e) => {
        if (
          !markdown ||
          !editor.current?.hasFocus ||
          editor.current.composing ||
          e.nativeEvent.isComposing ||
          !(e.ctrlKey || e.metaKey) ||
          e.shiftKey ||
          e.altKey
        )
          return;
        const key = e.key.toLowerCase();
        if (key === "b" || key === "i") {
          e.preventDefault();
          e.stopPropagation();
          command(key === "b" ? "bold" : "italic");
        }
      }}
    >
      {hasTools && (!inVditor || (!!themePreview && !themeOpen)) && <MarkdownToolbar width={width - (themeOpen && !drawer ? 320 : 0)}
        reading={mode === "read" || inVditor} outline={openOutline && (() => {
          openTheme(false); setThemePreview(null); openOutline();
        })} find={openFind}
        run={command} activeMarks={marks} themeButton={themeButton} themeOpen={themeOpen} trial={themePreview}
        toggleTheme={() => themeOpen ? closeTheme() : openTheme(true)} apply={applyTheme} cancel={closeTheme} />}
      {library && markdown && mode !== "read" && <TagCompletion key={mode + library.scope} root={root} text={text} editor={editor} writing={writing}/>}
      {templateFile && markdown && mode !== "read" && <TemplateInsert capture={() => writing?.current?.insertion() ?? captureInsertion(editor.current)} />}
      {hint && mode !== "read" && <p className="markdown-toolbar-hint" role="status">{hint}</p>}
      {link && <LinkDialog initial={link.text} insert={link.insert} close={() => {
        setLink(null);
        requestAnimationFrame(() => { editor.current?.focus(); writing?.current?.focus(); });
      }} />}
      {attach && <input ref={imageInput} type="file" hidden accept={pictureTypes} aria-label="选择插入的图片"
        onChange={event => {
          const file = event.target.files?.[0];
          const bookmark = pendingImage.current ?? writing?.current?.insertion() ?? captureInsertion(editor.current);
          pendingImage.current = undefined;
          if (file && bookmark) attach(file, bookmark);
          else bookmark?.cancel?.();
          event.target.value = "";
        }} />}
      {mode === "split" || mode === "edit" ? (
        <SplitEditor
          editor={editor}
          textarea={vditor ? sourceInput : undefined}
          source={sourcePane}
          label="源码栏"
          ratio={markdown ? preferences.splitRatio : undefined}
          linked={markdown ? preferences.syncScroll : undefined}
          onRatioChange={
            markdown
              ? (splitRatio) => onPreferencesChange?.({ splitRatio })
              : undefined
          }
          onLinkedChange={
            markdown
              ? (syncScroll) => onPreferencesChange?.({ syncScroll })
              : undefined
          }
        >
          {mode === "split" && preview}
        </SplitEditor>
      ) : inVditor ? (
        vditorEditor(false)
      ) : mode === "crepe" ? (
        <Suspense fallback="正在载入可视化编辑器…"><CrepeEditor focusFrom={focusFrom} text={text} edit={edit} writing={writing} upload={upload} imageURL={imageURL} wikiLinks={wikiLinks} openLink={io.link} openSplit={() => setMode("split")} /></Suspense>
      ) : markdown ? (
        preview
      ) : (
        <pre>{text}</pre>
      )}
      {metadataHost === undefined && metadata && (
        <details className="metadata">
          <summary>目录与属性</summary>
          {metadata}
        </details>
      )}
    </div>
  );
  const documentView = hasTools ? <div className="markdown-workbench" ref={shell} data-theme-panel={themeOpen || undefined}>
    {body}
    {themeOpen && <MarkdownThemePanel drawer={drawer} width={width} value={preferences.theme} trial={themePreview}
      choose={theme => {
        if (theme === preferences.theme) return closeTheme();
        setThemePreview(theme);
        if (drawer) { openTheme(false); requestAnimationFrame(() => themeButton.current?.focus()); }
      }} close={closeTheme} apply={applyTheme} />}
  </div> : body;
  if (!metadataHost || !metadata) return documentView;
  const outgoing = new Map<string, string>();
  for (const href of info.links) {
    const path = resolveNote?.(linkTarget(href));
    if (path) outgoing.set(path, href);
  }
  return (
    <>
      {documentView}
      {createPortal(
        <>
        <section aria-label="目录与属性">
          <h2>目录与属性</h2>
          {metadata}
          {!info.outline.length &&
            !Object.keys(info.properties).length &&
            !info.tags.length && <p>当前笔记没有标题、属性或标签。</p>}
        </section>
        <section className="note-tags" data-markdown-theme={theme} aria-label="本文标签">
          <h2>本文标签</h2>
          {info.tags.length ? info.tags.map(name => library ?
            <TagLink key={name} name={name} open={library.open} /> :
            <span key={name}>#{name} </span>) : <p>在正文输入 #标签 即可添加</p>}
          {library?.dirty && <p>保存后更新标签列表</p>}
        </section>
        {outgoing.size > 0 && <section aria-label="本文链接"><h2>本文链接</h2><ul>
          {Array.from(outgoing, ([path, href]) => <li key={path}><button onClick={() => io.link?.(href, path)}>{path}</button></li>)}
        </ul></section>}
        </>,
        metadataHost,
      )}
    </>
  );
}
