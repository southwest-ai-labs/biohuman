#!/usr/bin/env python3
"""Deploy Biohuman with the existing Hermes Cloudflare credential, never printing it."""
import argparse
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
DOMAIN = 'biohuman.swal.network'
WORKER = 'biohuman'


def credential():
    content = (Path.home() / '.hermes' / '.env').read_text()
    match = re.search(r'^\s*(?:export\s+)?CLOUDFLARE_API_TOKEN\s*=\s*(.*?)\s*$', content, re.M)
    if not match:
        raise RuntimeError('Hermes Cloudflare credential is not configured')
    values = shlex.split(match.group(1), comments=True)
    if len(values) != 1 or not values[0]:
        raise RuntimeError('Invalid Hermes Cloudflare credential entry')
    return values[0]


def api(path, token):
    request = urllib.request.Request('https://api.cloudflare.com/client/v4' + path,
                                    headers={'Authorization': 'Bearer ' + token})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.load(response)
    except urllib.error.HTTPError as error:
        raise RuntimeError(f'Cloudflare preflight failed: HTTP {error.code}') from None
    if not result.get('success'):
        raise RuntimeError('Cloudflare preflight was not successful')
    return result['result']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--dry-run', action='store_true')
    modes.add_argument('--deploy', action='store_true')
    modes.add_argument('--rollback', metavar='VERSION_ID')
    args = parser.parse_args()
    config_path = ROOT / 'dist/server/wrangler.json'
    config = json.loads(config_path.read_text())
    if config.get('name') != WORKER or not any(route.get('pattern') == DOMAIN and route.get('custom_domain')
                                              for route in config.get('routes', [])):
        raise RuntimeError('Built Worker/domain does not match the authorized production target')
    if not args.rollback:
        for path in ['dist/client/index.html', 'dist/client/sw.js', 'dist/server/entry.mjs']:
            if not (ROOT / path).is_file():
                raise RuntimeError('Incomplete build: ' + path)
        if max(p.stat().st_mtime for p in (ROOT / 'src').rglob('*') if p.is_file()) > config_path.stat().st_mtime:
            raise RuntimeError('Source is newer than the build; build and verify before deployment')
    token = credential()
    if api('/user/tokens/verify', token).get('status') != 'active':
        raise RuntimeError('Hermes Cloudflare token is not active')
    zones = api('/zones?name=swal.network', token)
    if len(zones) != 1 or zones[0].get('status') != 'active':
        raise RuntimeError('Expected one active swal.network zone')
    account = zones[0]['account']['id']
    domains = api(f'/accounts/{account}/workers/domains', token)
    if not any(d.get('hostname') == DOMAIN and d.get('service') == WORKER for d in domains):
        raise RuntimeError('Existing domain does not point to biohuman; refusing an implicit reassignment')
    wrangler = ROOT / 'node_modules/.pnpm/wrangler@4.127.1/node_modules/wrangler/bin/wrangler.js'
    if not wrangler.is_file():
        raise RuntimeError('Verified local Wrangler 4.127.1 is missing; no automatic package download')
    command = ['node', str(wrangler)]
    if args.rollback:
        if not re.fullmatch(r'[0-9a-fA-F-]{36}', args.rollback):
            raise RuntimeError('Expected a verified Cloudflare version UUID')
        command += ['rollback', args.rollback, '--yes', '--message', 'Biohuman verified release rollback']
    else:
        command += ['deploy', '--keep-vars', '--message', 'Biohuman calisthenics, v2 recovery and optional Strava']
        if args.dry_run:
            command += ['--dry-run']
    command += ['--config', str(config_path)]
    env = dict(os.environ, CLOUDFLARE_API_TOKEN=token, CLOUDFLARE_ACCOUNT_ID=account,
               WRANGLER_SEND_METRICS='false', NO_UPDATE_NOTIFIER='1', CI='true')
    print(f'Verified Hermes credential; target Worker {WORKER} at https://{DOMAIN}', flush=True)
    result = subprocess.run(['xavier', 'exec', shlex.join(command)], cwd=ROOT, env=env,
                            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    print(result.stdout.replace(token, '[REDACTED]'), end='')
    return result.returncode


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (RuntimeError, OSError, ValueError) as error:
        print(f'Deployment stopped: {error}', file=sys.stderr)
        sys.exit(1)
