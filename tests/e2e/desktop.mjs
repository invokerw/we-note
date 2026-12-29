// Invoke with an already built server binary in WENOTE_API. The server exits with this test.
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";
import { waitForApi } from "./api-ready.mjs";

const temp = await mkdtemp(join(tmpdir(), "wenote-e2e-"));
const portProbe = createServer().listen(0, "127.0.0.1");
await once(portProbe, "listening");
const port = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const setupToken = randomUUID();
const server = spawn(
  resolve(process.env.WENOTE_API),
  [
    "-addr",
    `127.0.0.1:${port}`,
    "-public-url", origin,
    "-web-dir",
    resolve("apps/web/dist"),
    ...(process.env.WENOTE_TEST_BUCKET
      ? [
          "-s3-bucket",
          process.env.WENOTE_TEST_BUCKET,
          "-s3-endpoint",
          process.env.WENOTE_TEST_S3 || "",
          "-s3-region",
          process.env.AWS_REGION || "us-east-1",
        ]
      : []),
  ],
  { cwd: temp, stdio: "inherit", env: { ...process.env, WENOTE_SETUP_TOKEN: setupToken } },
);
const closed = new Promise((resolve) => server.once("close", resolve));
try {
  await waitForApi(server, origin);
  const credentials = { email: "acceptance@local.invalid", password: randomUUID() };
  async function configure(path, method, body, token = "") {
    const res = await fetch(origin + "/api/v1/" + path, { method, headers: {
      "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}),
    }, body: JSON.stringify(body) });
    if (!res.ok) throw Error(`${path}: ${res.status} ${await res.text()}`);
    return res;
  }
  await configure("admin/bootstrap", "POST", { ...credentials, setup_token: setupToken });
  const { access_token } = await (await configure("auth/login", "POST", credentials)).json();
  await configure("admin/settings", "PUT", { registration_mode: "open", require_email_verification: false }, access_token);
  const commands = [
    [
      "cargo",
      [
        "test",
        "--locked",
        "-p",
        "wenote-sync",
        "--test",
        "two_devices",
        "--test",
        "android_account",
        "--",
        "--ignored",
        "--nocapture",
      ],
    ],
  ];
  commands.push(["cargo", ["test", "--locked", "-p", "wenote-sync", "--test", "account_storage", "--", "--include-ignored"]]);
  if (process.argv.includes("--browser"))
    commands.push(
      [process.execPath, ["apps/web/tests/gm.mjs"]],
      [process.execPath, ["apps/web/tests/library-ui.mjs"]],
      [process.execPath, ["apps/web/tests/note-heading.mjs"]],
      [process.execPath, ["apps/web/tests/vault-switch.mjs"]],
      [process.execPath, ["apps/web/tests/journal-calendar.mjs"]],
      [process.execPath, ["apps/web/tests/journal-templates.mjs"]],
      [process.execPath, ["apps/web/tests/journal-settings-sync.mjs"]],
      [process.execPath, ["apps/web/tests/server-picker.mjs"]],
      [process.execPath, ["apps/web/tests/desktop-storage.mjs"]],
      [process.execPath, ["apps/web/tests/macos-local-test.mjs"]],
      [process.execPath, ["--test", "apps/web/tests/app-icons.test.mjs"]],
      [process.execPath, ["apps/web/tests/android-entry.mjs"]],
      [process.execPath, ["apps/web/tests/ios-entry.mjs"]],
      [process.execPath, ["apps/web/tests/phase1.mjs"]],
      [process.execPath, ["apps/web/tests/recovery.mjs"]],
      [process.execPath, ["apps/web/tests/desktop-close.mjs"]],
      [process.execPath, ["apps/web/tests/local-trash.mjs"]],
      [process.execPath, ["apps/web/tests/trash.mjs"]],
      [process.execPath, ["apps/web/tests/client-mcp.mjs"]],
      [process.execPath, ["apps/web/tests/account-mcp.mjs"]],
      [process.execPath, ["apps/web/tests/assistant-browser.mjs"]],
      [process.execPath, ["apps/web/tests/assistant-credentials.mjs"]],
      [process.execPath, ["apps/web/tests/sync-conflicts.mjs"]],
      [process.execPath, ["apps/web/tests/phase2.mjs"]],
      [process.execPath, ["apps/web/tests/entry-menu.mjs"]],
      [process.execPath, ["apps/web/tests/batch-library.mjs"]],
      [process.execPath, ["apps/web/tests/workspace-tree.mjs"]],
      [process.execPath, ["apps/web/tests/phase4.mjs"]],
      [process.execPath, ["apps/web/tests/vditor.mjs"]],
      [process.execPath, ["apps/web/tests/note-find.mjs"]],
      [process.execPath, ["apps/web/tests/note-tags.mjs"]],
      [process.execPath, ["--test", "apps/web/tests/quick-search.test.mjs"]],
      [process.execPath, ["apps/web/tests/quick-search.mjs"]],
      [process.execPath, ["apps/web/tests/phase5.mjs"]],
    );
  if (process.argv.includes("--images")) {
    commands.push([process.execPath, ["apps/web/tests/note-images.mjs"]]);
    if (!process.argv.includes("--browser")) commands.push([process.execPath, ["apps/web/tests/phase1.mjs"]], [process.execPath, ["apps/web/tests/phase5.mjs"]]);
  }
  if (process.argv.includes("--android"))
    commands.push([process.execPath, ["apps/web/tests/android.mjs"]]);
  for (const [command, args] of commands) {
    const runner = spawn(command, args, {
      stdio: "inherit",
      env: { ...process.env, WENOTE_TEST_ORIGIN: origin },
    });
    const [code] = await once(runner, "exit");
    if (code !== 0) throw Error(`${command} acceptance exited with ${code}`);
  }
} finally {
  server.kill();
  await closed;
  await rm(temp, { recursive: true, force: true });
}
