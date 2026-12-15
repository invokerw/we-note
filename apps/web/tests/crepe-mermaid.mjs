import assert from "node:assert/strict";

async function diagramURL(view) {
  const image = view.getByRole("img", { name: "Mermaid 图表" });
  return image.evaluate(async (img) => {
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw Error("Mermaid diagram is empty");
    return img.currentSrc;
  });
}

export async function checkMermaidEditing({ page, writing, openDraft, checkSource, switchMode }) {
  await page.emulateMedia({ colorScheme: "light" });
  const flow = "graph TD\n  A[草稿] --> B[发布]";
  const fence = (language, code) => ["```" + language, code, "```"].join("\n");
  const blocks = writing.locator(".milkdown-code-block");
  await openDraft(fence("", flow));
  await blocks.locator(".language-button").click();
  await blocks.locator(".search-input").fill("mermaid");
  await blocks.getByRole("listitem").filter({ hasText: /^Mermaid$/ }).click();
  const selectedDiagram = await diagramURL(blocks);
  await blocks.getByRole("button", { name: "隐藏源码" }).click();
  await blocks.locator(".cm-content").waitFor({ state: "hidden" });
  assert.equal(await diagramURL(blocks), selectedDiagram);
  await blocks.getByRole("button", { name: "编辑源码" }).click();
  await blocks.locator(".cm-content").waitFor();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction((previous) => {
    const img = document.querySelector('.milkdown-code-block img[alt="Mermaid 图表"]');
    return img?.naturalWidth > 0 && img.currentSrc !== previous;
  }, selectedDiagram);
  await page.emulateMedia({ colorScheme: null });
  await checkSource(fence("mermaid", flow));

  const legacyFlow = 'flowchart LR\n  A["第一行<br/>第二行"] --> B[旧笔记]';
  const formula = "$$\nx^2+y^2=z^2\n$$";
  const adjacent = fence("mermaid", flow) + "\n\n" + formula;
  await openDraft(fence("MeRmAiD", legacyFlow) + "\n\n" + adjacent);
  const first = blocks.nth(0);
  const oldDiagram = await diagramURL(first);
  const neighbor = await diagramURL(blocks.nth(1));
  await blocks.nth(2).locator(".preview .katex").waitFor();
  for (const block of [first, blocks.nth(2)]) {
    assert.equal(await block.evaluate(el => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)", "图表和公式预览不应沿用代码底色");
    assert.notEqual(await block.locator(".cm-editor").evaluate(el => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)");
  }
  const editor = first.locator(".cm-content");
  async function replaceCode(code) {
    await editor.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
  }
  await replaceCode("unfinished diagram");
  await first.getByRole("status").filter({ hasText: /无法绘制/ }).waitFor();
  assert.equal(await diagramURL(blocks.nth(1)), neighbor);
  const sequence = "sequenceDiagram\n  Alice->>Bob: 校对完成";
  await replaceCode(sequence);
  assert.notEqual(await diagramURL(first), oldDiagram);
  await checkSource(fence("MeRmAiD", sequence) + "\n\n" + adjacent);
  await diagramURL(page.locator(".split-preview .markdown-code-block").first());
  await switchMode("预览");
  await diagramURL(page.locator(".reading .markdown-code-block").first());
  await switchMode("分屏编辑");

  await openDraft(fence("mermaid", flow));
  await diagramURL(blocks);
  await replaceCode(sequence);
  await blocks.locator(".language-button").click();
  await blocks.locator(".search-input").fill("JavaScript");
  await blocks.getByRole("listitem").filter({ hasText: /^JavaScript$/ }).click();
  await blocks.locator(".preview-panel").waitFor({ state: "detached" });
  await checkSource(fence("JavaScript", sequence));

  await openDraft("```\n普通文本\n```");
  const common = blocks.first();
  for (const [query, label] of [
    ["GraphQL", "GraphQL"],
    ["Makefile", "Makefile"],
    ["SVG", "SVG"],
    ["Patch", "Patch"],
    ["Text", "Text"],
  ]) {
    await common.locator(".language-button").click();
    await common.locator(".search-input").fill(query);
    await common.getByRole("listitem").filter({ hasText: new RegExp(`^${label}$`) }).click();
    assert.equal((await common.locator(".language-button").innerText()).trim(), label);
  }
  await checkSource(fence("Text", "普通文本"));
}
