# ASCII Grapher

Extract the interactive ASCII grapher from `ramiar-ch/portfolio` into a
standalone app. A visitor should be able to type an equation, see it drawn in
characters, explore it with sliders and time, and share the result. Ship a
smaller version for embedding in another page.

## Working agreement

- Source: `/Users/ramiar/Projects/portfolio`, read-only. Never change it.
  Target: `/Users/ramiar/Projects/ascii-grapher`, with SSH origin
  `git@github.com:ramiar-ch/ascii-grapher.git`.
- Start fresh: no copied `.git`, subtree or scaffolding commit. Show this
  spec to the owner before committing. The first commit is the finished Phase 0.
- Work on `phase-N`, one phase at a time. At the end, report the changes,
  lint, typecheck, unit, end-to-end and build results, and give the owner
  a concrete browser checklist. Stop until the owner replies `next`.
- All checks must pass. In Phase 0 exercise the running app end to end in a
  browser; Phase 1 adds the permanent Playwright suite and CI browser jobs.
  Never skip, delete or weaken a test to get a pass.
- Use the owner's Git identity only. No bot collaborators, co-authors or
  tool attribution in code, commits or pull requests.

## Constraints

- Node 24 (`.nvmrc`), npm, Vite with `base: '/ascii-grapher/'`, TypeScript
  with the portfolio's strict flags, including `strict`, `noUncheckedIndexedAccess`,
  `verbatimModuleSyntax` and `allowImportingTsExtensions`. Plain DOM, flat
  ESLint config and Vitest.
- No runtime dependencies or UI frameworks. Keep the portfolio build/test
  toolchain without figlet. The only approved additional devDependencies are
  `@playwright/test`, `happy-dom` and `@axe-core/playwright`. Ask before
  adding anything else.
- Use the hand-written lexer and parser and compile to closures. Never use
  math.js, `eval` or `new Function`. Keep maths independent of the DOM and
  draw into a character grid, not directly onto the canvas.
- Self-host JetBrains Mono as WOFF2 with its font licence. Since Phase 8 it
  is the only typeface. Inject CSS custom properties at `/*theme:variables*/`
  in `index.html` using Vite and the shared theme tokens.
- Out of scope: 3D surfaces, inequalities or shaded regions, slope-based
  line characters, preset or showcase animations, and portfolio changes.

## Phase 0 - Standalone extraction

Copy `src/core/`, `src/render/`, `src/math/`, `src/scenes/scene.ts`,
`src/scenes/grapher/{index,state,preset}.ts`, the grapher panel and its CSS,
pointer and keyboard controls, the grapher parts of `a11y.ts`, grab/drag
cursors and fonts. Remove sequence playback (`SequencePlayer`, `sequenceStep`)
and keep only data loading useful for example graphs.

Boot one full-screen grapher from `src/main.ts`. Preserve the portfolio's
initial `y = a*sin(b*x - t)`, explicit, parametric and polar curves, editable
sliders, time, pan/zoom/reset, keyboard controls and reduced-motion behaviour.
Remove the scene menu offsets. Do not bring over the registry, scene switching,
presets, showcases, banner, content, content panel or figlet.

Bring over `lexer`, `parser`, `compile`, `forms`, `helpers`, `grapher-state`,
`grapher-scene`, `keyboard`, `theme`, `plot`, `view`, `grid`, `frame-diff`,
`loop`, `adaptive` and `runner` tests/support. Exercise standalone startup
instead of importing the portfolio registry.

Add an MIT licence (2026, Ramiar Chowdhury), `.gitignore`, `AGENTS.md` and
this spec. On pushes and pull requests run `npm ci`, `npm run lint`,
`npm run typecheck`, `npm test`, then `npm run build`. No deployment yet.
Done when `npm run dev` serves the working grapher at `/ascii-grapher/`
with portfolio behaviour and all copied tests passing.

## Phase 1 - Hardening and test infrastructure

- Make plot coverage and scratch storage instance-local. Verify two graphers
  can render on one page. Scope `grapher-body`, `expression-error-N` and
  `slider-<name>` IDs and their references per panel.
- Read and write `expression.range` for s and theta instead of hard-coding
  0 and 2pi. Move the Source Serif face to the global stylesheet. Finalise
  the standalone panel layout and remove its provisional status.
- Test panel, pointer and keyboard wiring with Vitest and happy-dom. Run
  Playwright against `vite preview` on Chromium, Firefox, WebKit, emulated
  iPhone and Pixel. Include accessibility checks with `@axe-core/playwright`.
- Expose the character grid as text only in test/debug builds for drawing
  assertions. Generate and compare canvas screenshot baselines only on Linux
  in CI. Add end-to-end and accessibility checks to CI and upload the
  Playwright report on failure.

