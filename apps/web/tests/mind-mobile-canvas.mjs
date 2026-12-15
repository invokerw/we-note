// Compare unscaled phone screenshots from the same dark-mode session, with the settings drawer closed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const files = process.argv.slice(2);
if (files.length !== 5) throw Error("Expected PNGs in order: default, custom, reset, undo, reopened after reset");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage();
  const samples = [];
  for (const file of files) {
    const png = await readFile(file, "base64");
    const colors = await page.evaluate(async data => {
      const image = new Image();
      image.src = "data:image/png;base64," + data;
      await image.decode();
      const ctx = document.createElement("canvas").getContext("2d");
      // Sample blank areas above and below the single row of topics, away from the toolbar.
      const colors = new Set();
      for (const x of [0.2, 0.5, 0.8]) for (const y of [0.24, 0.36, 0.71]) {
        ctx.drawImage(image, Math.floor(x * image.width), Math.floor(y * image.height), 1, 1, 0, 0, 1, 1);
        colors.add([...ctx.getImageData(0, 0, 1, 1).data].join(","));
      }
      return [...colors];
    }, png);
    assert.equal(colors.length, 1, `画布取样点颜色不一致 ${file}`);
    samples.push(colors[0]);
  }
  const [paper, custom, reset, undo, reopened] = samples;
  assert.notEqual(custom, paper, "手选底色应与默认底色有区别");
  assert.equal(reset, paper, "重置后画布应立即恢复应用底色");
  assert.equal(undo, custom, "撤销应恢复手选色");
  assert.equal(reopened, paper, "再次重置并保存后重开应保持应用底色");
  console.log("手机导图底色检查通过", { paper, custom });
} finally {
  await browser.close();
}
