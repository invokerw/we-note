import luteURL from "vditor/dist/js/lute/lute.min.js?url";

// Load the parser as a same-origin classic script. Vditor recognizes this ID
// and skips its own async loader. Never mount an editor after its note closed.
let lute: Promise<void> | undefined;
export function loadLute() {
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

// Cover initial content, incremental edits and pasted HTML on this instance only.
export function transformIR(lute: Lute, transform: (html: string) => string) {
  for (const name of ["Md2VditorIRDOM", "SpinVditorIRDOM", "HTML2VditorIRDOM"] as const) {
    const render = lute[name].bind(lute);
    lute[name] = value => transform(render(value));
  }
}
