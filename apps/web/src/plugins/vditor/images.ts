// Lute reads the original Markdown URL from src. Use srcset for the authorized
// Web blob or local client data URL so it can never become the saved link.
export function bindImages(root: HTMLElement, lute: Lute, resolve: (url: string) => Promise<string>) {
  // An img starts fetching as soon as Vditor assigns innerHTML, before an
  // observer can run. Supply a transparent candidate on this editor's parser
  // only. Vditor still sees the real src in the link dialog and in Markdown.
  const pending = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";
  for (const name of ["Md2VditorDOM", "Md2VditorIRDOM", "SpinVditorDOM", "SpinVditorIRDOM", "HTML2VditorDOM", "HTML2VditorIRDOM"] as const) {
    const render = lute[name].bind(lute);
    lute[name] = value => render(value).replace(/<img src="([^"]*\/assets\/[^"]*)"/g, `<img srcset="${pending}" src="$1"`);
  }
  const urls = new Map<string, Promise<string>>();
  let active = true;
  function load(img: HTMLImageElement) {
    const src = img.getAttribute("src");
    if (!src?.includes("/assets/")) return;
    let request = urls.get(src);
    if (!request) {
      request = resolve(src);
      urls.set(src, request);
    }
    request.then(url => {
      if (!active || !root.contains(img) || img.getAttribute("src") !== src) return;
      if (url === src) img.removeAttribute("srcset");
      else img.srcset = url;
    }).catch(() => { if (urls.get(src) === request) urls.delete(src); });
  }
  function scan(node: Node) {
    if (node instanceof HTMLImageElement) load(node);
    else if (node instanceof Element) node.querySelectorAll("img").forEach(load);
  }
  const observer = new MutationObserver(events => {
    for (const event of events) {
      if (event.type === "attributes") {
        (event.target as HTMLImageElement).removeAttribute("srcset");
        scan(event.target);
      } else event.addedNodes.forEach(scan);
    }
  });
  observer.observe(root, { subtree: true, childList: true, attributeFilter: ["src"] });
  scan(root);
  return () => {
    active = false;
    observer.disconnect();
    for (const request of urls.values()) request.then(url => {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    }, () => {});
  };
}
