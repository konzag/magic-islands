# Changelog

## Unreleased
- ci(semgrep): SEMGREP-RULE-IDS (Chat 1 2026-12-31 13:40, as espa-radar #115 / invoices-app #250): `.semgrep/rules.ids` keeps the rule id + severity of every rule of the pinned pack (`<pack> <id> <severity>`, sorted; p/default 1074), ids only, no rule text (Semgrep Rules License). `rules.py update` writes it next to `rules.lock`, so the next upstream change shows in the update PR as added / removed / re-graded rules instead of one opaque checksum; `rules.py verify` refuses a `rules.ids` that does not match the pinned pack; `selftest` checks the list (`rules.py` change = invoices-app #250). `semgrep-rules-update.yml` adds `rules.ids` as a second file of its one signed `createCommitOnBranch` commit, read with `jq --rawfile`: as an argument its base64 (~134 KB) is over the kernel's 128 KiB limit for one argument and jq fails with «Argument list too long» (tried in WSL).
- fix(automerge) (Chat 1 2026-12-30 19:55, as homelab-dashboard #186): a Dependabot group PR (no "from X to Y" in its
  title) merges only when the version table of its body reads and has no major or 0.x minor move; a title without
  "with N update(s)", an unreadable body, table or version, or a row count other than N leaves it for a human. A
  "from X to Y" title with a 0.x minor move (0.56.0 → 0.58.0) is left for a human too. `tests/automerge-script.spec.ts`
  gets the same cases as the dashboard's pytest.
- fix (a11y): the dialog ▶ `#dlg-next` has its own I18N key `nextName` («Συνέχεια» / «Continue»). Since #62 it took
  the text key `next` («Συνέχεια ▶»), so its accessible name had the arrow and acceptance MI-24 failed (nightly
  26/11). Visible text stays ▶. Test: tests/lang.spec.ts «the dialog ▶ is named…» (red on the old index.html).
- GAMES-GRAPHICS tier Γ only behind «🎨 Γραφικά: Κανονικά / Πλούσια» (EN «Graphics: Normal / Rich»), owner 02/11:
  `.gfx-btn` on the title and pause cards, key `magic-islands.gfx.v1` ('rich' | 'normal', default normal). «Πλούσια»
  = wind gusts in the plants (`propSway`, `RICH_SWAY`) + 28 blown leaves per island (`G.amb` type 'leaf'). Off with
  prefers-reduced-motion; on a slow device falls back for the visit (`Rich.watch`, same thresholds as the painted
  look; keeplook keeps it). Progress key and value unchanged. New `tests/rich.spec.ts`; README MI-50.
- Release PR without a click (owner option (a), 16/11): CI, Security and CodeQL run on `pull_request` into
  `staging` only. The bot's release PR (staging → main) got approval-gated `pull_request` runs
  (`action_required`, #58/#61); main's ruleset `main-protect` now needs no checks. After each merge into staging
  `automerge.sh` dispatches `ci.yml`, `security.yml` and `codeql.yml` on staging (all three tried, a failed
  dispatch fails the job). New `tests/automerge-script.spec.ts` (fake `gh`), workflow spec tests updated; test floor
  286 -> 298. The game does not change.
- EL + EN shell (owner 02/11, Block 7): `I18N` table (`el` / `en`) and `Lang` in the one script; «EN» / «ΕΛ» button
  next to 🌓 on the title and pause cards; every `[data-t]` text and `[data-ta]` aria-label, the 🌓 labels and
  «Συνέχεια: <νησί> ▶» follow the language; `<html lang>` follows it; the story parts (dialog, flight text, banner,
  hero cards, island name, spell bar) are marked `lang="el"` and stay Greek. Key `games.lang` (shared with the hub;
  only 'en' counts, try/catch). Progress key and value unchanged. New `tests/lang.spec.ts`; README MI-49; test floor 276 -> 286; K9
  `el-en-strings` gap closed (allowlist entry removed).
- NIGHT-2 (2026-11-10): CodeQL (`.github/workflows/codeql.yml`: javascript-typescript, which reads the inline
  script of index.html, and actions; buildless, security-extended, GitHub-hosted, actions pinned by SHA) next to
  Semgrep + Gitleaks; `tests/codeql-workflow.spec.ts` keeps it that way. README row MI-48 for the page head and noindex.
  The game does not change.
- **GAMES-GRAPHICS tier Β «materials» (L1-26 step 3):** grass, sand, stone and water tiles (128x128, tileable
  value noise, `texTiles`) made with code once, all four together, the first time an island is built: light flecks
  (warm white) and dark flecks (deep blue-grey) with an alpha as strong as the noise, so every island keeps its
  colours. Laid as patterns (one tile pixel = 2 canvas pixels, no smoothing, plain `source-over`: a blend mode such as
  soft-light cost ~4x more) into the cached ground (top: grass / sand / frost-stone / sugar-sand; Μονοκέρια's beach
  band: sand; all cliffs: stone) and into the cached sea of Μονοκέρια and Γοργονία (still caustics). No image files,
  no network, nothing new per frame. Load cost at CPU 4x, 1180x820@2, each part timed after a one-pixel read so the
  drawing is really done (`groundTexMs`, `seaTexMs`): tiles ~37 ms + ground ~66 ms + sea ~65 ms locally (budget
  300 ms). Test hook `gfx=a` (only with `e2e`) = tier Α only; probe `window.__mi.graphics` adds `texMs`,
  `texBuilds`, `groundTexMs`, `seaTexMs`.
  - «🎨 Γραφικά» setting: still not added (decision explained in step 2): «Κανονικά» = Α + Β is what everyone sees;
    the switch comes with tier Γ, when «Πλούσια» has something to show.
  - Tests: `tests/frametime.spec.ts` +1 (@frametime: tiles once, ≤ `texturesMaxMs` 300 ms at CPU 4x on the tablet
    size, not again on the next island; runs in the CI step that runs alone, now `--workers=1`);
    `tests/graphics.spec.ts` +1 (ground and water get fine detail vs `gfx=a`, on a still frame). README MI-47.
    Test-count floor 256 → 260.
- **GAMES-GRAPHICS tier Α «light and shadow» (L1-26 step 2, owner 02/11: Α + Β by default, «like console games»):**
  `LIGHT` per island (sun position and colour, shadow length, depth): Μονοκέρια sunny day, Γοργονία light from the
  surface, Κρυσταλία pale cold morning, Αγάπη sunset with long shadows and a warm glow.
  - Soft shadows: `shadow()` and `castShadow()` draw two copies of one cached blurred ellipse (`shadowSprite`,
    `softShadow`): a dark contact shadow and a lighter cast shadow away from the light (no hard edge).
  - Sea / sky (`lightSky`, baked into the cached background): depth darkening away from the light, the sun's light
    with a long falloff (screen), the sun's core, and on Μονοκέρια the sun's glitter on the sea.
  - Ground (`groundLight`, baked with the ground): a pool of the island's light, a shade on the far side, the
    sunset glow; `islandShadow`: the island's soft shadow on the water under the cliffs.
  - Nothing new per frame except the shadow copies; nothing moves (reduced motion unchanged). Save key and format
    unchanged; no new storage key. Test hook `gfx=base` (only with `e2e`) = the look before GAMES-GRAPHICS; probe
    `window.__mi.graphics`.
  - The «🎨 Γραφικά: Κανονικά / Πλούσια» setting is not added yet: «Πλούσια» = tier Γ, which is not built; a switch
    that changes nothing would confuse the kids. It comes with Γ.
  - Tests: new `tests/graphics.spec.ts` (4 tests: soft shadows vs `gfx=base`, every island lit (canvas pixels), baked
    = still with reduced motion + storage unchanged, sunset has the longest shadows); frame-time gate green.
    README MI-46. Test-count floor 248 → 256.
- **GAMES-GRAPHICS step 1 (L1-26, spec games-template docs/specs/GAMES-GRAPHICS.md §4):** new frame-time gate
  `tests/frametime.spec.ts` in PR CI (tablet project, 1180x820 at pixel ratio 2, CPU 4x slower through CDP, 10 s of
  play on Μονοκέρια per variant). It measures the main-thread time of each frame callback for the reference
  (`/?e2e&keeplook&gfx=base`, the look before GAMES-GRAPHICS) and the candidate (`/?e2e&keeplook`, «Κανονικά»)
  interleaved in the same run, and fails when the candidate p95 is more than 10 % above the reference p95, or above
  20 ms on a machine where the reference meets 20 ms. Thresholds and the «before» numbers: `tests/frametime.json`.
  New test hook `keeplook` (only with `e2e`): the painted look does not switch itself off on the throttled CPU
  (otherwise the gate would measure the plain art). No visible change; save key and format unchanged.
  `tests/evidence.spec.ts` takes `EVIDENCE_TYPE=png` (lossless) and `EVIDENCE_QUERY` (e.g. `&gfx=base`) for the
  before / after screenshots. Test-count floor 240 → 248.
- **GAME-STANDARD v1.3 §5a (L1-34):** the save gets the `hub` object (`schema`, `completed`, `completedAt`,
  `milestones` = `island-1`..`island-4`) for the games-hub badge «Ολοκλήρωσες». The final win keeps `{v:1,hub}` instead
  of removing the key (no island, so still a fresh start). Old saves load and get `hub` at the next key; a malformed
  object is cleaned. Key and the `v`/`island`/`keys` fields unchanged. New `tests/hub-progress.spec.ts`; README
  «Αποθήκευση» + «Badges», MI-45.
- **a11y (axe-core 4.14, dependabot #36):** the hero cards' accessible names start with the visible name
  (`label-content-name-mismatch`, WCAG 2.5.3): «Ναπολέων: παίξε με τον Ναπολέοντα», «Αριάνα: παίξε με την Αριάνα».
  With axe-core 4.14 the joystick axe test was red (3 projects) and is green with this change; the rule is not disabled.
- **Test:** new `tests/flight.spec.ts`: after the dragon flight (skipped, watched to the end, and from a save) the
  heroes walk at once, by keys (desktop) and by finger (tablet, phone). README MI-44. Floor 216 → 222.
- **GAMES-GFX storybook look** (art direction v1, owner «ναι» 2026-10-27), README MI-41..MI-43:
  - `PALETTE` per island (+ `sky` for the title, flight and win): key light warm top-left, cool shade bottom-right,
    rim, ink, cast shadow, vignette, grain, foreground colours. `finish()` paints the light, the rim and a varied ink
    outline onto a base drawing.
  - Painted once, copied every frame (`sprite()`, `blit()`): spirits (`spiritBody`, per eye position, tail-wave
    step, blink, asleep), unicorns (`uniBody`, per facing, walk and tail step), props (`propDraw` body; sway, bob and
    the glow plant's pulse stay live; seaweed stays live vector), the key, Ίριδα, and the minions (12 frames per cycle
    of their main motion, `EFREQ`; their own phase picks the frame). Bosses, the dragon and the mermaid are painted
    live into one scratch canvas (`paintLive`, a lighter finish). Inner `shadow()` calls are skipped while painting
    (`NOSHADOW`); a soft `castShadow()` along the key light is drawn instead.
  - Islands: the key light, paper grain and a beach / frost / blush rim baked into the ground; shaded cliffs; two
    palms on Μονοκέρια's tips (outside the arena). Vignette + grain baked into the cached sea/sky (`bgBase`,
    `skyBase`), no full-screen pass per frame. Foreground sprites at the screen's corners, 1.7× the camera
    (`drawFore`). Defeated monsters burst into additive-glow sparkles (`glowBurst`, cap 60; none with reduced motion).
  - At most one bake per frame (only every third frame while frames run over 20 ms); the cache is emptied on a palette
    change and on resize. `CONFIG.storybook` (false = the plain vector art, test hook `/?e2e&plain`);
    `CONFIG.slowFrameMs`/`slowFrameSec` switch the painted look off by itself on a slow device.
  - Unchanged: gameplay, islands, controls, texts, the save key `magic-islands.progress.v1` and its format, the hub
    contract (one inline script, no eval, no external URLs).
  - Tests: new `tests/storybook.spec.ts` (sprites painted once and copied, `?plain`, sparkles, reduced motion, palette
    per island + foreground); all 5 red on staging fd0d490, and six mutations turn them red. Probe
    `window.__mi.paint`. Test-count floor 206 → 216.
- **CI on every PR** (owner decision D21, rulesets with required checks): `.github/workflows/ci.yml` now runs on
  `pull_request` into staging/main, on `push` to staging/main only (a PR branch commit runs CI once, not twice) and
  on `workflow_dispatch`. Before, CI ran on push only, so a PR whose branch moved through GITHUB_TOKEN (Auto-merge,
  the release PR) could show no checks at all (#30). Job ids / check names stay `test` and `gitleaks`.
  - Tests: new `tests/ci-workflow.spec.ts` (file check, desktop project): triggers and branches, no paths filter,
    workflow name `CI`, required jobs present, unconditioned and keeping their check names, no `${{ }}` inside a
    `run:` script. Red on the old ci.yml; seven mutations of the new file (job renamed, check renamed, PR only on
    staging, bare push, job-level `if:`, expression in `run:`, workflow renamed) all turn it red.
    Test-count floor 200 → 206.
- **T4 light + dark** (port of games-template d1aa5fc T4, GAME-STANDARD §3a): the cards, menus, buttons, HUD and
  dialog follow `prefers-color-scheme` through `:root[data-theme]` (new CSS variables; the light palette keeps
  WCAG AA, axe 0 serious in both). New 🌓 switch (`.theme-btn`, 52 px) on the title and pause cards: device → light →
  dark → device. The choice is stored under its own key `magic-islands.theme.v1` (`'auto' | 'light' | 'dark'`),
  written only when the switch is pressed; a bad value falls back to the device setting. The progress key
  `magic-islands.progress.v1` and its value `{v:1,island:N,keys:N}` are untouched. The canvas world keeps its colours.
  Not in the HUD: at 360 px a fifth HUD button does not fit.
  - Tests: new `tests/theme.spec.ts` (follows the emulated scheme on title + pause, the switch cycle + reload + pause
    switch + live device change + progress value unchanged, bad stored value, axe on the title at 360 light/dark),
    all red on the old code. New `tests/layout.spec.ts`: T2 check, HUD at 360x740 / 360x780 fits while playing and
    paused (passes as is, so the HUD is unchanged). `playwright.config.ts` takes `PW_PORT` like kryfes-maches.
    Test-count floor 182 → 200.
- **MI-RETRY / MAGIC-ISLANDS-T1** (PR #29, owner decision 11 of 2026-10-22): after a loss, «Ξανά από την αρχή 🐉»
  restarts the same island and keeps the keys earned so far (GAME-STANDARD §6, no punishing loss). Before, it always
  went back to Μονοκέρια with 0 keys. The lose card text now says so instead of promising Μονοκέρια. Save key and
  v1 format unchanged; graphics unchanged.
  - Tests: the T1 test in `tests/flow.spec.ts` passes instead of `test.fail` (and fails on the old code); a new test
    covers a loss on the first island (Μονοκέρια, 0 keys, nothing saved). Test-count floor 180 → 182 (181 listed before + 1).
- **G1-GFX-2026-10-22** (PR #25): a clearly better look with the same gameplay, controls, difficulty, texts, save key and
  save format, and a much cheaper frame.
  - **Frame:** the pre-rendered island is built at the screen's own scale and copied 1:1 at whole pixels. Before,
    it was a scaled copy every frame, about 20 ms of a 1180x820 frame.
    - At 1x: 59 fps instead of 37-39; script time per frame 8 ms instead of 21 ms.
    - At 4x CPU: 14-17 fps instead of 6-7.
    - Spirit auras, glow plants, the key and the water/magic orbs are pre-rendered glow sprites instead of
      per-frame gradients; backgrounds and the title sky are cached per island and size.
  - **Backgrounds per island:** far layers with 0.08x parallax:
    - Μονοκέρια: islets and sea glints;
    - Γοργονία: kelp;
    - Κρυσταλία: snowy peaks and stars;
    - Αγάπη: storybook cloud sprites and heart islets.
  - **Under and around the island:** foam at the cliff foot (Μονοκέρια), cloud skirts under the sky islands, and a
    rim light baked into the island.
  - **Characters:**
    - spirits blink and squash/stretch softly with their bob;
    - Ίριδα blinks;
    - enemies get cute round eyes with a soft brow, blush, a blink and a thin ink outline;
    - bosses get softer brows and rosy cheeks.
  - **Dialog:** a storybook bubble with a ringed round portrait (rainbow for Ίριδα, rose for a boss), a name tag, an
    inner bubble with a tail, and a live portrait redrawn every frame.
  - **HUD:** emoji with a dark outline; collected keys glow.
  - **Screens:**
    - an animated title logo (float, light sweep, sparkles);
    - the title gets a moon with a glow, two cloud layers with parallax, sea glints and a shooting star;
    - the flight gets clouds at three depths and a sun glow;
    - the win gets a moon and hills;
    - cards pop and the dialog slides up (transform only);
    - a 0.35 s canvas fade into each new island, the flight, the win and the title.
  - **Reduced motion:** no ambient particles (fireflies, bubbles, snow, hearts), no parallax, static backgrounds, a
    still logo and a still portrait. The particle pool and its cap (250) are unchanged.
  - **Probe and tests:**
    - the test probe `/?e2e` gains `__mi.gfx`;
    - new `tests/look.spec.ts`: every screen at 4 sizes x light/dark with 0 console errors and axe 0 serious, the
      layers, parallax, reduced motion, the live portrait, the particle cap and the old save format. 4 of its tests
      fail on the old code; the screen and save guards pass on both.
    - `tests/perf.spec.ts` (PERF=1) and `tests/evidence.spec.ts` (EVIDENCE=dir) are not in CI.
  - **README:** «Τι άλλαξε» with before/after images in `docs/screens/gfx/`, and MI-31..MI-37 for the family
    tablet test.
- **Particle effects** (G1-MI-PARTICLES, PR #20): one pooled particle system drawn with code on the canvas.
  - `CONFIG.particles` at the top of the script: `enabled`, `max` (250) and a count per effect. Off with
    `prefers-reduced-motion`.
  - Pool = preallocated typed arrays, swap-remove on death, delta-time motion (drag via `exp(-k·dt)`): no
    allocations per frame. When full, a new particle reuses an old slot (round-robin), so the newest effect shows.
  - Effects, each with its own shape (colour-blind safe) and a dark rim: key glints while it waits + star burst and
    rings on pick-up; per spell leaves (Ναπολέων) or ice diamonds (Αριάνα); rainbow stars for the Ίριδα; drops +
    rings when Ζαφείρης dives into the sea (flight to Γοργονία) and where a Κύμα Νερού hits.
  - The old enemy sparks, the snowstorm flakes, the water trail and the win fireworks now use the same pool
    (before: object per particle, `filter()` every frame, cap 700).
  - Test probe `/?e2e` gains `__mi.fx` (pool counters) and `__mi.burst`. New `tests/particles.spec.ts` (13 tests:
    collect + drain to 0, every spell + Ίριδα, splash on the dive, cap, reduced motion = none, 1280 / 1180x820 /
    820x1180 / 360 × light + dark with 0 console errors); all 13 fail on the previous `index.html`.
  - README: «Οθόνες και ροή» §8 Εφέ, MI-26..MI-30, «Τι άλλαξε», «Γνωστοί περιορισμοί». Save key unchanged.
- **README pass 02** (GAME-STANDARD v1.2 §2a): the README (Greek) is also the owner's manual-test guide. New
  sections «Οθόνες και ροή» (title with «Συνέχεια: <νησί> ▶», hero cards and swap, the 4 islands, flight, lose,
  win, pause), «Αποθήκευση», «Λίστα χειροκίνητων δοκιμών» MI-01..MI-25 (1280, 1180x820, 820x1180, 780x360, 360,
  light + dark, keyboard, screen reader; always in a private window so the kids' `magic-islands.progress.v1`
  stays untouched), «Τι άλλαξε», «Γνωστοί περιορισμοί», «Ασφαλής δοκιμή», «Αναφορά προβλήματος». Issue forms
  `bug.yml` / `update.yml`, PR template checkbox, `tests/readme.spec.ts` (sections, MI ids, issue forms, no
  hostnames). No game code change; the save key is unchanged.

## 2026-10-19: FIX-1 (PR #16, release PR #17)
- **Floating joystick** replaces the 4-arrow d-pad (touch, FIX-1).
  - It appears where the thumb lands in the left 45 % of the screen and stays below the top HUD.
  - Base 110 px (was 168 px), knob 48 px. Analog 360°: the drag length sets the speed, with a 12 % dead zone.
  - It fades out on release. Pointer Events with `setPointerCapture`, one finger, so a second finger can use the spell
    buttons at the same time.
  - Spell buttons ~15 % smaller: touch 56 px (was 64), desktop 68 px (was 80). 🔄 and the keyboard are unchanged.
  - The game is wrapped in `<main>` (axe `region`).
  - `/?e2e` exposes a read-only test probe (`window.__mi`) for Playwright only.
  - New `tests/joystick.spec.ts`: 8 directions, release stops, analog/dead zone, two fingers, layout and axe.
    It runs at 780x360, 820x1180 and 1180x820.
## 2026-10-15: FastAPI app retired (PR #12, release PR #15)
- **Retired the FastAPI app** (WP3 final step, after the games-hub cut-over).
  - The repo is now a static game repo (GAME-STANDARD §2): `index.html`, `assets/`, Playwright smoke.
  - Removed: `app/` (incl. the frozen page, PWA and service worker), the Python tests, tools, Docker/compose,
    Python config, `security.yml`, and the infra docs (deploy, runbook, standards).
  - CI is now `test` (Playwright) + `gitleaks`. ADR-0001 (server-era exposure) is removed; it stays in git history.
## 2026-10-14: static game layout (PR #9, release PR #10 on 2026-10-15)
- Static game layout for games-hub (GAME-STANDARD §2, WP3, 2026-10-14): `index.html` at the repo root is the
  game as the hub serves it at `/magic-islands/`.
  - Removed: the service worker and the manifest.
  - Changed: relative icons in `assets/`.
  - Added: 🏠 back to the games, ⛶/F fullscreen, M sound, pause on blur.
  - Added: Playwright smoke under the hub's CSP (`tests/smoke.spec.ts`, CI job `game-smoke`).
  - `app/static/index.html` stays frozen for the running app until it is retired.
## 2026-10-13 / 2026-10-14: the first app (PR #1, #4, #5; release PRs #2, #8)
- Initial app (2026-10-13). From template-app; stateless, no DB.
  - The game is served at `/` with a hash-based CSP. The Comfortaa font is self-hosted.
  - Funnel allowlist; `/metrics` is served to the Prometheus host only.
  - Infra endpoints: health, `/version`, `app_build_info`, optional OTel.
  - Option B CI and delivery.
- Game page: added a document wrapper (doctype, `lang="el"`, charset, viewport). Fixed the `[hidden]`
  overlays that blocked the start button.
- Offline play / installable (2026-10-14): web app manifest ("Τα Μαγικά Νησιά", icons from
  `tools/make_icons.py`) and a service worker at `/sw.js` that precaches the page, fonts, CSS and icons.
  The cache version is the build commit + page hash, so every deploy refreshes it. Page CSP gains
  `worker-src 'self'` and `manifest-src 'self'`; `/sw.js` is added to the Funnel allowlist.
- Saved progress on the device (2026-10-14): the furthest island reached is kept in localStorage
  (`magic-islands.progress.v1`, every access in try/catch, nothing sent to the server). The title screen
  offers «Συνέχεια: <νησί>»; Enter on the title continues when a save exists. Cleared after the final win.
