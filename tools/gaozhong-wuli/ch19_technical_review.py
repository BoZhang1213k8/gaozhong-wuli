"""Independent report-only technical checks for the frozen ch19 lesson."""
from pathlib import Path
import hashlib
import json
import os
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review/ch19-technical'
SKILL = Path.home() / '.cc-switch/skills/papermorph/scripts'
BASE = 'http://127.0.0.1:8765/gaozhong-wuli/'
OUT.mkdir(parents=True, exist_ok=True)
for key in list(os.environ):
    if 'proxy' in key.lower():
        os.environ.pop(key)
os.environ.update(NO_PROXY='127.0.0.1,localhost', BROWSERS='chromium,firefox', CHAPTERS='ch19')


def hashes():
    freeze = json.loads((ROOT / 'books/gaozhong-wuli/review/ch19/freeze.json').read_text())
    paths = {'books/gaozhong-wuli/review/ch19/freeze.json', 'tools/gaozhong-wuli/e2e_audit.py'}
    for field in ['core_sha256', 'course_files_sha256', 'authorized_shared_tool_sha256', 'evidence_files_sha256']:
        paths.update(freeze.get(field, {}))
    return {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest() for name in sorted(paths)}


def run(name, args):
    started = time.time()
    result = subprocess.run([sys.executable] + args, cwd=ROOT, env=os.environ, capture_output=True, text=True)
    (OUT / (name + '.log')).write_text(result.stdout + '\n' + result.stderr)
    row = {'name': name, 'command': [sys.executable] + args, 'returncode': result.returncode,
           'seconds': round(time.time() - started, 3), 'stdout': result.stdout, 'stderr': result.stderr}
    print(name, result.returncode, flush=True)
    return row


def main():
    report = {'phase': 'standard_still_overlap', 'started': time.time(), 'sha_before': hashes(), 'checks': []}
    (OUT / 'start-sha.json').write_text(json.dumps(report['sha_before'], indent=2))
    original = (ROOT / 'tools/gaozhong-wuli/e2e_audit.py').read_text()
    copied = original.replace('ROOT = Path(__file__).resolve().parents[2]', 'ROOT = Path(' + repr(str(ROOT)) + ')')
    copied = copied.replace('books/gaozhong-wuli/review/e2e-audit-', 'books/gaozhong-wuli/review/ch19-technical/e2e-audit-')
    assert copied != original and copied.count('ch19-technical/e2e-audit-') == 1
    independent = OUT / 'e2e_independent.py'
    independent.write_text(copied)
    report['e2e_copy'] = {'source_sha256': hashlib.sha256(original.encode()).hexdigest(),
                          'copy_sha256': hashlib.sha256(copied.encode()).hexdigest(),
                          'adaptations': ['absolute ROOT', 'independent report output path only']}
    commands = [
        ('lint', [str(SKILL / 'lint.py'), str(ROOT / 'site/gaozhong-wuli'), 'ch19', '--content', str(ROOT / 'content/gaozhong-wuli'), '--brief', str(ROOT / 'books/gaozhong-wuli')]),
        ('check', [str(SKILL / 'check.py'), 'ch19', '--url', BASE, '--browsers', 'chromium,firefox']),
        ('blank', [str(SKILL / 'check_blank.py'), str(ROOT / 'site/gaozhong-wuli'), 'ch19', '--url', BASE]),
        ('e2e', [str(independent)]),
        ('still', [str(SKILL / 'still.py'), 'ch19', '--url', BASE, '--tsv', str(OUT / 'still.tsv')]),
        ('overlap', [str(SKILL / 'overlap.py'), 'ch19', '--url', BASE, '--step', '1', '--json', str(OUT / 'overlap.json')]),
    ]
    for name, args in commands:
        report['checks'].append(run(name, args))
        (OUT / 'technical-partial.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
    report['sha_after'] = hashes()
    report['sha_unchanged'] = report['sha_before'] == report['sha_after']
    report['finished'] = time.time()
    report['perf'] = 'pending quiet window coordinated by main'
    (OUT / 'technical.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