## Phase 2 - Implicit equations

Recognise equations in x and y that are not explicit, parametric or polar
as `implicit`. Evaluate `F(x,y) = lhs - rhs` and draw its zero contour.
Examples: `x^2 + y^2 = 9`, `sin(x*y) = 0.5`, `x^3 + y^3 = 3xy`.

### Form detection

1. A complete pair `(f(s), g(s))` is parametric. Commas inside function
   calls do not split the pair. Other expressions without `=` are explicit
   functions of x; a bare `x + y` is not shorthand for an equation.
2. A single `r` followed by `=` selects polar, with `theta` or `θ` as the
   angle. Invalid polar input such as `r = x + y` stays an error.
3. A single `y` followed by `=` and a right side independent of y is
   explicit, including `y = x^2` and `y = 3`.
4. Other equations with both x and y across the two sides are implicit.
   This includes `x = y^2`, `x^2 = y`, `y = x + y^2` and `9 = x^2 + y^2`.
   Do not rearrange or solve for y; subtract the complete right side from
   the complete left side. The parameter-range controls apply only to
   parametric and polar forms.
5. Equations require exactly one top-level `=` and two nonempty scalar
   sides. Keep rejecting unsupported single-coordinate or parameter-only
   forms such as `x = 3`, `y = y + 1` and `a = 2`, and misplaced reserved
   names such as `s`, `r` or `theta` in an implicit equation.

Every form permits time `t` in seconds and single-letter slider parameters.
Collect parameters in first-appearance order, once per name across both sides.

Use marching squares on a finer sample grid, reusing 4x4 coverage subsampling.
Reject sign changes across discontinuities so asymptotes do not produce
false lines. Support sliders and `t`. Sustain at least 30 fps full-screen on
desktop with three animated implicit curves; adaptive coarsening is allowed.

## Phase 3 - Colours and themes

Give each curve eight readable swatches and a custom hex input. Identify
the selected curve by more than colour. Offer Paper (light), Terminal (green)
and Amber, in that order. Add a panel switcher and `?theme=<name>`.
Check all UI text for at least 4.5:1 contrast with axe.

Theme URLs use `?theme=paper`, `?theme=terminal` or `?theme=amber`. Theme
choice and storage follow the Phase 8 rules. Swatches track the theme; custom `#RGB` and `#RRGGBB` values keep their
exact colour. Warn about low contrast without changing a custom choice.
The diamond in the list marks the selected expression. Canvas labels and
swatches have separate numeric contrast tests because axe cannot read pixels.

## Phase 4 - Saving and sharing

- Version the JSON state: expressions, curve colours, slider values, ranges
  and animation flags, s/theta ranges and camera. Since Phase 8 the state
  excludes the theme.
- A "Copy link" button puts base64url state in `#s=<base64url>`. Opening a
  link restores the graph exactly. Preserve old link versions. On invalid
  or corrupt input, explain the problem and load the default graph.
- Support saving, listing, loading, renaming and deleting named graphs in
  localStorage. Prefix all keys with `ascii-grapher:` because the portfolio
  shares the origin. Catch storage failures and report unavailable or full
  storage without crashing.

Version 1 uses the same JSON for named saves and links. Encode link JSON as
UTF-8, then unpadded base64url. Store expression order, source, colour token
or hex, range, and any unfinished draft alongside its last valid source.
Include the selected index (`-1` for axes only), active sliders including
step and sweep direction, camera centre and half-width, elapsed time and
play state. Version 1 also stored the theme. Version 2 (Phase 8) drops it. A
restored graph keeps the viewer's current theme, and reduced motion starts
playback paused. Keep the v1 reader for older links.

Named saves use `ascii-grapher:save:<name>` in this browser. Confirm replacing
or deleting a save. A damaged save leaves the current graph intact. If the
clipboard is unavailable, show a selectable link for manual copying.

## Phase 5 - Shortcuts, errors and mobile

Keep shortcuts in one map. Do not fire them while typing. Keep arrows to pan,
`+`/`-` to zoom and `0` to reset. Add `N` for a new expression, Space for
play/pause, `T` to cycle theme, `S` to save, `L` to copy a link, `?` to open
shortcut help and Escape to close help or blur. Also provide a help button.

For errors, show plain-English inline feedback, highlight the offending
token (not just a caret) and keep the last valid curve visibly marked stale.

At widths up to 640px or with a coarse pointer, use a collapsed/half/full
bottom sheet, one-finger pan and pinch zoom. Use at least 16px text inputs
and 44px tap targets. Support portrait and landscape and give every desktop
shortcut an on-screen control.

## Phase 6 - Embed mode

