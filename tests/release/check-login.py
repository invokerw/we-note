"""Smoke-test the default release policy against a running image."""
import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen

origin, version = sys.argv[1:]
for old in ('', '0.1.8'):
    headers = {'X-WeNote-Client-Version': old} if old else {}
    request = Request(origin + '/api/v1/auth/login', method='POST', headers=headers)
    try:
        urlopen(request, timeout=5).close()
    except HTTPError as error:
        assert error.code == 426, error.code
        details = json.load(error)['error']
        assert details['code'] == 'CLIENT_UPGRADE_REQUIRED', details
        assert details['min_client_version'] == '1.0.0', details
        assert details['server_version'] == version, details
        assert details['upgrade_url'].endswith('/releases/tag/v' + version), details
    else:
        raise AssertionError('Accepted login from unsupported client ' + repr(old))

for supported in {'1.0.0', version}:
    request = Request(origin + '/api/v1/auth/registration', headers={'X-WeNote-Client-Version': supported})
    with urlopen(request, timeout=5) as response:
        assert response.status == 200
