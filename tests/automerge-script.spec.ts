// K2: .github/scripts/automerge.sh run with a fake `gh` on PATH (no network; every call is recorded). The merge is
// made with the GitHub App token (GH_TOKEN), so it is a normal push to staging and CI/Security/CodeQL start by
// themselves: the script dispatches nothing. Reads of check-runs / statuses use GH_READ_TOKEN (the App lacks them).
// No browser needed: it runs once, in the desktop project. Needs bash (GitHub runner; Git Bash on Windows).
import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(root, '.github', 'scripts', 'automerge.sh');
const SHA = 'a'.repeat(40);
const REPO = 'konzag/magic-islands';

const FAKE_GH = `#!/usr/bin/env bash
echo "gh $*" >> "$GH_LOG"
echo "token=\${GH_TOKEN:-} $*" >> "$GH_LOG.tok"
case "$*" in
  *"/compare/"*) printf '%b' "\${FAKE_COMPARE:-}";;
  *"/check-runs"*) printf '%s' "\${FAKE_BAD_CHECKS:-}";;
  *"/status"*) echo "\${FAKE_STATUS:-pending 0}";;
  *"pr list"*"--base staging"*) printf '%b' "\${FAKE_STAGING_PRS:-}";;
  *"pr list"*"--base main"*) printf '%s' "\${FAKE_RELEASE_PR:-}";;
  *) :;;
esac
`;

type Opts = { branch?: string; prs?: string; bad?: string };

function run({ branch = 'feature/x', prs = '', bad = '' }: Opts) {
  const dir = mkdtempSync(join(tmpdir(), 'mi-automerge-'));
  const gh = join(dir, 'gh');
  writeFileSync(gh, FAKE_GH.replace(/\r\n/g, '\n'));
  chmodSync(gh, 0o755);
  const log = join(dir, 'gh.log');
  writeFileSync(log, '');
  writeFileSync(`${log}.tok`, '');
  const r = spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${dir}${delimiter}${process.env.PATH ?? ''}`,
      GH_LOG: log.replace(/\\/g, '/'),
      REPO,
      SHA,
      BRANCH: branch,
      FAKE_STAGING_PRS: prs,
      FAKE_BAD_CHECKS: bad,
      GH_TOKEN: 'app-token',
      GH_READ_TOKEN: 'read-token',
    },
  });
  const calls = readFileSync(log, 'utf8');
  const tokens = readFileSync(`${log}.tok`, 'utf8').split(/\r?\n/).filter(Boolean);
  return { code: r.status, out: r.stdout ?? '', err: r.stderr ?? '', calls, tokens };
}

test.describe('automerge.sh (App token, no dispatch)', () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'script check, desktop project only');
  });

  test('a green PR into staging is merged and the release PR opens right away; nothing is dispatched', () => {
    const r = run({ prs: '12\\tkonzag\\tfeat: x\\n' });
    expect(r.code, r.err).toBe(0);
    expect(r.calls).toContain(`pulls/12/merge -f merge_method=merge -f sha=${SHA}`);
    expect(r.calls).not.toContain('workflow run');
    expect(r.calls).toContain('pr create');
  });

  test('reads use the read token, writes use the App token', () => {
    const r = run({ prs: '12\\tkonzag\\tfeat: x\\n' });
    expect(r.code, r.err).toBe(0);
    const reads = r.tokens.filter(l => /\/check-runs|\/status/.test(l));
    const writes = r.tokens.filter(l => /\/merge|pr create|pr list/.test(l));
    expect(reads.length).toBeGreaterThan(0);
    expect(writes.length).toBeGreaterThan(0);
    for (const l of reads) expect(l.startsWith('token=read-token ')).toBe(true);
    for (const l of writes) expect(l.startsWith('token=app-token ')).toBe(true);
  });

  test('a green staging push only refreshes the release PR; a red PR check blocks the merge', () => {
    const staging = run({ branch: 'staging' });
    expect(staging.code, staging.err).toBe(0);
    expect(staging.calls).toContain('pr create');
    expect(staging.calls).not.toContain('workflow run');
    const red = run({ prs: '12\\tkonzag\\tfeat: x\\n', bad: 'test' });
    expect(red.code, red.err).toBe(0);
    expect(red.calls).not.toContain('/merge');
    expect(red.out).toContain('not green');
  });
});
