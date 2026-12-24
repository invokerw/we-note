import { readSurface } from "./dom";
import type { FindSurface } from "./matches";

// Native textareas have no addressable text nodes. A synchronized mirror paints
// behind the existing control, which retains its IME, undo and plugin permissions.
export function textareaSurface(input: HTMLTextAreaElement): FindSurface {
  const mirror = document.createElement("pre");
  mirror.className = "note-find-mirror";
  mirror.setAttribute("aria-hidden", "true");
  const reading = readSurface(mirror, input);
  const sync = () => {
    mirror.scrollTop = input.scrollTop;
    mirror.scrollLeft = input.scrollLeft;
  };
  function size() {
    const style = getComputedStyle(input);
    Object.assign(mirror.style, {
      font: style.font,
      letterSpacing: style.letterSpacing,
      padding: style.padding,
      lineHeight: style.lineHeight,
      tabSize: style.tabSize,
      width: `${input.clientWidth}px`,
      height: `${input.clientHeight}px`,
    });
    sync();
  }
  const resize = new ResizeObserver(size);
  return {
    sourceText: true,
    fields() {
      if (!mirror.isConnected) {
        input.before(mirror);
        input.addEventListener("scroll", sync);
        resize.observe(input);
        size();
      }
      mirror.textContent = input.value;
      sync();
      return reading.fields();
    },
    selection: () => input.value.slice(input.selectionStart, input.selectionEnd),
    paint(state, reveal) {
      reading.paint(state, reveal);
      if (state) sync();
      else {
        input.removeEventListener("scroll", sync);
        resize.disconnect();
        mirror.remove();
      }
    },
    finish(hit) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(hit.from, hit.to);
    },
  };
}
