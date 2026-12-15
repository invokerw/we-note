import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkMermaidTools({ page, writing, openDraft, switchMode }) {
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
  const source = page.getByLabel("笔记源码");
  const templates = page.getByRole("dialog", { name: "选择 Mermaid 模板" });
  const viewer = page.getByRole("dialog", { name: "Mermaid 图表查看器" });
  const canvas = viewer.getByLabel("图表画布");
  const full = canvas.locator("img");
  const preview = page.locator(".split-preview img.diagram");
  async function openTemplates() {
    await button("更多 Markdown 工具").click();
    await page.getByRole("menuitem", { name: "Mermaid 图表" }).click();
    await templates.waitFor({ timeout: 3000 });
  }
  async function insert(name) {
    await openTemplates();
    await button(name, templates).click();
    await templates.waitFor({ state: "hidden" });
  }
  async function rendered(img) {
    return img.evaluate(async el => {
      await el.decode();
      if (!el.naturalWidth || !el.naturalHeight) throw Error("empty diagram");
      return el.currentSrc;
    });
  }
  await source.fill("保留原文");
  await openTemplates();
  await page.keyboard.press("Escape");
  await templates.waitFor({ state: "hidden" });
  assert.equal(await source.innerText(), "保留原文");
  for (const [name, type] of [["流程图", "flowchart"], ["思维导图", "mindmap"], ["时序图", "sequenceDiagram"],
    ["甘特图", "gantt"], ["饼图", "pie"], ["时间线", "timeline"], ["状态图", "stateDiagram-v2"],
    ["实体关系图", "erDiagram"], ["类图", "classDiagram"], ["Git 分支图", "gitGraph"]]) {
    await source.fill("");
    await insert(name);
    assert.ok((await source.innerText()).startsWith("```mermaid\n" + type), name);
    await source.locator(".md-keyword").first().waitFor();
    await rendered(preview);
  }
  await openDraft("占位");
  await writing.click();
  await writing.press("ControlOrMeta+a");
  await insert("流程图");
  await writing.locator(".cm-content .md-keyword").first().waitFor();
  await writing.locator(".cm-content .md-operator").first().waitFor();
  const inline = writing.locator("img.diagram");
  const initial = await rendered(inline);
  await inline.click();
  await viewer.waitFor();
  assert.equal(await rendered(full), initial);
  const originalBox = await full.boundingBox();
  await button("放大", viewer).click();
  assert.ok((await full.boundingBox()).width > originalBox.width);
  const before = await full.boundingBox();
  await canvas.hover();
  await page.mouse.down();
  await page.mouse.move(620, 420, { steps: 5 });
  await page.mouse.up();
  assert.notEqual((await full.boundingBox()).x, before.x);
  await button("适应画布", viewer).click();
  assert.deepEqual(await full.boundingBox(), originalBox);
  await canvas.hover();
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(w => document.querySelector('[aria-label="图表画布"] img').getBoundingClientRect().width > w, originalBox.width);
  async function download(format) {
    const pending = page.waitForEvent("download");
    await button("导出 " + format, viewer).click();
    const file = await pending;
    assert.ok(file.suggestedFilename().endsWith("." + format.toLowerCase()));
    return readFile(await file.path());
  }
  const svgContent = async () => (await download("SVG")).toString();
  const initialSvg = await svgContent();
  assert.match(initialSvg, /<svg[^>]+background-color:/, "导出的 SVG 保留独立底色");
  await viewer.locator(".ant-select").click();
  await page.getByRole("option", { name: "森林", exact: true }).click();
  await page.waitForFunction(url => document.querySelector('[aria-label="图表画布"] img')?.currentSrc?.startsWith("blob:") && document.querySelector('[aria-label="图表画布"] img').currentSrc !== url, initial);
  const forest = await rendered(full);
  assert.equal(await rendered(inline), forest);
  const forestSvg = await svgContent();
  const palette = svg => [...new Set(svg.match(/#[\da-f]{6}\b/gi))].sort();
  assert.notDeepEqual(palette(forestSvg), palette(initialSvg));
  const dimensions = await full.evaluate(img => [img.naturalWidth, img.naturalHeight]);
  assert.match(forestSvg, /<svg[^>]+viewBox=/);
  assert.match(forestSvg, /flowchart/);
  assert.doesNotMatch(forestSvg, /<script\b/i);
  const bytes = await download("PNG");
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], dimensions.map(x => x * 2));
  const colorCount = await page.evaluate(async data => {
    const img = new Image();
    img.src = "data:image/png;base64," + data;
    await img.decode();
    const context = document.createElement("canvas").getContext("2d");
    context.drawImage(img, 0, 0, 100, 100);
    return new Set(new Uint32Array(context.getImageData(0, 0, 100, 100).data.buffer)).size;
  }, bytes.toString("base64"));
  assert.ok(colorCount > 10, "PNG must include the diagram, not just its background");
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "hidden" });
  await switchMode("分屏编辑");
  const saved = await source.innerText();
  assert.match(saved, /^```mermaid\nflowchart/);
  assert.doesNotMatch(saved, /forest|占位/);
  const keyboardTrigger = button("全屏查看 Mermaid 图表");
  await keyboardTrigger.focus();
  await keyboardTrigger.press("Enter");
  await viewer.getByText("森林", { exact: true }).first().waitFor();
  await canvas.press("+");
  await viewer.getByText("125%", { exact: true }).waitFor();
  await canvas.press("0");
  await viewer.getByText("100%", { exact: true }).waitFor();
  await button("关闭查看器", viewer).click();
  assert.ok(await keyboardTrigger.evaluate(el => el === document.activeElement));
  await switchMode("预览");
  const wide = page.viewportSize();
  await page.locator(".reading img.diagram").click();
  await viewer.waitFor();
  await page.setViewportSize({ width: 360, height: 780 });
  for (const label of ["导出 SVG", "导出 PNG", "放大", "缩小", "适应画布", "关闭查看器"]) {
    const rect = await button(label, viewer).boundingBox();
    assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= 361 && rect.height >= 48, label);
  }
  const back = () => page.evaluate(() => window.dispatchEvent(new Event("wenote-choice-back", { cancelable: true })));
  await viewer.locator(".ant-select").click();
  await back();
  await page.getByRole("option", { name: "森林" }).waitFor({ state: "hidden" });
  assert.ok(await viewer.isVisible());
  await back();
  await viewer.waitFor({ state: "hidden" });
  await page.setViewportSize(wide);
  await switchMode("分屏编辑");
  assert.equal(await source.innerText(), saved);
  // An explicit diagram theme takes priority over the local forest preference.
  await source.fill("```mermaid\n---\nconfig:\n  theme: dark\n---\nflowchart LR\n  A --> B\n```\n\n" + saved);
  await rendered(preview.nth(1));
  for (const [index, color] of ["rgb(28, 32, 41)", "rgb(255, 255, 255)"].entries()) {
    await preview.nth(index).click();
    const svg = await svgContent();
    assert.ok(svg.includes("background-color: " + color), svg.slice(0, 240));
    await button("关闭查看器", viewer).click();
  }
  assert.equal(await page.evaluate(() => localStorage.getItem("wenote-mermaid-theme")), "forest");
}
