import { useLayoutEffect, useRef, useState } from "react";
import { SearchOutlined } from "@ant-design/icons";
import { theme } from "antd";
import { quickSearchBlocked, useQuickNavigation } from "./QuickSearchDialog";

const threshold = 60;

function pulse() {
  if (window.__TAURI__?.core) {
    void window.__TAURI__.core.invoke("light_haptic", {}).catch(() => {});
  } else {
    navigator.vibrate?.(10);
  }
}

// Only the list scroller and the phone title bar host this hint. Keep move updates local.
export function QuickSearchPull() {
  const open = useQuickNavigation()?.open;
  const hint = useRef<HTMLSpanElement>(null);
  const [distance, setDistance] = useState(0);
  const { token } = theme.useToken();
  useLayoutEffect(() => {
    // Opening by keyboard, disabling search or changing vault cancels any pending pull.
    setDistance(0);
    const surface = hint.current?.parentElement;
    if (!surface || !open) return;
    let start: Touch | undefined;
    let pulling = false;
    let pulsed = false;
    function reset() {
      document.removeEventListener("touchstart", reset, true);
      start = undefined;
      pulling = false;
      pulsed = false;
      setDistance(0);
    }
    const begin = (e: TouchEvent) => {
      if (
        e.touches.length !== 1 ||
        surface.scrollTop > 0 ||
        quickSearchBlocked(e.target) ||
        (e.target instanceof Element && e.target.closest("button:not(.entry,.note-title),input,textarea"))
      )
        return reset();
      start = e.touches[0];
      // A second finger can land outside the list or header. Leave multi-touch to selection.
      document.addEventListener("touchstart", reset, { capture: true, passive: true });
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const finger = e.touches[0];
      if (e.touches.length !== 1 || finger.identifier !== start.identifier || !e.cancelable) return reset();
      const dy = finger.clientY - start.clientY;
      const dx = Math.abs(finger.clientX - start.clientX);
      if (!pulling) {
        if (Math.max(dx, Math.abs(dy)) < 8) return;
        if (dy <= dx || surface.scrollTop > 0 || quickSearchBlocked(e.target)) return reset();
        pulling = true;
      }
      e.preventDefault();
      setDistance(Math.max(0, Math.min(dy, threshold)));
      if (dy >= threshold && !pulsed) {
        pulsed = true;
        pulse();
      }
    };
    const end = (e: TouchEvent) => {
      if (!start || !pulling) return reset();
      if (e.cancelable) e.preventDefault();
      const last = e.changedTouches[0];
      const ready =
        !e.touches.length &&
        last.identifier === start.identifier &&
        last.clientY - start.clientY >= threshold &&
        !quickSearchBlocked(e.target);
      // A quick flick can reach the threshold between the last move and release.
      if (ready && !pulsed) pulse();
      reset();
      if (ready) open("pull");
    };
    surface.addEventListener("touchstart", begin, { passive: true });
    surface.addEventListener("touchmove", move, { passive: false });
    surface.addEventListener("touchend", end, { passive: false });
    surface.addEventListener("touchcancel", reset);
    return () => {
      document.removeEventListener("touchstart", reset, true);
      surface.removeEventListener("touchstart", begin);
      surface.removeEventListener("touchmove", move);
      surface.removeEventListener("touchend", end);
      surface.removeEventListener("touchcancel", reset);
    };
  }, [open]);
  const ready = distance >= threshold;
  return (
    <span
      ref={hint}
      className="quick-pull"
      data-pulling={distance > 0 || undefined}
      aria-hidden="true"
      style={{
        background: ready ? "var(--tint)" : token.colorBgElevated,
        boxShadow: token.boxShadowSecondary,
        color: ready ? "var(--navy)" : token.colorTextSecondary,
        opacity: Math.min(1, distance / 40),
        transform: `translate(-50%, ${distance * 0.4 - 12}px)`,
      }}
    >
      <SearchOutlined />
      {ready ? "松开搜索" : "下拉搜索"}
    </span>
  );
}
