// K2: bot merges and bot commits run on the GitHub App token (environment release-bot), never on GITHUB_TOKEN.
// GITHUB_TOKEN pushes start no workflows, so bot merges never got push-event checks and could not pass the ruleset.
// Static checks on the workflow files (same guards as konzag/games-hub tests/test_workflow_app_token.py).
// No browser needed: it runs once, in the desktop project.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOWS = join(root, '.github', 'workflows');
const SCRIPT = join(root, '.github', 'scripts', 'automerge.sh');
const BOT_WORKFLOWS = ['automerge.yml', 'semgrep-rules-update.yml'];
const text = (name: string) => readFileSync(join(WORKFLOWS, name), 'utf8');
const stripComments = (s: string) => s.replace(/#.*/g, '');

function jobBlocks(src: string): Record<string, string> {
  const jobs = src.split('\njobs:\n')[1] ?? '';
  const parts = jobs.split(/^ {2}(\w[\w-]*):\s*$/m);
  const out: Record<string, string> = {};
  for (let i = 1; i < parts.length; i += 2) out[parts[i]] = parts[i + 1];
  return out;
}

const permsBlock = (src: string) => (src.split('\npermissions:\n')[1] ?? '').split('\n\n')[0];
const permPairs = (block: string) => [...block.matchAll(/^\s+([\w-]+): (\w+)/gm)].map(m => `${m[1]}: ${m[2]}`);

test.describe('GitHub App token for bot writes', () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'workflow file check, desktop project only');
  });

  for (const name of BOT_WORKFLOWS) {
    test(`${name}: create-github-app-token is pinned to a full commit SHA`, () => {
      const refs = [...text(name).matchAll(/^\s*(?:-\s*)?uses:\s*actions\/create-github-app-token@(\S+)/gm)].map(m => m[1]);
      expect(refs.length, `${name} does not use actions/create-github-app-token`).toBeGreaterThan(0);
      for (const ref of refs) expect(ref).toMatch(/^[0-9a-f]{40}$/);
    });

    test(`${name}: jobs with the App key use environment release-bot on a GitHub-hosted runner`, () => {
      const jobs = Object.entries(jobBlocks(text(name))).filter(([, b]) => b.includes('GAMES_CI_APP_KEY'));
      expect(jobs.length, `${name}: no job uses the key`).toBeGreaterThan(0);
      for (const [job, block] of jobs) {
        expect(block, `${name}/${job}`).toMatch(/^ {4}environment: release-bot\b/m);
        const runsOn = block.match(/^ {4}runs-on:\s*(.+)$/m)?.[1].trim();
        expect(runsOn, `${name}/${job}`).toBe('ubuntu-latest');
      }
    });

    test(`${name}: the App token is scoped to this repo with contents + pull-requests write only`, () => {
      const src = text(name);
      expect(src).toMatch(/^\s+repositories: magic-islands$/m);
      expect(src).toContain('app-id: ${{ vars.GAMES_CI_APP_ID }}');
      expect(src).toContain('private-key: ${{ secrets.GAMES_CI_APP_KEY }}');
      const perms = [...src.matchAll(/^\s+(permission-[\w-]+):\s*(\w+)$/gm)].map(m => `${m[1]}: ${m[2]}`).sort();
      expect(perms).toEqual(['permission-contents: write', 'permission-pull-requests: write']);
    });

    test(`${name}: a job that checks out the repo may read it (contents: read)`, () => {
      // Real failure in games-hub 2026-12-23: a permissions block without contents = no read at all.
      const src = text(name);
      expect(src).toContain('actions/checkout@');
      expect(permsBlock(src)).toMatch(/^ {2}contents: read\b/m);
    });
  }

  test('automerge: the merge step writes with the App token only; GITHUB_TOKEN keeps contents/checks/statuses read', () => {
    const src = text('automerge.yml');
    const step = src.split('- name: Merge green PRs')[1];
    expect(step).toMatch(/^\s+GH_TOKEN: \$\{\{ steps\.app-token\.outputs\.token \}\}$/m);
    // github.token may only feed the read-only variable
    const users = [...step.matchAll(/^\s+(\w+): .*(?:github\.token|secrets\.GITHUB_TOKEN)/gm)].map(m => m[1]);
    expect(users).toEqual(['GH_READ_TOKEN']);
    expect(permPairs(permsBlock(src))).toEqual(['contents: read', 'checks: read', 'statuses: read']);
  });

  test('automerge never dispatches workflows (the App merge is a normal push)', () => {
    for (const src of [text('automerge.yml'), readFileSync(SCRIPT, 'utf8')]) {
      const code = stripComments(src);
      expect(code).not.toContain('gh workflow run');
      expect(code).not.toContain('SECURITY_WORKFLOW');
      expect(code).not.toContain('workflow_dispatch');
      expect(code).not.toMatch(/^\s+actions: write\b/m);
    }
  });

  test('semgrep-rules-update commits through the API, never git commit/push, and never uses GITHUB_TOKEN', () => {
    const src = text('semgrep-rules-update.yml');
    expect(src).toContain('createCommitOnBranch');
    expect(stripComments(src)).not.toMatch(/git (commit|push)\b/);
    expect(src).not.toContain('github.token');
    expect(src).not.toContain('secrets.GITHUB_TOKEN');
  });

  test('no other workflow commits or opens/merges PRs as a bot', () => {
    for (const f of readdirSync(WORKFLOWS).filter(n => n.endsWith('.yml') && !BOT_WORKFLOWS.includes(n))) {
      expect(stripComments(text(f)), f).not.toMatch(/git (commit|push)\b|gh pr (create|merge)|pulls\/\S+\/merge/);
    }
  });
});
