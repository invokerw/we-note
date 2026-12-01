"""Exercise a previous WeNote binary and its replacement on the same SQLite and Blob data."""
import argparse
import base64
from contextlib import contextmanager
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


@contextmanager
def server(binary, data, env, *flags):
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 0))
        address = '127.0.0.1:' + str(probe.getsockname()[1])
    origin = 'http://' + address
    proc = subprocess.Popen([binary, '-addr', address, '-public-url', origin, *flags], cwd=data, env=env)
    try:
        for _ in range(100):
            if proc.poll() is not None:
                raise RuntimeError('server exited before serving health check')
            try:
                with urlopen(origin + '/healthz', timeout=1):
                    break
            except URLError:
                time.sleep(0.1)
        else:
            raise RuntimeError('server startup timed out')
        yield origin + '/api/v1'
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def call(api, path, *, token='', version='', method='GET', body=None, raw=False):
    headers = {'Content-Type': 'application/json', 'Idempotency-Key': secrets.token_hex(16)}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if version:
        headers['X-WeNote-Client-Version'] = version
    payload = json.dumps(body).encode() if body is not None else None
    with urlopen(Request(api + path, data=payload, headers=headers, method=method), timeout=10) as response:
        return response.read() if raw else json.load(response)


def rehearse(old, new):
    env = dict(os.environ, WENOTE_SETUP_TOKEN=secrets.token_hex(32))
    account = {'email': 'upgrade@local.invalid', 'password': secrets.token_hex(16)}
    old_content, new_content = b'Previous release\n', b'Updated after upgrade\n'
    with tempfile.TemporaryDirectory() as data:
        with server(old, data, env) as api:
            call(api, '/admin/bootstrap', method='POST', body=dict(account, setup_token=env['WENOTE_SETUP_TOKEN']))
            token = call(api, '/auth/login', method='POST', body=account)['access_token']
            vault = call(api, '/vaults', token=token, method='POST', body={'name': 'Upgrade rehearsal'})['id']
            files = '/vaults/' + vault + '/files'
            note = call(api, files, token=token, method='POST', body={'path': 'previous.md', 'content': base64.b64encode(old_content).decode()})
        path = files + '/' + note['file_id'] + '/content'
        flags = ('-min-client-version', '1.1.0', '-server-version', '1.1.0')
        with server(new, data, env, *flags) as api:
            assert call(api, '/auth/login', version='1.1.0', method='POST', body=account)['access_token']
            write = {'base_version_id': note['version_id'], 'content': base64.b64encode(new_content).decode()}
            for version in ('', '1.0.0'):
                for endpoint, method, body in ((path, 'PUT', write), (f'/vaults/{vault}/sync/changes', 'GET', None)):
                    try:
                        call(api, endpoint, token=token, version=version, method=method, body=body)
                    except HTTPError as err:
                        assert err.code == 426
                        details = json.load(err)['error']
                        assert details['code'] == 'CLIENT_UPGRADE_REQUIRED' and details['min_client_version'] == '1.1.0'
                    else:
                        raise AssertionError(f'Accepted {method} {endpoint} from client {version!r}')
            assert call(api, path, token=token, version='1.1.0', raw=True) == old_content
            call(api, path, token=token, version='1.1.0', method='PUT', body=write)
        with server(new, data, env, *flags) as api:
            assert call(api, path, token=token, version='1.1.0', raw=True) == new_content
    print('Previous note and session survived upgrade, rejected write left bytes intact, supported edit survived restart.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('previous_binary', type=Path)
    parser.add_argument('new_binary', type=Path)
    args = parser.parse_args()
    rehearse(args.previous_binary.resolve(), args.new_binary.resolve())
