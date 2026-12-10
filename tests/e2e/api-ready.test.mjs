import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { waitForApi } from "./api-ready.mjs";

async function healthEndpoint(t, handle) {
  const server = createServer((req, res) => {
    if (req.url === "/healthz") return handle(req, res);
    res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    return closed;
  });
  return `http://127.0.0.1:${server.address().port}`;
}

function apiChild(t, script = "process.stdin.resume()") {
  const child = spawn(process.execPath, ["-e", script], { stdio: ["pipe", "ignore", "ignore"] });
  const closed = once(child, "close");
  t.after(async () => {
    child.kill();
    await closed;
  });
  return child;
}

test("waits for an API that stays unhealthy for eight seconds", async (t) => {
  let readyAt, lastStatus;
  const origin = await healthEndpoint(t, (_, res) => {
    readyAt ??= performance.now() + 8_000;
    lastStatus = performance.now() >= readyAt ? 200 : 503;
    res.writeHead(lastStatus).end();
  });
  await waitForApi(apiChild(t), origin);
  assert.equal(lastStatus, 200);
});

test("retries an unresponsive health probe", { timeout: 15_000 }, async (t) => {
  let probes = 0;
  const origin = await healthEndpoint(t, (_, res) => {
    if (++probes > 1) res.writeHead(200).end();
  });
  await waitForApi(apiChild(t), origin);
  assert.ok(probes >= 2);
});

test("bounds the entire wait when the endpoint never responds", { timeout: 5_000 }, async (t) => {
  const origin = await healthEndpoint(t, () => {});
  await assert.rejects(waitForApi(apiChild(t), origin, 300), (error) => {
    assert.ok(error.message.includes(`${origin}/healthz`));
    assert.match(error.message, /300 ms/);
    return true;
  });
});

test("reports the exit code when the API stops before becoming healthy", async (t) => {
  const origin = await healthEndpoint(t, (_, res) => res.writeHead(503).end());
  await assert.rejects(waitForApi(apiChild(t, "process.exit(23)"), origin), /code 23/);
});

test("reports termination while the API is starting", async (t) => {
  const child = apiChild(t);
  const origin = await healthEndpoint(t, (_, res) => {
    child.kill();
    res.writeHead(503).end();
  });
  await assert.rejects(waitForApi(child, origin), (error) => {
    const reason = child.signalCode ? `signal ${child.signalCode}` : `code ${child.exitCode}`;
    assert.ok(error.message.includes(reason));
    return true;
  });
});

test("reports a missing API executable", async () => {
  const executable = fileURLToPath(new URL("./missing-wenote-api", import.meta.url));
  const child = spawn(executable, [], { stdio: "ignore" });
  await assert.rejects(waitForApi(child, "http://127.0.0.1:1"), { code: "ENOENT" });
});
