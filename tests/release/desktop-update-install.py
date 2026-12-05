"""Build and install two independently signed test versions on the native OS.

--manual builds the regular WeNote UI and leaves a local feed for user acceptance.
The automatic rehearsal uses a small fixture UI with the production Rust binary.
"""

import argparse
import base64
import io
import json
import os
import platform
import plistlib
import queue
import runpy
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CLIENT = ROOT / "apps/client"
TAURI = ["node", str(CLIENT / "node_modules/@tauri-apps/cli/tauri.js")]
MAC = sys.platform == "darwin"
BASELINE, PREVIOUS, NEXT = "1.2.1", "1.3.0", "1.3.1"
API = runpy.run_path(str(ROOT / "tests/release/client-upgrade.py"))


def jsonfile(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False), encoding="utf8")


def build_pair(out, url, fixture, keys, report_port=None):
    feed = out / "feed"
    feed.mkdir(exist_ok=True)
    icons = out / "icons"
    subprocess.run(
        [*TAURI, "icon", str(CLIENT / "src-tauri/icons/icon.png"), "--output", str(icons)],
        cwd=CLIENT,
        check=True,
    )
    key = keys / "test.key"
    subprocess.run(
        [*TAURI, "signer", "generate", "--ci", "-p", "", "-w", str(key)],
        stdout=subprocess.DEVNULL,
        cwd=CLIENT,
        check=True,
    )
    product = "WeNoteUpdateTest"
    identifier = (
        "com.wenote.update.acceptance"
        if not fixture
        else "com.wenote.update.test" + secrets.token_hex(4)
    )
    bundle_dir = Path(os.environ.get("CARGO_TARGET_DIR", ROOT / "target")).resolve() / "debug/bundle"
    manual = not fixture
    versions = (PREVIOUS, NEXT) if manual else (BASELINE, PREVIOUS, NEXT)
    if not manual:
        old = keys / "previous-source"
        snapshot = subprocess.check_output(
            [
                "git",
                "archive",
                "--format=zip",
                "v" + BASELINE,
                "Cargo.toml",
                "Cargo.lock",
                "crates",
                "apps/client/src-tauri",
                "apps/client/package.json",
                "services/api/internal/httpapi/webpage_reserved.txt",
            ],
            cwd=ROOT,
        )
        with zipfile.ZipFile(io.BytesIO(snapshot)) as archive:
            archive.extractall(old)
    for version in versions:
        client = old / "apps/client" if version == BASELINE else CLIENT
        env = {
            **os.environ,
            "CARGO_TARGET_DIR": str(bundle_dir.parent.parent),
            "WENOTE_CLIENT_VERSION": version,
            "VITE_WENOTE_CLIENT_VERSION": version,
            "TAURI_SIGNING_PRIVATE_KEY": str(key),
            "TAURI_SIGNING_PRIVATE_KEY_PASSWORD": "",
        }
        if manual:
            subprocess.run(
                [
                    "npm.cmd" if os.name == "nt" else "npm",
                    "run",
                    "build:desktop",
                    "--prefix",
                    "apps/web",
                ],
                cwd=ROOT,
                env=env,
                check=True,
            )
        config = {
            "identifier": identifier,
            "productName": product,
            "version": version,
            # A Windows drive letter is parsed as a URL scheme in Tauri's frontendDist.
            "build": {
                "beforeBuildCommand": "",
                "frontendDist": os.path.relpath(fixture or CLIENT / "dist", client / "src-tauri"),
            },
            "plugins": {
                "updater": {
                    "pubkey": (keys / "test.key.pub").read_text().strip(),
                    "endpoints": [url + "/latest.json"],
                    "dangerousInsecureTransportProtocol": True,
                }
            },
            "bundle": {
                "active": True,
                "createUpdaterArtifacts": True,
                "macOS": {"signingIdentity": "-"},
                "icon": [str(icons / "icon.icns"), str(icons / "icon.ico"), str(icons / "128x128.png")],
            },
        }
        if MAC and fixture and version != BASELINE:
            # Rehearse the release storage layout used by the installed v1.2.1 fixture.
            config["plugins"]["wenote-local-test"] = False
        if os.name == "nt" and report_port is not None:
            # Only the disposable fixture posts progress from WebView2 to this loopback port.
            windows = json.loads((client / "src-tauri/tauri.conf.json").read_text())["app"]["windows"]
            windows[0]["additionalBrowserArgs"] = (
                f"--ip-address-space-overrides=127.0.0.1:{report_port}=public "
                f'--enable-logging --log-file="{out / "webview.log"}"'
            )
            config["app"] = {"windows": windows}
        if version == BASELINE:
            del config["plugins"]
            config["bundle"]["createUpdaterArtifacts"] = False
        overlay = out / "test-config.json"
        jsonfile(overlay, config)
        subprocess.run(
            [
                *TAURI,
                "build",
                "--ci",
                "--debug",
                "--config",
                str(overlay),
                "--bundles",
                "app" if MAC else "nsis",
                "--",
                "--locked",
            ],
            cwd=client,
            env=env,
            check=True,
        )
        if MAC:
            app = bundle_dir / "macos" / f"{product}.app"
            archive = app.with_suffix(".app.tar.gz")
            if version == BASELINE:
                subprocess.run(["ditto", str(app), str(out / "baseline" / f"{product}.app")], check=True)
            if version == PREVIOUS:
                # Tauri may reuse bundle paths for the second build. Keep the installed A independent.
                subprocess.run(["ditto", str(app), str(out / f"{product}.app")], check=True)
        else:
            candidates = list((bundle_dir / "nsis").glob(f"*_{version}_*-setup.exe"))
            if len(candidates) != 1:
                raise RuntimeError(f"Expected one NSIS installer: {candidates}")
            archive = candidates[0]
            if version in (BASELINE, PREVIOUS):
                shutil.copy2(
                    archive, out / ("install-baseline.exe" if version == BASELINE else "install-A.exe")
                )
        if version == NEXT:
            name = "WeNote.app.tar.gz" if MAC else "WeNote-setup.exe"
            shutil.copy2(archive, feed / name)
            asset = {
                "url": url + "/" + name,
                "signature": Path(str(archive) + ".sig").read_text().strip(),
            }
            target = (
                ("darwin-aarch64" if platform.machine() == "arm64" else "darwin-x86_64")
                if MAC
                else "windows-x86_64"
            )
            jsonfile(
                feed / "latest.json",
                {
                    "version": NEXT,
                    "notes": "验收版本，验证原位更新后可以继续编辑。",
                    "platforms": {target: asset},
                },
            )
    return product


