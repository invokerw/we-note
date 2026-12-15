import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { entryName } from "../entryPaths";
import "./wikiLinkMenu.css";

export type WikiMenu = {
  candidates: string[];
  selected: number;
  left: number;
  top: number;
  bottom: number;
};

export function WikiLinkMenu({ wikiMenu, chooseWikiLink }: {
  wikiMenu: WikiMenu;
  chooseWikiLink: (path: string) => void;
}) {
  const listbox = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = listbox.current;
    if (!list) return;
    const { top, bottom, left } = wikiMenu;
    const below = bottom + 4;
    list.style.left = `${Math.max(4, Math.min(left, innerWidth - list.offsetWidth - 4))}px`;
    list.style.top = `${Math.max(4, below + list.offsetHeight <= innerHeight ? below : top - list.offsetHeight - 4)}px`;
    const selected = list.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (list.contains(document.activeElement)) selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: "nearest" });
  }, [wikiMenu]);
  return createPortal(
    <div
      className="crepe-wiki-link-menu"
      role="listbox"
      aria-label="选择笔记"
      ref={listbox}
    >
      {wikiMenu.candidates.map((path, index) => {
        const name = entryName(path);
        const folder = path.slice(0, Math.max(0, path.length - name.length - 1));
        return (
          <button
            key={path}
            title={path}
            type="button"
            role="option"
            aria-selected={index === wikiMenu.selected}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => chooseWikiLink(path)}
          >
            <span>{name}</span>
            <small>{folder || "笔记库根目录"}</small>
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
