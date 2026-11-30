import assert from "node:assert/strict";

export async function checkDensityChange(page, adb) {
  const report = adb("shell", "wm", "density");
  const original = report.match(/Override density: (\d+)/)?.[1];
  const density = Number(original || report.match(/Physical density: (\d+)/)[1]);
  const email = page.getByLabel("邮箱");
  const previous = await email.inputValue();
  const marker = "layout-test@example.invalid";
  await email.evaluate((el, value) => { el.value = value; }, marker);
  try {
    adb("shell", "wm", "density", String(density + 16));
    await page.waitForFunction(dpi => Math.abs(devicePixelRatio - dpi / 160) < 0.01, density + 16, {polling: 150});
    assert.equal(await email.inputValue(), marker, "adjusting the display must preserve the open form");
    await page.waitForFunction(async () => {
      await window.__TAURI__.core.invoke("mobile_control", {action: "restore", payload: {}});
      return true;
    }, undefined, {timeout: 8000});
  } finally {
    adb("shell", "wm", "density", original || "reset");
  }
  await page.waitForFunction(dpi => Math.abs(devicePixelRatio - dpi / 160) < 0.01, density, {polling: 150});
  await email.evaluate((el, value) => { el.value = value; }, previous);
}

export async function checkLoginLayout(page) {
  let previous;
  for (const name of ["黑夜", "白昼"]) {
    const button = page.getByRole("button", { name, exact: true });
    await button.click();
    const result = await page.evaluate(() => {
      const doc = document.scrollingElement;
      const problems = [];
      if (doc.scrollHeight > innerHeight + 1 || doc.scrollWidth > innerWidth + 1) {
        problems.push(`document ${doc.scrollWidth} × ${doc.scrollHeight}, viewport ${innerWidth} × ${innerHeight}`);
      }
      const submit = document.querySelector("#login .primary").getBoundingClientRect();
      if (submit.bottom > innerHeight + 1) problems.push("login button below the viewport");
      const boxes = Array.from(document.querySelectorAll("[data-auth-style]"), el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        if (width < 1.4 * height) problems.push(`${el.textContent} appears stretched at ${width} × ${height}`);
        const midY = y + height / 2;
        for (const offset of [-23, 23]) {
          if (document.elementFromPoint(x + width / 2, midY + offset)?.closest("button") !== el) {
            problems.push(`${el.textContent} has less than 48px of vertical touch area`);
          }
        }
        if (width < 48) problems.push(`${el.textContent} has less than 48px of horizontal touch area`);
        return [x, y, width, height];
      });
      return { problems, boxes };
    });
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.deepEqual(result.problems, [], name);
    const [day, night] = result.boxes;
    assert.ok(Math.abs(day[2] - night[2]) <= 1 && Math.abs(day[3] - night[3]) <= 1, "equal segments");
    if (previous) {
      assert.ok(result.boxes.every((box, i) => box.every((v, j) => Math.abs(v - previous[i][j]) <= 1)),
        "switching themes must preserve both button positions and sizes");
    }
    previous = result.boxes;
  }
}