def rehearse(out):
    events = queue.Queue()

    class Feed(BaseHTTPRequestHandler):
        mode = "stable"

        def respond(self, code, body=b"", mime="text/plain"):
            self.send_response(code)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/latest.json" and Feed.mode == "withdraw":
                return self.respond(204)
            if self.path not in ("/latest.json", "/WeNote.app.tar.gz", "/WeNote-setup.exe"):
                return self.respond(404)
            data = (out / "feed" / self.path[1:]).read_bytes()
            if self.path != "/latest.json" and Feed.mode == "corrupt":
                data = data[:-1]
            self.respond(
                200,
                data,
                "application/json" if self.path == "/latest.json" else "application/octet-stream",
            )

        def do_POST(self):
            event = self.path[1:]
            detail = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
            if event in ("stable", "corrupt", "withdraw"):
                Feed.mode = event
            if event == "offline":
                server.shutdown()
                server.server_close()
            events.put((event, detail))
            self.respond(200)

    def serve(server):
        threading.Thread(target=server.serve_forever, daemon=True).start()

    api_bin = out / ("wenote-api.exe" if os.name == "nt" else "wenote-api")
    subprocess.run(
        ["go", "build", "-o", str(api_bin), "./cmd/wenote-api"], cwd=ROOT / "services/api", check=True
    )
    setup = secrets.token_hex(32)
    # Keep both source trees and the fixture on one volume for relative bundle asset paths.
    workspace_dist = ROOT / "dist"
    workspace_dist.mkdir(exist_ok=True)
    with (
        tempfile.TemporaryDirectory() as data,
        tempfile.TemporaryDirectory(dir=workspace_dist) as keydir,
        ThreadingHTTPServer(("127.0.0.1", 0), Feed) as server,
        ThreadingHTTPServer(("127.0.0.1", 0), Feed) as reports,
        API["server"](api_bin, data, {**os.environ, "WENOTE_SETUP_TOKEN": setup}) as api,
    ):
        url = f"http://127.0.0.1:{server.server_port}"
        serve(server)
        serve(reports)
        account = {"email": "rehearse@example.invalid", "password": secrets.token_urlsafe(20)}
        call = API["call"]
        call(api, "/admin/bootstrap", method="POST", body={**account, "setup_token": setup})
        token = call(api, "/auth/login", method="POST", body=account)["access_token"]
        vault = call(api, "/vaults", token=token, method="POST", body={"name": "Rehearsal"})["id"]
        file = call(
            api,
            f"/vaults/{vault}/files",
            token=token,
            method="POST",
            body={"path": "offline.md", "content": base64.b64encode(b"Original").decode()},
        )["file_id"]
        fixture = Path(keydir) / "ui"
        fixture.mkdir()
        root = out / "notes"
        root.mkdir(exist_ok=True)
        legacy = out / "legacy-notes"
        legacy.mkdir(exist_ok=True)
        (fixture / "index.html").write_text(
            '<!doctype html><meta charset="utf-8"><script defer src="./fixture.js"></script><script defer src="./driver.js"></script><body>WeNote 更新验收</body>',
            encoding="utf8",
        )
        shutil.copyfile(ROOT / "tests/release/desktop-update-driver.js", fixture / "driver.js")
        (fixture / "fixture.js").write_text(
            "window.rehearsalConfig = "
            + json.dumps(
                {
                    **account,
                    "origin": api.removesuffix("/api/v1"),
                    "root": str(root),
                    "legacyRoot": str(legacy),
                    "vault": vault,
                    "feed": f"http://127.0.0.1:{reports.server_port}",
                    "image": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9kAAAAASUVORK5CYII=",
                }
            )
            + ";",
            encoding="utf8",
        )
        product = build_pair(out, url, fixture, Path(keydir), reports.server_port)
        installed = out / "installed"
        installed.mkdir(exist_ok=True)

        def manual_install(baseline):
            if MAC:
                source = (out / "baseline" if baseline else out) / f"{product}.app"
                app = installed / f"{product}.app"
                if app.exists():
                    shutil.rmtree(app)
                subprocess.run(["ditto", str(source), str(app)], check=True)
                with (app / "Contents/Info.plist").open("rb") as plist:
                    metadata = plistlib.load(plist)
                assert metadata["CFBundleShortVersionString"] == (BASELINE if baseline else PREVIOUS)
                return app / "Contents/MacOS" / metadata["CFBundleExecutable"]
            installer = out / ("install-baseline.exe" if baseline else "install-A.exe")
            subprocess.run([str(installer), "/S", "/D=" + str(installed)], check=True, timeout=120)
            return next(p for p in installed.glob("*.exe") if p.name.lower() != "uninstall.exe")

        def await_report(expected, process):
            while True:
                try:
                    event, detail = events.get(timeout=120)
                except queue.Empty:
                    if os.name == "nt":
                        subprocess.run([
                            "powershell", "-NoProfile", "-Command",
                            f"Get-Process -Id {process.pid} -ErrorAction SilentlyContinue | "
                            "Select-Object Id,Path,MainWindowTitle | Format-List",
                        ], check=False)
                        log = out / "webview.log"
                        if log.is_file():
                            lines = log.read_text(encoding="utf8", errors="replace").splitlines()
                            print("\n".join(lines[-20:]), flush=True)
                    raise RuntimeError(f"Waiting for {expected}, app exit={process.poll()}")
                print(event, detail, flush=True)
                if event == "failed":
                    raise RuntimeError(detail)
                if event == expected:
                    return

        executable = manual_install(True)
        process = subprocess.Popen([str(executable)])
        try:
            await_report("baseline-ready", process)
            if os.name == "nt":
                # Close the actual window so WebView2 can persist the session before reinstalling.
                subprocess.run([
                    "powershell", "-NoProfile", "-Command",
                    f"if (-not (Get-Process -Id {process.pid}).CloseMainWindow()) {{ exit 1 }}",
                ], check=True)
            else:
                process.terminate()
            process.wait(timeout=15)
            executable = manual_install(False)
            process = subprocess.Popen([str(executable)])
            await_report("passed", process)
            content = call(api, f"/vaults/{vault}/files/{file}/content", token=token, raw=True)
            if b"Offline edit" not in content:
                raise RuntimeError("Updated client did not sync the local edit")
        finally:
            if process.poll() is None:
                process.terminate()
            # The updater may relaunch the binary with a new PID. Match only the isolated test executable.
            if MAC:
                import re

                subprocess.run(["pkill", "-f", "^" + re.escape(str(executable)) + "( |$)"], check=False)
            else:
                subprocess.run(
                    [
                        "powershell",
                        "-NoProfile",
                        "-Command",
                        "Get-Process | Where-Object {$_.Path -eq $env:WENOTE_TEST_EXE} | Stop-Process",
                    ],
                    env={**os.environ, "WENOTE_TEST_EXE": str(executable)},
                    check=False,
                )
            server.shutdown()
            reports.shutdown()
    print(
        f"{platform.platform()} verified {BASELINE} -> {PREVIOUS} -> {NEXT}: signature, withdrawal, app replacement, restart, offline installation, account, local note, attachment and sync."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--manual", type=int, metavar="FEED_PORT")
    args = parser.parse_args()
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    if not MAC and os.name != "nt":
        sys.exit("Requires macOS or Windows")
    if args.manual:
        with tempfile.TemporaryDirectory() as keydir:
            build_pair(out, f"http://127.0.0.1:{args.manual}", None, Path(keydir))
    else:
        rehearse(out)