`?embed=1` fills frames from 320px to 1200px wide. Show the canvas, one
compact single-line input, three or four example chips covering explicit,
parametric or polar, implicit, and time animation, and "Open full app ↗".
Open the full app in a new tab with current state in the hash. Accept
`?theme=` and `?example=`. Without `?theme=` or a `grapher:theme` message the
embed uses Paper. Omit saves, theme switching and shortcut help.

- Show "click to interact" until canvas activation. Do not intercept wheel
  scrolling before a click or one-finger page scrolling before a tap. Pinch
  zooms the graph.
- Restrict `postMessage` to `https://ramiar-ch.github.io`,
  `http://localhost:*` and a configuration slot for a future custom domain.
  Receive `grapher:pause`, `grapher:resume` and `grapher:theme {name}`;
  send `grapher:ready`.
- Stop the animation loop when paused or hidden. With reduced motion, start
  on a still frame with a play button. Test the iframe in
  `tests/fixtures/embed-host.html`.

## Phase 7 - README and deployment

Write for recruiters first, developers second: a one-line pitch, hero
screenshot or GIF, live link, features, shortcut table, stack, run and test
commands, embed and messaging docs, licence and CI badge. Explain the lexer,
parser, compiled closures, adaptive sampling / marching squares, coverage
ramp and glyph-atlas canvas with a Mermaid diagram. Generate screenshots
with Playwright. Leave a GIF placeholder and exact recording instructions.

Add a Pages job using `upload-pages-artifact` and `deploy-pages` only after
all checks pass. Tell the owner when to enable Pages in repository settings.
Smoke-test `https://ramiar-ch.github.io/ascii-grapher/` and its `?embed=1`
URL after deployment.

## Phase 8 - Themes, storage and type

- Remove High Contrast with no notice. `?theme=high-contrast`, old links,
  saves and `grapher:theme` messages treat it as an unknown name.
- The full app uses `?theme=` for that visit, then the remembered choice,
  then Paper. It ignores the system colour scheme. Picking a theme with the
  switcher or `T` stores it as `ascii-grapher:theme` and leaves the URL
  unchanged. Storage failures fall back to Paper without error.
- Version 2 links and named saves leave out the theme. The v1 reader accepts
  any former theme name, including `high-contrast`, and ignores it. Loading a
  link or save keeps the viewer's theme.
- The embed and other non-full-app hosts use `?theme=`, then
  `grapher:theme`, then Paper. They never read or write the stored theme.
- Drop Source Serif 4 and its licence. All UI text uses JetBrains Mono.

## Phase 9 - Full-height sidebar

Above 640px with a fine pointer, replace the floating panel with a
full-height left sidebar that overlays the full-width canvas. Draw its right
edge as a `║` column. That edge is the resize handle: `col-resize`, accent on
hover or drag, a keyboard-operable `separator`, 280–560px wide, default
376px, stored as `ascii-grapher:sidebar-width`. Collapsing it instantly leaves
a thin `║` rail with a `▸` expand button and `ASCII GRAPHER` written
vertically. Pin Saved graphs and Copy link in a footer, remember its open
state as `ascii-grapher:saves-open`, and scroll the rest with a thin themed
scrollbar. The sidebar background matches the canvas. Smaller or coarse
screens keep the bottom sheet.

## Phase 10 - Control styling

- Title: a three-line `╔═╗ ║ ASCII GRAPHER ║ ╚═╝` box in the accent colour,
  on desktop and the mobile sheet. Desktop sidebar text is 13px. Mobile
  keeps 16px inputs, 44px tap targets and its bar handle.
- Buttons read `[ label ]` with brackets in the text colour. Hover turns them
  accent and keyboard focus fills them inversely. Play/pause reads
  `[ Pause ]` / `[ Play  ]` at a fixed width. Keep `[ Reset view ]` and `[ ? ]`.
- Draw slider tracks as `[=====█-----]` with an accent fill over the real
  range input. Draw Animate checkboxes as `[x]`/`[ ]` over real checkboxes.
  Separate sections with `─` dividers.
- The theme switcher is an accessible `[ Paper ▾ ]` menu button. Shortcut
  help is a boxed `╔══ Keyboard shortcuts ══╗` window with dotted leaders. The
  reduced-motion Play overlay uses a boxed frame. Copy link shows
  `[ Copied ✓ ]` for two seconds and announces it. Hide an empty saves list.
- Keep circular swatches, 1px input boxes, `◆`, `×`, `▸`/`▾`, error styling,
  canvas axes, `·` grid dots and the equation label.

## Phase 11 - Embed styling

Restyle the embed to match: monospace text, `[ ▶ ]`, bracketed example chips
with `[x]` on the selected example, `[ Open full app ↗ ]` at the top right and a
boxed "click to interact" hint.

## Definition of done

The live app works on desktop and mobile with all listed features, the
embed works inside the fixture page, CI is green and the README renders
well on GitHub.
