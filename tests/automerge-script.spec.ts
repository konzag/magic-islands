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
  *"pr view"*) [[ -z "\${FAKE_PR_VIEW_FAIL:-}" ]] || exit 1; printf '%s' "\${FAKE_PR_BODY:-}";;
  *) :;;
esac
`;

type Opts = { branch?: string; prs?: string; bad?: string; body?: string; viewFail?: string };

function run({ branch = 'feature/x', prs = '', bad = '', body = '', viewFail = '' }: Opts) {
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
      FAKE_PR_BODY: body,
      FAKE_PR_VIEW_FAIL: viewFail,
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

// Chat 1 2026-12-30, as homelab-dashboard #186: a Dependabot group title has no "from X to Y", so the version table of
// the PR body decides; anything unreadable, a major or a 0.x minor move leaves the PR for a human.
const table = (...rows: [string, string, string][]) =>
  'Bumps the npm_and_yarn group with N updates in the / directory:\n\n| Package | From | To |\n| --- | --- | --- |\n' +
  rows.map(([n, a, b]) => `| [${n}](https://github.com/x/${n}) | \`${a}\` | \`${b}\` |\n`).join('') +
  '\n\nUpdates `x` from 1 to 2\n<details>\n';
const PATCH_ONLY = table(['@playwright/test', '1.57.0', '1.57.1'], ['typescript', '5.9.2', '5.9.3'], ['tsx', '0.17.7', '0.17.8']);
const group = (n: number) => `8\\tapp/dependabot\\tdeps: bump the npm_and_yarn group with ${n} updates\\n`;
const UNREAD_MAJOR =
  '| Package | From | To |\n| --- | --- | --- |\n' +
  '| [typescript](https://github.com/microsoft/TypeScript) | `5.9.2` | `5.9.3` |\n' +
  '| [vite](https://github.com/vitejs/vite) | 6.0.0 | 7.0.0 |\n'; // no backticks: the pattern does not read it

test.describe('automerge.sh: Dependabot majors fail closed', () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'script check, desktop project only');
  });

  test('a group with a major inside is left for review', () => {
    const r = run({ prs: group(2), body: table(['typescript', '5.9.2', '5.9.3'], ['vite', '6.0.0', '7.0.0']) });
    expect(r.code, r.err).toBe(0);
    expect(r.calls).not.toContain('/merge');
    expect(r.out).toContain('vite 6.0.0 -> 7.0.0 needs review');
  });

  test('a group with patches only is merged', () => {
    const r = run({ prs: group(3), body: PATCH_ONLY });
    expect(r.code, r.err).toBe(0);
    expect(r.calls).toContain('pulls/8/merge');
    expect(r.out).not.toContain('left for review');
  });

  test('a 0.x minor move is major, a pre-release move is not', () => {
    const minor = run({ prs: group(2), body: table(['typescript', '5.9.2', '5.9.3'], ['x-contrib', '0.67b1', '0.68b0']) });
    expect(minor.calls).not.toContain('/merge');
    expect(minor.out).toContain('0.67b1 -> 0.68b0 needs review');
    const pre = run({ prs: group(2), body: table(['x-core', '1.46.1', '1.46.2'], ['x-contrib', '0.67b1', '0.67b2']) });
    expect(pre.calls).toContain('pulls/8/merge');
  });

  for (const [name, o, said] of [
    ['body unreadable', { body: '', viewFail: '1', n: 2 }, 'PR body not read'],
    ['no table', { body: 'Bumps the npm_and_yarn group.\n\nno table here\n', viewFail: '', n: 2 }, 'no version table'],
    ['version unreadable', { body: table(['typescript', '5.9.2', '5.9.3'], ['tsx', '0.17.7', 'x.y']), viewFail: '', n: 2 }, 'tsx 0.17.7 -> x.y needs review'],
    ['row count differs', { body: PATCH_ONLY, viewFail: '', n: 4 }, 'title names 4 updates, body lists 3'],
  ] as const) {
    test(`a group that cannot be read is left for review: ${name}`, () => {
      const r = run({ prs: group(o.n), body: o.body, viewFail: o.viewFail });
      expect(r.code, r.err).toBe(0);
      expect(r.calls).not.toContain('/merge');
      expect(r.out).toContain(said);
      expect(r.out).toContain('without one version pair in its title, left for review');
    });
  }

  test('"from X to Y": a leading-number change is major, a minor move merges, no body is read', () => {
    const r = run({ prs: '7\\tapp/dependabot\\tdeps: bump vite from 0.142.2 to 1.0.0\\n9\\tapp/dependabot\\tdeps: bump x from 1.2.3 to 1.3.0\\n' });
    expect(r.calls).not.toContain('pulls/7/merge');
    expect(r.out).toContain('#7: dependabot major bump, left for review');
    expect(r.calls).toContain('pulls/9/merge');
    expect(r.calls).not.toContain('pr view');
  });

  test('"from X to Y": a 0.x minor move is left for review, a patch merges', () => {
    const r = run({ prs: '7\\tapp/dependabot\\tdeps: bump tsx from 0.56.0 to 0.58.0\\n9\\tapp/dependabot\\tdeps: bump tsx from 0.17.7 to 0.17.8\\n' });
    expect(r.calls).not.toContain('pulls/7/merge');
    expect(r.out).toContain('#7: dependabot major bump, left for review');
    expect(r.calls).toContain('pulls/9/merge');
    expect(r.calls).not.toContain('pr view');
  });

  test('a row the table pattern does not read is caught by the update count', () => {
    const r = run({ prs: group(2), body: UNREAD_MAJOR });
    expect(r.calls).not.toContain('/merge');
    expect(r.out).toContain('title names 2 updates, body lists 1');
  });

  test('a group title without an update count is left for review, no body read', () => {
    const r = run({ prs: '8\\tapp/dependabot\\tdeps: bump the npm_and_yarn group\\n', body: UNREAD_MAJOR });
    expect(r.calls).not.toContain('/merge');
    expect(r.out).toContain('#8: title names no update count');
    expect(r.calls).not.toContain('pr view');
  });

  test('a human PR never reads a body', () => {
    const r = run({ prs: '12\\tkonzag\\tfeat: x\\n' });
    expect(r.calls).toContain('pulls/12/merge');
    expect(r.calls).not.toContain('pr view');
  });
});
