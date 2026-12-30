import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
const origin = process.env.WENOTE_TEST_ORIGIN;
if (!origin) throw Error("Set WENOTE_TEST_ORIGIN to a disposable instance");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1560, height: 920 } });
  page.setDefaultTimeout(4500);
  const credentials = {
    email: randomUUID() + "@example.invalid",
    password: "library-search-test",
  };
  let token = "";
  async function post(path, body) {
    const r = await fetch(origin + "/api/v1/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    assert.ok(r.ok, await r.clone().text());
    return r.json();
  }
  await post("auth/register", credentials);
  token = (await post("auth/login", credentials)).access_token;
  const { id } = await post("vaults", { name: "验收" });
  for (const [path, body] of [
    ["工作/周会.md", "下周确认预算。#项目 #WeNote #待办\n> #待办"],
    ["日记/周会.md", "预算已批。#项目 #wenote #官网"],
    ["工作/上线.md", "---\ntags: [项目, 官网, 待办]\n---\n周五发布"],
    ["资料/#项目.md", "#项目组 `#项目` #项目/官网"],
    ["长笔记.md", "#首行\n\n" + ("测试正文".repeat(60) + "\n\n").repeat(250)],
  ])
    await post(`vaults/${id}/files`, {
      path,
      content: Buffer.from(body).toString("base64"),
    });
  const fixture =
    "#_one_ #__name__ #Dev_Tag #版本v2 \\#转义\n\n#路径/子项 `#Dev_Tag` [#Dev_Tag](https://example.com) 正文#Dev_Tag **相邻**#Dev_Tag [链接](https://example.com)#Dev_Tag \\#Dev_Tag\n\n示例 <span> #Dev_Tag </span>\n\n开始";
  const sample = await post(`vaults/${id}/files`, {
    path: "写作.md",
    content: Buffer.from(fixture).toString("base64"),
  });
  const content = async () =>
    (
      await fetch(origin + "/api/v1/vaults/" + id + "/files/" + sample.file_id + "/content", {
        headers: { Authorization: "Bearer " + token },
      })
    ).text();
  await page.goto(origin);
  await page.evaluate((t) => sessionStorage.setItem("wenote-session", t), token);
  await page.reload();
  const list = page.getByRole("region", { name: "文件树" }),
    input = list.getByRole("searchbox"),
    button = (scope, name) => scope.getByRole("button", { name, exact: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const rows = list.locator(".entry-row:not(.folder-row)");
  const expect = async (term, count) => {
    await input.fill(term);
    await input.press("Enter");
    await list.getByText("搜索结果 · " + count + " 篇", { exact: true }).waitFor();
    assert.equal(await rows.count(), count);
  };
  await page.route("**/tags?view=list", (route) => route.abort(), { times: 1 });
  await button(page, "标签").click();
  await list.getByText(/连接后重试/).waitFor();
  await button(list, "重试").click();
  const filter = list.getByPlaceholder("筛选标签");
  await list.getByRole("button", { name: "#项目，3 篇" }).waitFor();
  assert.equal(await list.getByRole("tree").count(), 0);
  await filter.fill("#官网");
  assert.ok(await input.isVisible(), "标签列表上方应能搜索当前库的笔记");
  assert.equal(await input.inputValue(), "");
  await input.fill("长笔记");
  await button(list, "长笔记.md").waitFor();
  assert.equal(await rows.count(), 1, "搜索笔记应独立于标签名筛选");
  assert.equal(await input.evaluate(el => el === document.activeElement), true);
  await input.fill("");
  assert.equal(await filter.inputValue(), "#官网");
  await filter.press("ControlOrMeta+Shift+f");
  await list.locator('input[type="search"]:focus').waitFor();
  assert.equal(await filter.inputValue(), "#官网", "聚焦搜索框时保留标签列表");
  await input.press("Escape");
  await list.getByText("#官网", { exact: true }).click();
  await list.getByText("搜索结果 · 2 篇", { exact: true }).waitFor();
  await button(list, "返回标签").click();
  assert.equal(await filter.inputValue(), "#官网");
  await filter.fill("");
  await list.getByText("#项目", { exact: true }).click();
  await list.getByText("搜索结果 · 3 篇", { exact: true }).waitFor();
  assert.equal(await rows.count(), 3);
  await page.route("**/search?tag_mode=exact*", (route) => route.abort(), { times: 1 });
  await input.fill("#待办");
  await input.press("Enter");
  await list.getByText(/连接后重试/).waitFor();
  assert.equal(await list.getByText("没有匹配的笔记").count(), 0);
  await button(list, "重试").click();
  await list.getByText("搜索结果 · 2 篇", { exact: true }).waitFor();
  await expect("#官网 #待办", 1);
  await button(list, "上线.md").waitFor();
  await expect("#待办 #官网", 1);
  await button(list, "上线.md").waitFor();
  await expect("#项目 #待办 预算", 1);
  await button(list, "周会.md").click();
  await button(page, "编辑模式").click();
  await button(page, "预览").click();
  const checkPill = async (locator) => {
    const style = await locator.evaluate((element) => {
      const css = getComputedStyle(element);
      return {
        radius: parseFloat(css.borderTopLeftRadius),
        padding: parseFloat(css.paddingInlineStart),
        background: css.backgroundColor,
      };
    });
    assert.ok(style.radius >= 6 && style.padding >= 4, "标签应有圆角和字形两侧留白");
    assert.notEqual(style.background, "rgba(0, 0, 0, 0)");
    return style;
  };
  const tagColors = (tag) =>
    tag.evaluate((element) => {
      const style = getComputedStyle(element);
      const hash = element.querySelector(".note-tag-prefix");
      return {
        name: hash ? style.color : getComputedStyle(element, "::highlight(wenote-note-tags)").color,
        prefix: hash
          ? getComputedStyle(hash).color
          : getComputedStyle(element, "::highlight(wenote-tag-prefix)").color,
        fill: style.backgroundColor,
      };
    });
  // Resolve CSS colors and any transparency against the surrounding background.
  const textContrast = (target) =>
    target.evaluate(async (el) => {
      await Promise.allSettled(el.getAnimations().map((a) => a.finished));
      const style = getComputedStyle(el);
      const prefix = el.querySelector(".note-tag-prefix");
      const colors = [style.color];
      if (prefix) colors.push(getComputedStyle(prefix).color);
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const luminance = (color) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (v) => {
          const n = v / 255;
          return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
      };
      const surface = el.closest(".metadata-panel, blockquote, .markdown-toolbar, .document-mode");
      luminance(getComputedStyle(surface).backgroundColor);
      const background = luminance(style.backgroundColor);
      return Math.min(
        ...colors.map((color) => {
          const ink = luminance(color);
          return Math.max(ink / background, background / ink);
        }),
      );
    });
  await button(page, "正文样式").click();
  await button(page, "书刊").click();
  const quotedTag = page.locator(".reading blockquote .note-inline-tag");
  await quotedTag.hover();
  const quoteRatio = await textContrast(quotedTag);
  assert.ok(quoteRatio >= 4.5, "书刊引用中悬停标签的文字对比度 " + quoteRatio);
  await button(page, "取消").click();
  const previewTag = page.locator(".reading").getByText("#待办", { exact: true }).first();
  const previewStyle = await checkPill(previewTag);
  await previewTag.hover();
  assert.notEqual((await checkPill(previewTag)).background, previewStyle.background);
  await previewTag.click();
  await list.getByText("搜索结果 · 2 篇", { exact: true }).waitFor();
  await button(list, "返回").click();
  assert.equal(await input.inputValue(), "#项目 #待办 预算");
  await input.fill("#we");
  await list.getByRole("option", { name: /WeNote/ }).waitFor();
  await input.press("ArrowDown");
  await input.press("Enter");
  assert.equal(await input.inputValue(), "#WeNote");
  assert.ok(
    !(await page.evaluate(() =>
      Object.entries(localStorage).some(([k, v]) => k.startsWith("wenote-search:") && v.includes("#")),
    )),
  );
  await button(page, "笔记信息").click();
  await checkPill(page.getByRole("region", { name: "本文标签" }).getByText("#待办"));
  await button(page, "笔记信息").click();
  await button(page, "编辑模式").click();
  await button(page, "分屏编辑").click();
  const cm = page.locator(".cm-content").first();
  await cm.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(" #we");
  await page.getByRole("listbox", { name: "补全标签" }).getByText("#WeNote").waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  assert.match(await cm.innerText(), / #WeNote$/);
  await page.keyboard.press("ControlOrMeta+z");
  assert.match(await cm.innerText(), / #we$/);
  await page.keyboard.press("ControlOrMeta+z");
  const click = (name) => button(page, name).click();
  const mode = async (name) => {
    if (await button(page, "返回笔记列表").isVisible()) await click("更多操作");
    await click("编辑模式");
    await click(name);
  };
  const popup = page.getByRole("listbox", { name: "补全标签" });
  await input.fill("");
  await click("全部笔记");
  await button(list, "写作.md").click();
  const save = async () => {
    const done = page.waitForResponse(
      (r) => r.url().endsWith(sample.file_id + "/content") && r.request().method() === "PUT",
    );
    await click("保存");
    assert.ok((await done).ok());
    await page.getByText("已保存新版本").waitFor();
  };
  await mode("可视化编辑");
  const rich = page.locator(".ProseMirror");
  const highlights = async (expected) => {
    await page.waitForFunction(
      (expected) =>
        JSON.stringify(Array.from(CSS.highlights?.get("wenote-note-tags") ?? [], (r) => r.toString())) ===
        JSON.stringify(expected),
      expected,
    );
  };
  const checkEditorTags = async (editor, expected) => {
    const tags = editor.locator(".note-inline-tag");
    assert.deepEqual(await tags.allTextContents(), expected);
    await checkPill(tags.first());
    const boxes = await tags.evaluateAll((tags) => tags.map((t) => t.getBoundingClientRect()));
    for (let i = 1; i < boxes.length; i++) {
      if (Math.abs(boxes[i].top - boxes[i - 1].top) < 2)
        assert.ok(boxes[i].left - boxes[i - 1].right >= 3, "连续标签不能粘在一起");
    }
    const hashes = await editor.evaluate((root) => {
      const label = getComputedStyle(root, "::highlight(wenote-note-tags)");
      const prefix = getComputedStyle(root, "::highlight(wenote-tag-prefix)");
      return {
        text: Array.from(CSS.highlights.get("wenote-tag-prefix") ?? [], (r) => r.toString()),
        distinct: prefix.color !== label.color,
        background: label.backgroundColor,
      };
    });
    assert.deepEqual(
      hashes.text,
      expected.map(() => "#"),
    );
    assert.ok(hashes.distinct);
    assert.equal(hashes.background, "rgba(0, 0, 0, 0)");
    await tags.filter({ hasText: "#Dev_Tag" }).click();
    await page.keyboard.press("Home");
    assert.equal(
      await editor
        .locator("p")
        .first()
        .evaluate((p) => {
          const before = document.createRange();
          before.selectNodeContents(p);
          before.setEnd(getSelection().focusNode, getSelection().focusOffset);
          return before.toString();
        }),
      "",
      "在标签中按 Home 应移到行首",
    );
    await page.keyboard.press("Shift+End");
    assert.match(
      await page.evaluate(() => getSelection().toString()),
      /#Dev_Tag #版本v2/,
      "选区要能跨过相邻标签",
    );
    await page.keyboard.press("ArrowRight");
  };
  const setScheme = async (colorScheme) => {
    await page.emulateMedia({ colorScheme });
    await page.waitForFunction((s) => document.documentElement.dataset.colorScheme === s, colorScheme);
  };
  const checkTagThemes = async (editor, editMode) => {
    const tag = (root) => root.locator(".note-inline-tag").filter({ hasText: "#Dev_Tag" }).first();
    const body = tag(editor);
    const metadata = tag(page.locator(".note-tags"));
    await click("笔记信息");
    const original = await tagColors(body);
    await click("正文样式");
    await click("书刊");
    assert.notDeepEqual(await tagColors(body), original);
    assert.deepEqual(await tagColors(metadata), await tagColors(body), "试用书刊时本文标签应与编辑器同色");
    await click("取消");
    assert.deepEqual(await tagColors(metadata), original, "取消试用应恢复标签配色");

    const palettes = new Set();
    for (const theme of ["书刊", "开发者", "简洁"]) {
      await click("正文样式");
      await click(theme);
      const sample = page.locator('.markdown-theme-card[aria-pressed="true"] .note-inline-tag');
      assert.equal(await sample.count(), 1, "主题样例应显示一个标签");
      assert.deepEqual(await tagColors(sample), await tagColors(body), theme + " 样例与试用正文");
      await click("应用");
      const colors = new Map();
      for (const colorScheme of ["dark", "light"]) {
        await setScheme(colorScheme);
        const palette = await tagColors(body);
        assert.notEqual(palette.prefix, palette.name);
        assert.deepEqual(await tagColors(metadata), palette, theme + " " + colorScheme + " 本文标签");
        const ratio = await textContrast(metadata);
        assert.ok(ratio >= 4.5, theme + " " + colorScheme + " 标签文字对比度 " + ratio);
        colors.set(colorScheme, palette);
        palettes.add(palette.fill);
      }
      for (const view of ["预览", "分屏编辑"]) {
        await mode(view);
        const preview = tag(page.locator(".reading"));
        for (const [colorScheme, palette] of colors) {
          await setScheme(colorScheme);
          assert.deepEqual(await tagColors(preview), palette, theme + " " + colorScheme + " " + view);
        }
      }
      await mode(editMode);
      await body.waitFor();
    }
    assert.equal(palettes.size, 6, "三套正文样式的明暗标签底色应各自跟随主题");
    await click("笔记信息");
  };
  const initial = ["#_one_", "#__name__", "#Dev_Tag", "#版本v2"];
  await highlights(initial);
  await checkEditorTags(rich, initial);
  await checkTagThemes(rich, "可视化编辑");
  await highlights(initial);
  const desktopSize = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 700 });
  await page.getByRole("button", { name: "返回笔记列表" }).waitFor();
  await highlights(initial);
  assert.ok(
    await rich
      .locator(".note-inline-tag")
      .evaluateAll(
        (tags) =>
          tags.length > 0 &&
          tags.every((t) => t.getClientRects().length === 1 && t.getBoundingClientRect().right <= innerWidth),
      ),
    "窄屏短标签应整体换行，井号不能落单",
  );
  await mode("预览");
  const phoneTag = page.locator(".reading .note-inline-tag").first();
  const originalPhone = await tagColors(phoneTag);
  await click("正文样式");
  await click("书刊");
  assert.notDeepEqual(await tagColors(phoneTag), originalPhone);
  for (const scheme of ["dark", "light"]) {
    await setScheme(scheme);
    const ratio = await textContrast(button(page, "应用"));
    assert.ok(ratio >= 4.5, scheme + " 手机试用时应用按钮对比度 " + ratio);
  }
  await click("取消");
  assert.deepEqual(await tagColors(phoneTag), originalPhone);
  await phoneTag.hover();
  assert.ok(
    await phoneTag.evaluate(
      (el) =>
        el.offsetHeight >= 48 &&
        el.offsetWidth >= 48 &&
        getComputedStyle(el).backgroundClip === "padding-box",
    ),
    "手机预览的标签着色不应铺满触控区",
  );
  await mode("可视化编辑");
  await highlights(initial);
  await page.setViewportSize(desktopSize);
  await button(page, "笔记信息").waitFor();
  await page.keyboard.press("Control+f");
  const find = page.getByRole("search", { name: "笔记内查找" }).getByRole("textbox");
  await find.fill("#版本v2");
  const match = rich.locator(".note-find-current");
  assert.ok(
    await match.evaluate((el) => {
      const style = getComputedStyle(el);
      const reference = document.createElement("span");
      reference.style.backgroundColor = style.getPropertyValue("--find-current");
      return style.backgroundColor === reference.style.backgroundColor;
    }),
    "查找命中应优先显示查找底色",
  );
  await click("关闭查找");
  await highlights(initial);
  const tagPoint = await page.evaluate(() => {
    const rect = [...CSS.highlights.get("wenote-note-tags")].at(-1).getBoundingClientRect();
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
  });
  await page.keyboard.down("ControlOrMeta");
  await page.mouse.click(...tagPoint);
  await page.keyboard.up("ControlOrMeta");
  await list.getByText("搜索结果 · 1 篇", { exact: true }).waitFor();
  assert.equal(await input.inputValue(), "#版本v2");
  await button(list, "返回").click();
  await rich.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" #we");
  await popup.waitFor();
  assert.equal(await popup.getByRole("option", { selected: true }).count(), 0);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ControlOrMeta+z");
  assert.match(await rich.innerText(), / #we/);
  await highlights([...initial, "#we"]);
  await page.keyboard.insertText("/");
  await highlights(initial);
  assert.equal(await popup.count(), 0);
  await page.keyboard.press("Backspace");
  await highlights([...initial, "#we"]);
  await page.keyboard.type("n", { delay: 60 });
  await popup.getByText("#WeNote").click();
  await page.keyboard.insertText(" #灵感");
  const edited = [...initial, "#WeNote", "#灵感"];
  await highlights(edited);
  await click("笔记信息");
  const info = page.getByRole("region", { name: "本文标签" });
  await info.getByText("保存后更新标签列表").waitFor();
  assert.equal(await info.getByText("#转义").count(), 0, await info.innerText());
  await info.getByText("#灵感").click();
  await list.getByText("没有匹配的笔记").waitFor();
  await button(list, "返回").click();
  await click("笔记信息");
  await save();
  assert.equal(await content(), fixture.replace("转义", "转义 #WeNote #灵感"));
  await expect("#灵感", 1);
  await click("打开个人设置");
  await click("编辑与插件");
  await page.getByRole("radio", { name: "Vditor Markdown", exact: true }).check();
  await click("关闭个人设置");
  await mode("所见即所得");
  const ir = page.locator(".vditor-ir [contenteditable=true]");
  await highlights(edited);
  await checkEditorTags(ir, edited);
  await checkTagThemes(ir, "所见即所得");
  await highlights(edited);
  await ir.locator("p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" #we");
  await popup.waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await popup.count(), 0);
  await page.keyboard.type("n", { delay: 60 });
  await popup.getByText("#WeNote").click();
  await highlights([...edited, "#WeNote"]);
  await mode("分屏编辑");
  await highlights([]);
  assert.ok(await page.evaluate(() => !CSS.highlights.has("wenote-tag-prefix")));
  const sv = page.locator("textarea.vditor-sv");
  assert.equal(await sv.inputValue(), fixture.replace("转义", "转义 #WeNote #灵感") + " #WeNote");
  await sv.focus();
  await sv.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length));
  await page.keyboard.insertText(" #待");
  await popup.getByText("#待办").click();
  await save();
  assert.match(await content(), /开始 #WeNote #待办/);
  await mode("所见即所得");
  await highlights([...edited, "#WeNote", "#待办"]);
  await mode("预览");
  await page.locator(".vditor-reading").getByRole("button", { name: "#待办" }).click();
  await list.getByText("搜索结果 · 3 篇", { exact: true }).waitFor();
  await button(page.locator(".file-tree"), "工作").click();
  await input.fill("#项目");
  await page.getByRole("radio", { name: "当前目录：工作" }).check();
  await list.getByText("搜索结果 · 2 篇", { exact: true }).waitFor();
  assert.equal(await rows.filter({ hasText: "日记" }).count(), 0);
  await page.getByRole("radio", { name: "全部笔记" }).check();
  await list.getByText("搜索结果 · 3 篇", { exact: true }).waitFor();
  await list.locator('[data-library-path="日记/周会.md"] .entry').click();
  await button(page.locator(".document-head"), "加星").click();
  await button(page.locator(".sidebar"), "加星").click();
  await expect("#项目", 1);
  assert.match(await rows.getAttribute("data-library-path"), /^日记\//);
  await button(page.locator(".sidebar"), "全部笔记").click();
  await input.fill("#");
  await list.getByRole("option", { name: /待办/ }).waitFor();
  await input.fill("#项目");
  await list.getByRole("option", { name: /项目组/ }).waitFor();
  await input.press("Escape");
  assert.equal(await list.getByRole("option").count(), 0);
  await input.fill("#项目/官网");
  await input.press("Enter");
  await button(list, "#项目.md").waitFor();
  assert.equal(await rows.count(), 1);
  await input.fill("\\#项目");
  await input.press("Enter");
  await button(list, "#项目.md").waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".entry-row:not(.folder-row)").length === 3);
  await input.fill("");
  const parser = page.waitForEvent("worker", (worker) => worker.url().includes("tagIndex.worker"));
  await button(list, "长笔记.md").click();
  await mode("所见即所得");
  await parser;
  await highlights(["#首行"]);
  await ir.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" #新增");
  await page.keyboard.insertText("/忽略 #最终");
  await highlights(["#首行", "#最终"]);
  // Simulate an older WebView with an unwrapped text range in Vditor.
  await mode("预览");
  await page.locator(".vditor-reading").waitFor();
  await page.evaluate(() => delete window.Highlight);
  await mode("所见即所得");
  await ir
    .locator(".note-inline-tag")
    .first()
    .evaluate((tag) => tag.replaceWith(...tag.childNodes));
  const rect = page.locator(".tag-rects i").first();
  const fill = () => rect.evaluate((el) => getComputedStyle(el).backgroundColor);
  const original = await fill();
  await click("正文样式");
  await click("书刊");
  await page.waitForFunction((before) => {
    const mark = document.querySelector(".tag-rects i");
    return mark && getComputedStyle(mark).backgroundColor !== before;
  }, original);
  await click("取消");
  assert.deepEqual(errors, []);
  console.log(
    "单层标签列表、组合搜索、重试、草稿、返回、保存、范围、两款编辑器高亮、三套明暗主题、补全与预览通过",
  );
} finally {
  await browser.close();
}
