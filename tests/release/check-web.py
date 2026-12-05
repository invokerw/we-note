import json
import shutil
import socket
import subprocess
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


class ReleaseWebTest(unittest.TestCase):
    def test_web_skill_is_available_to_docker_build(self):
        root = Path(__file__).resolve().parents[2]
        dockerignore = root / '.dockerignore'
        patterns = dockerignore.read_text().splitlines()
        self.assertIn('!skills/', patterns)
        self.assertIn('!skills/wenote-notes/', patterns)
        self.assertIn('!skills/wenote-notes/SKILL.md', patterns)
        self.assertIn('COPY skills/ /skills/', (root / 'Dockerfile').read_text())

    def test_release_checks_each_pushed_image_platform(self):
        workflow = Path(__file__).resolve().parents[2] / '.github/workflows/release.yml'
        text = workflow.read_text()
        self.assertIn('IMAGE: ${{ steps.image.outputs.ref }}', text)
        self.assertNotIn(
            'IMAGE: ${{ steps.image.outputs.ref }}@${{ steps.build.outputs.digest }}',
            text,
        )

    def test_release_injects_the_same_version_into_clients_and_server(self):
        root = Path(__file__).resolve().parents[2]
        dockerfile = (root / 'Dockerfile').read_text()
        workflow = (root / '.github/workflows/release.yml').read_text()
        self.assertIn('VITE_WENOTE_CLIENT_VERSION="$WENOTE_VERSION"', dockerfile)
        self.assertNotIn('WENOTE_MIN_CLIENT_VERSION="$WENOTE_VERSION"', dockerfile)
        self.assertIn('WENOTE_VERSION=${{ steps.version.outputs.version }}', workflow)
        self.assertIn('WENOTE_CLIENT_VERSION=${GITHUB_REF_NAME#v}', workflow)

    def test_release_login_floor_and_iphone_package(self):
        root = Path(__file__).resolve().parents[2]
        self.assertIn('WENOTE_MIN_CLIENT_VERSION=1.1.0', (root / 'Dockerfile').read_text())
        compose = (root / 'docs/examples/compose.yaml').read_text()
        self.assertIn('${WENOTE_MIN_CLIENT_VERSION-1.1.0}', compose)
        workflow = (root / '.github/workflows/release.yml').read_text()
        self.assertIn('needs: [client, ios, server]', workflow)
        self.assertIn('uses: ./.github/workflows/ios.yml', workflow)

    def test_macos_release_overrides_the_local_test_profile(self):
        root = Path(__file__).resolve().parents[2]
        tauri = root / 'apps/client/src-tauri'
        release = json.loads((tauri / 'tauri.conf.json').read_text())
        local = json.loads((tauri / 'tauri.macos.conf.json').read_text())
        self.assertEqual((release['productName'], release['identifier']), ('WeNote', 'com.wenote.desktop'))
        self.assertIs(release['plugins']['wenote-local-test'], False)
        self.assertNotEqual(local['productName'], release['productName'])
        self.assertNotEqual(local['identifier'], release['identifier'])
        self.assertEqual(local['plugins']['wenote-local-test']['port'], 18947)
        workflow = (root / '.github/workflows/release.yml').read_text()
        self.assertIn('--config src-tauri/tauri.conf.json --config release.json --target "$TARGET" --bundles app,dmg', workflow)

    def test_macos_release_checks_both_slices_of_the_bundled_executable(self):
        root = Path(__file__).resolve().parents[2]
        workflow = (root / '.github/workflows/release.yml').read_text()
        self.assertIn('bash ../../scripts/check-macos-universal.sh "$root/macos/WeNote.app/Contents/MacOS/$executable"', workflow)
        if not (shutil.which('xcrun') and shutil.which('lipo')):
            self.skipTest('requires the Apple toolchain')
        script = root / 'scripts/check-macos-universal.sh'
        with tempfile.TemporaryDirectory() as tmp:
            binary = Path(tmp) / 'WeNote executable'
            for architectures in [('x86_64', 'arm64'), ('x86_64',), ('arm64',)]:
                with self.subTest(architectures=architectures):
                    flags = [flag for arch in architectures for flag in ('-arch', arch)]
                    subprocess.run(['xcrun', 'clang', *flags, '-x', 'c', '-', '-c', '-o', binary],
                                   input=b'int wenote(void) { return 0; }', check=True)
                    result = subprocess.run(['bash', script, binary], capture_output=True)
                    self.assertEqual(result.returncode == 0, len(architectures) == 2, result.stderr)

    def probe(self, health, page):
        attempts = []

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                attempts.append(self.path)
                if len(attempts) == 1:
                    self.connection.shutdown(socket.SHUT_RDWR)
                    return
                self.send_response(200)
                self.end_headers()
                self.wfile.write(health if self.path == '/healthz' else page)

            def log_message(self, *args):
                pass

        with HTTPServer(('127.0.0.1', 0), Handler) as server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                url = f'http://127.0.0.1:{server.server_port}'
                script = Path(__file__).resolve().parents[2] / 'scripts/check-release-web.sh'
                result = subprocess.run(['bash', script, url], capture_output=True, timeout=20)
            finally:
                server.shutdown()
                thread.join()
        return result.returncode, attempts

    def test_retries_startup_disconnect(self):
        code, paths = self.probe(b'{"status":"ok"}', b'<title>WeNote</title>')
        self.assertEqual((code, paths), (0, ['/healthz', '/healthz', '/']))

    def test_rejects_unhealthy_api_and_wrong_homepage(self):
        for health, page in [(b'{"status":"starting"}', b'<title>WeNote</title>'),
                             (b'{"status":"ok"}', b'<title>Other service</title>')]:
            with self.subTest(health=health):
                self.assertNotEqual(self.probe(health, page)[0], 0)


if __name__ == '__main__':
    unittest.main()
