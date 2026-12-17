# Agent rules

- Read all of `SPEC.md` before starting. It is the source of truth.
- Work only on the requested phase. Stop with results and a browser checklist;
  do not advance until the owner replies `next`.
- If the spec contradicts itself, ask. Do not settle open owner decisions.
- Never modify the portfolio. Work in this repository on `phase-N`, with
  one PR per phase against `main` once the initial branch exists.
- The first commit must be the finished Phase 0, after owner review of the spec.
- Verify Git author and committer are the owner. No Co-Authored-By trailers,
  Devin/AI attribution in code, commits or PRs, or bot collaborators.
- No runtime dependencies. Ask before adding any devDependency not explicitly
  approved in the spec. Never use math.js, `eval` or `new Function`.
- Never delete, skip or weaken tests to make CI pass. Fix the code or ask.

## Commands

- Node 24 (`.nvmrc`), npm. Install from the lockfile with `npm ci`.
- `npm run dev`: open `/ascii-grapher/`. Add `?debug` for fps, work time and grid size.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` must pass.
- `npm run preview`: serve the built app. Check real browser interactions each phase.
- `npx playwright install chromium firefox webkit`: install the test browsers.
- `npm run test:e2e` builds in test mode and serves `dist-test` on port 4173.
  It runs five Playwright profiles including axe; `npm run test:a11y` runs
  the axe checks alone. Keep the grid reader and fixtures out of `dist`.
- Only Linux CI generates or compares canvas baselines. To refresh them, run
  the CI workflow manually with `update_snapshots` enabled. Review the
  `canvas-baselines` artifact before committing it under `tests/e2e/snapshots/`.

## Code map

- `src/main.ts` boots one grapher per `.grapher` host. Keep buffers and IDs
  instance-local. Plain DOM controls live in `src/ui/`.
- `src/scenes/grapher/` owns expressions, sliders, camera and drawing.
  Keep `src/math/` DOM-free: lexer, parser, compiled closures, view and plotting.
- `src/core/` owns the grid, animation loop, adaptive quality and theme.
  Vite injects `themeVariables()` at `/*theme:variables*/` in `index.html`.
- `src/render/` turns the grid into pixels. Preserve the glyph atlas and
  changed-cell redraws in `frame-diff.ts`.
- Use strict TypeScript, kebab-case files and `tests/*.test.ts` for Vitest.
  DOM tests opt into happy-dom. Browser tests live in `tests/e2e/`.

## Browser checks

- Try 4x CPU slowdown for a laptop (60 fps target), device emulation plus
  6x slowdown for mobile (30 fps). Use `?debug` to inspect the results.
- A 30 fps Safari Low Power Mode cap alone should not coarsen an idle grid.
- Emulate `prefers-reduced-motion: reduce` and verify a still frame and play button.
