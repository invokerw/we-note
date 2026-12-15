import { useLayoutEffect, useRef } from "react";
import katex from "katex";

export function Formula({ source, block }: { source: string; block: boolean }) {
  const element = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    katex.render(source, element.current!, { displayMode: block, trust: false, throwOnError: false, maxSize: 50 });
  }, [source, block]);
  return <span ref={element} />;
}
