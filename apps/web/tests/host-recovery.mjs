import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const root = resolve(import.meta.dirname, "../../.."),
  temp = await mkdtemp(join(tmpdir(), "wenote-host-recovery-"));
const children = [],
  servers = [];
let browser;
async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}
async function stop(child) {
  if (child.exitCode === null && child.signalCode === null) {
    const done = once(child, "exit");
    child.kill();
    await done;
  }
}
async function start(name) {
  const probe = createServer(),
    port = await listen(probe);
  await new Promise((r) => probe.close(r));
  const origin = `http://127.0.0.1:${port}`,
    dir = join(temp, name);
  await mkdir(dir, { recursive: true });
  const setup = randomUUID();
  const child = spawn(
    join(root, "dist/local/wenote-api"),
    [
      "-addr",
      `127.0.0.1:${port}`,
      "-public-url",
      origin,
      "-web-dir",
      join(root, "apps/web/dist"),
    ],
    {
      cwd: dir,
      stdio: "ignore",
      env: { ...process.env, WENOTE_SETUP_TOKEN: setup },
    },
  );
  children.push(child);
  for (let i = 0; i < 120; i++) {
    if (
      await fetch(origin + "/healthz")
        .then((r) => r.ok)
        .catch(() => false)
    )
      return { dir, child, origin, setup };
    await delay(50);
  }
  throw Error("test API startup timed out");
}
async function api(host, path, token, method = "GET", body) {
  const headers = { "Idempotency-Key": randomUUID() };
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined && !Buffer.isBuffer(body))
    headers["Content-Type"] = "application/json";
  const r = await fetch(host.origin + path, {
    method,
    headers,
    body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  assert.ok(r.ok, `${path} ${r.status} ${r.ok ? "" : await r.text()}`);
  return r;
}
const json = async (...args) => (await api(...args)).json();
const login = async (host, email, password) =>
  (await json(host, "/api/v1/auth/login", "", "POST", { email, password }))
    .access_token;
async function dav() {
  const files = new Map();
  const server = createServer(async (req, res) => {
    if (req.method === "PUT") {
      const parts = [];
      for await (const p of req) parts.push(p);
      files.set(req.url, Buffer.concat(parts));
      res.writeHead(201).end();
    } else if (req.method === "GET" && files.has(req.url)) {
      res.end(files.get(req.url));
    } else if (req.method === "MKCOL") {
      res.writeHead(201).end();
    } else res.writeHead(404).end();
  });
  servers.push(server);
  const port = await listen(server);
  return {
    files,
    server,
    config: { kind: "webdav", endpoint: `http://127.0.0.1:${port}/files/` },
  };
}
const sha = (b) => "sha256:" + createHash("sha256").update(b).digest("hex");
try {
  const a = await start("A"),
    offsite = await dav(),
    credentials = { email: "admin@recovery.test", password: randomUUID() },
    passphrase = randomUUID();
  await json(a, "/api/v1/admin/bootstrap", "", "POST", {
    ...credentials,
    setup_token: a.setup,
  });
  const token = await login(a, credentials.email, credentials.password);
  for (const scope of ["online", "backup"])
    await api(
      a,
      "/api/v1/admin/storage/" + scope,
      token,
      "PUT",
      offsite.config,
    );
  await api(a, "/api/v1/admin/backup-passphrase", token, "PUT", { passphrase });
  const vault = await json(a, "/api/v1/vaults", token, "POST", {
      name: "跨主机恢复演练",
    }),
    base = "/api/v1/vaults/" + vault.id;
  const note = await json(a, base + "/files", token, "POST", {
    path: "演练.md",
    content: Buffer.from("第一版").toString("base64"),
  });
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOYYCAAAAIkANGLpXARAAAAAElFTkSuQmCC",
    "base64",
  );
  const asset = await json(a, base + "/assets/uploads", token, "POST", {
    file_id: note.file_id,
    name: "sample.png",
    media_type: "image/png",
    content_size: image.length,
    content_hash: sha(image),
  });
  await api(
    a,
    base + "/assets/" + asset.asset_id + "/complete",
    token,
    "POST",
    image,
  );
  const body = `第二版\n![示例](${asset.canonical_url})`,
    file = base + "/files/" + note.file_id;
  const v2 = await json(a, file + "/content", token, "PUT", {
    base_version_id: note.version_id,
    content: Buffer.from(body).toString("base64"),
  });
  const job = await json(a, "/api/v1/admin/backups", token, "POST");
  browser = await chromium.launch({
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    executablePath: process.env.CHROME_PATH,
  });
  const page = await browser.newPage();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(a.origin + "/gm");
  await page.getByLabel("邮箱", { exact: true }).fill(credentials.email);
  await page.getByLabel("密码", { exact: true }).fill(credentials.password);
  await button("登录").click();
  await button("备份").click();
  await page.getByText(/最近一次异机备份成功于/).waitFor();
  const downloading = page.waitForEvent("download");
  await button("下载备份包").click();
  const download = await downloading,
    pack = join(temp, "example.tar.gz");
  await download.saveAs(pack);
  const remote = offsite.files.get("/files/" + job.id + ".tar.gz");
  assert.ok(remote);
  assert.match(remote.subarray(0, 22).toString(), /^age-encryption.org/);
  assert.equal(sha(await readFile(pack)), sha(remote));
  await stop(a.child);
  await rename(a.dir, a.dir + "-offline");
  await new Promise((r) => offsite.server.close(r));
  const b = await start("B");
  await page.goto(b.origin + "/gm");
  await button("从备份恢复").click();
  await page.getByLabel("新服务器初始化令牌").fill(b.setup);
  await page.getByLabel("备份包", { exact: true }).setInputFiles(pack);
  await page.getByLabel("恢复口令", { exact: true }).fill("incorrect-password");
  await button("上传并校验").click();
  await page.getByText(/恢复口令不匹配/).waitFor();
  await page.getByLabel("恢复口令", { exact: true }).fill(passphrase);
  await button("上传并校验").click();
  await page.getByRole("heading", { name: "确认备份内容" }).waitFor();
  await button("确认恢复站点").click();
  await page.getByText(/站点已恢复/).waitFor();
  await page.getByLabel("邮箱", { exact: true }).fill(credentials.email);
  await page.getByLabel("密码", { exact: true }).fill(credentials.password);
  await button("登录").click();
  await page
    .getByRole("heading", { name: "服务端总览", exact: true })
    .waitFor();
  const restored = await login(b, credentials.email, credentials.password);
  assert.equal(await (await api(b, file + "/content", restored)).text(), body);
  assert.equal(
    await (
      await api(b, file + "/versions/" + note.version_id + "/content", restored)
    ).text(),
    "第一版",
  );
  const bytes = await (
    await api(b, new URL(asset.canonical_url).pathname, restored)
  ).arrayBuffer();
  assert.equal(sha(Buffer.from(bytes)), sha(image));
  assert.equal(
    await page.evaluate(
      async (bytes) => {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: "image/png" }),
        );
        return bitmap.width;
      },
      Array.from(new Uint8Array(bytes)),
    ),
    1,
  );
  await api(b, file + "/content", restored, "PUT", {
    base_version_id: v2.version_id,
    content: Buffer.from("新服务器可写").toString("base64"),
  });
  await stop(b.child);
  const restarted = await start("B");
  const again = await login(restarted, credentials.email, credentials.password);
  assert.equal(
    await (await api(restarted, file + "/content", again)).text(),
    "新服务器可写",
  );
  const second = await dav();
  await api(
    restarted,
    "/api/v1/admin/storage/backup",
    again,
    "PUT",
    second.config,
  );
  const j = await json(restarted, "/api/v1/admin/backups", again, "POST");
  assert.equal(sha(second.files.get("/files/" + j.id + ".tar.gz")), j.checksum);
  if (process.env.WENOTE_RECOVERY_FIXTURE) {
    const dir = process.env.WENOTE_RECOVERY_FIXTURE;
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "example.age"), remote, { mode: 0o600 });
    await writeFile(
      join(dir, "测试账号.txt"),
      `恢复口令 ${passphrase}\n管理员 ${credentials.email}\n登录密码 ${credentials.password}\n`,
      { mode: 0o600 },
    );
  }
  console.log(
    "通过：GM 下载与预检、加密 WebDAV 读回、源机及旧存储离线、新机恢复正文/历史/图片、编辑、重启和再次异机备份",
  );
} finally {
  await browser?.close();
  for (const child of children) await stop(child);
  for (const s of servers)
    if (s.listening) await new Promise((r) => s.close(r));
  await rm(temp, { recursive: true, force: true });
}
