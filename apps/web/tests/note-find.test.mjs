import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

test("literal offsets, document limits, cancellation and edits", async () => {
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
    appType: "custom",
  });
  try {
    const { Matches } = await server.ssrLoadModule("/src/find/matches.ts");
    const scan = (text, term) =>
      Matches.scan([{ key: "body", text }], term, new AbortController().signal);
    const prefix = "x".repeat(32767);
    const boundary = await scan(prefix + "AaAaA 🙂 A.A axa", "aa");
    assert.deepEqual(
      [...boundary.within("body")].map((h) => h.from),
      [32767, 32769],
    );
    assert.equal(boundary.indexAt("body", 32769), 1);
    assert.equal(boundary.indexAt("body", 32768), undefined);
    assert.equal(boundary.indexAt("other", 32767), undefined);
    assert.equal((await scan(prefix + "🙂🙂", "🙂")).at(1).from, 32769);
    assert.equal((await scan("a.a axa A.A", "a.a")).total, 2);
    assert.equal(
      (await scan("x".repeat(16 * 1024 * 1024 - 2) + "末尾", "末尾")).at(0).from,
      16 * 1024 * 1024 - 2,
    );
    const controller = new AbortController();
    const cancelled = Matches.scan(
      [{ key: "body", text: "x".repeat(16 * 1024 * 1024) }],
      "x",
      controller.signal,
    );
    setTimeout(() => controller.abort(), 0);
    assert.equal(await cancelled, undefined);
    const many = await Matches.scan(
      Array.from({ length: 10_000 }, (_, i) => ({ key: String(i), text: i === 9999 ? "末尾" : "节点" })),
      "末尾",
      new AbortController().signal,
    );
    assert.equal(many.at(0).key, "9999");
    const old = await scan("one: xx / xx / xx", "xx");
    const insert = await scan("xx one: xx / xx / xx", "xx");
    assert.equal(insert.afterEdit(old, old.at(1)), 2);
    const remove = await scan("one: xx / -- / xx", "xx");
    assert.equal(remove.afterEdit(old, old.at(1)), 1);
  } finally {
    await server.close();
  }
});
