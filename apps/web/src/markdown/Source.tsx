import { FindBinding } from "../find/binding";
import {
  acceptCompletion,
  autocompletion,
  completionKeymap,
} from "@codemirror/autocomplete";
import { sourceFindExtension, sourceSurface } from "../find/sourceFind";
import { useContext, useEffect, useMemo, useRef, type RefObject } from "react";
import {
  ViewPlugin, type ViewUpdate,
  drawSelection,
  EditorView,
  highlightSpecialChars,
  keymap,
  placeholder,
} from "@codemirror/view";
import { json } from "@codemirror/lang-json";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { basicSetup } from "codemirror";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
} from "@codemirror/commands";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { fenceLanguage, liveCodeHighlight } from "./codeHighlight";
import { liveStyle } from "./liveStyle";
import { liveKeys } from "./liveCommands";
import { livePreview } from "./livePreview";
import type { MarkdownIO } from "./MarkdownView";
import { changedRange } from "./textFile";
import { wikiLinkCompletion } from "./wikilinkCompletion";

// Saving and uploading temporarily make the document inert. Restore its caret
// after React unlocks it, unless the user has focused something else.
export function resumeWriting(
  view: Pick<EditorView, "dom" | "root" | "focus">,
  trigger: Element | null,
) {
  requestAnimationFrame(() => {
    function restore() {
      const active = view.root.activeElement;
      if (view.dom.isConnected && (active === trigger || active === document.body)) view.focus();
    }
    const locked = view.dom.closest("[inert]");
    if (!locked) return restore();
    // React can commit the unlocked document after the first animation frame.
    const observer = new MutationObserver(() => {
      if (locked.hasAttribute("inert")) return;
      observer.disconnect();
      restore();
    });
    observer.observe(locked, { attributes: true, attributeFilter: ["inert"] });
  });
}

const insertionBookmarks = ViewPlugin.fromClass(class {
  pending = new Set<{ from: number; to: number }>();
  update({ changes }: ViewUpdate) {
    if (changes.empty) return;
    for (const point of this.pending) {
      const empty = point.from === point.to;
      point.from = changes.mapPos(point.from, 1);
      point.to = empty ? point.from : Math.max(point.from, changes.mapPos(point.to, -1));
    }
  }
});

export function captureInsertion(view: EditorView | null) {
  if (!view) return;
  const { from, to } = view.state.selection.main, point = { from, to };
  const pending = view.plugin(insertionBookmarks)?.pending;
  pending?.add(point);
  const trigger = view.root.activeElement;
  function cancel() { pending?.delete(point); }
  return Object.assign((text: string) => {
    if (!view.dom.isConnected || (pending && !pending.has(point))) return false;
    cancel();
    view.dispatch({
      changes: { ...point, insert: text },
      selection: { anchor: point.from + text.length },
      userEvent: "input.paste", annotations: isolateHistory.of("full"),
      scrollIntoView: true,
    });
    resumeWriting(view, trigger);
    return true;
  }, { cancel });
}

export function applyDocumentText(view: EditorView, text: string) {
  const old = view.state.doc.toString();
  if (old === text) return;
  const { start, oldEnd, newEnd } = changedRange(old, text);
  const map = (position: number) => {
    if (position <= start) return position;
    if (position >= oldEnd) return position + newEnd - oldEnd;
    return start + Math.min(position - start, newEnd - start);
  };
  const { anchor, head } = view.state.selection.main;
  view.dispatch({
    changes: {
      from: start,
      to: oldEnd,
      insert: text.slice(start, newEnd),
    },
    selection: { anchor: map(anchor), head: map(head) },
    userEvent: "input.format.save",
    annotations: isolateHistory.of("full"),
    scrollIntoView: false,
  });
}

export default function Source({
  text,
  onChange,
  label,
  focus = false,
  language = "markdown",
  editor,
  live = false,
  io,
  wikiLinks,
}: {
  text: string;
  onChange: (v: string) => void;
  label: string;
  focus?: boolean;
  language?: "markdown" | "json" | "text";
  editor?: RefObject<EditorView | null>;
  live?: boolean;
  io?: MarkdownIO;
  wikiLinks?: readonly string[];
}) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null);
  const find = useContext(FindBinding);
  const synced = useRef(text);
  const props = useRef({ onChange, io, wikiLinks });
  props.current = { onChange, io, wikiLinks };
  const compartment = useMemo(() => new Compartment(), []);
  const wikiCompletion = useMemo(
    () => wikiLinkCompletion(() => props.current.wikiLinks ?? []),
    [],
  );
  const languageData = useMemo(
    () =>
      language === "markdown"
        ? EditorState.languageData.of(() => [{ autocomplete: wikiCompletion }])
        : [],
    [language, wikiCompletion],
  );
  const setup = useMemo(
    () => [
      live
        ? [
            history(),
            autocompletion(),
            keymap.of([
              ...defaultKeymap,
              ...historyKeymap,
              ...completionKeymap,
              { key: "Tab", run: acceptCompletion },
              indentWithTab,
            ]),
            drawSelection(),
            highlightSpecialChars(),
            liveStyle,
            liveCodeHighlight,
            livePreview({
              get image() {
                return props.current.io?.image;
              },
              get link() {
                return props.current.io?.link;
              },
            }),
            Prec.highest(liveKeys),
            placeholder("开始写作…"),
          ]
        : [
            basicSetup,
            ...(language === "markdown" ? [liveCodeHighlight] : []),
            Prec.highest(keymap.of([{ key: "Tab", run: acceptCompletion }])),
            Prec.highest(keymap.of([indentWithTab])),
          ],
      language === "markdown"
        ? [
            markdown({ base: markdownLanguage, codeLanguages: fenceLanguage }),
            languageData,
          ]
        : language === "json" ? json() : [],
      EditorView.contentAttributes.of({
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
      }),
    ],
    [live, label, language, languageData],
  );
  useEffect(() => {
    const cm = new EditorView({
      parent: host.current!,
      doc: text,
      extensions: [
        compartment.of(setup),
        insertionBookmarks,
        find ? sourceFindExtension : [],
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            synced.current = u.state.doc.toString();
            props.current.onChange(synced.current);
            find?.changed();
          }
        }),
      ],
    });
    view.current = cm;
    const detach = find?.attach(sourceSurface(cm));
    if (editor) editor.current = cm;
    return () => {
      if (editor?.current === cm) editor.current = null;
      detach?.();
      cm.destroy();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    const cm = view.current;
    if (cm && compartment.get(cm.state) !== setup)
      cm.dispatch({ effects: compartment.reconfigure(setup) });
    if (focus) cm?.focus();
  }, [setup, focus]);
  useEffect(() => {
    const cm = view.current;
    if (!cm) return;
    const old = synced.current;
    if (old === text) return;
    const { start, oldEnd, newEnd } = changedRange(old, text);
    const { from, to } = cm.state.selection.main;
    cm.dispatch({
      changes: { from: start, to: oldEnd, insert: text.slice(start, newEnd) },
      selection:
        from === start && to === oldEnd ? { anchor: newEnd } : undefined,
    });
  }, [text]);
  return <div className="source" ref={host} />;
}
