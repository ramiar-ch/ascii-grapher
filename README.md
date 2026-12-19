# ASCII Grapher

Plot and animate equations in text characters with a browser-based TypeScript engine and no runtime dependencies.

**[Open the grapher](https://ramiar-ch.github.io/ascii-grapher/)** · [Try the embed](https://ramiar-ch.github.io/ascii-grapher/?embed=1) · [How it works](#how-it-works) · [Run locally](#run-locally)

[![CI](https://github.com/ramiar-ch/ascii-grapher/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ramiar-ch/ascii-grapher/actions/workflows/ci.yml)

[![Two interlocking polar roses in green and blue, with an orange circle and its radius slider in the Terminal theme](docs/images/roses.png)][roses]

**[Open this graph][roses]** and drag `a` from `1` to `2.8`. The circle grows until it touches the tips of the outer petals. The link contains the equations, colours, slider and camera, so you can edit the graph without an account or a backend.

## What you can plot

| Form | Try this | What to look for |
| --- | --- | --- |
| Explicit | `y = a*sin(b*x - t)` | Change the amplitude with `a` and the frequency with `b`. |
| Parametric | `(3cos(s), 2sin(s))` | Set the upper bound of `s` to `pi` to draw half an ellipse. |
| Polar | `r = 2cos(3theta)` | Change `3` to `4` to go from three petals to eight. |
| Implicit | `x^2 + y^2 = 4 + sin(t)` | Watch the circle expand and contract without solving for `y`. |

- **Explore multiple curves.** Add expressions, assign colours and switch between Paper, Terminal, Amber and High Contrast. A diamond marks the selected curve.
- **Edit while the graph runs.** `t` is elapsed time in seconds. Free parameters become sliders with editable ranges, steps and animation. If an edit fails, the offending token is highlighted and the last valid curve stays visible, labelled stale.
- **Save or share.** Named saves stay in this browser. **Copy link** encodes a versioned snapshot in the URL fragment (`#s=...`). Pause first to share a particular frame. Anyone with the link can read the snapshot, including unfinished edits.
- **Use touch or keyboard.** Drag to pan, pinch or scroll to zoom, and swipe the mobile panel between three heights. With reduced motion enabled, the graph starts paused.

## How it works

The engine decides **which character belongs in each cell** before it draws anything on the canvas.

```mermaid
flowchart TD
    A["Equation text"] --> B["Lexer + parser"]
    B --> C["Compiled TypeScript closures"]
    C -->|Explicit, parametric, polar| D["Adaptive curve sampling"]
    C -->|Implicit| E["Marching squares"]
    D --> F["4 x 4 coverage per cell"]
    E --> F
    F --> G["Character ramp + curve colour"]
    G --> H["Compare with the previous grid"]
    H --> I["Copy changed glyphs from the atlas to canvas"]
```

1. **Parse once per edit.** The [lexer](src/math/lexer.ts) and [parser](src/math/parser.ts) recognise the equation form and build a syntax tree. The [compiler](src/math/compile.ts) turns it into closures. Moving a slider changes a numeric slot rather than reparsing the equation.
2. **Find the curve.** The [sampler](src/math/plot.ts) subdivides long segments in screen space. For an implicit equation, [marching squares](src/math/marching-squares.ts) instead traces where `left - right = 0`, keeping only two sample rows at a time. A sign change must approach zero, which helps avoid drawing across poles.
3. **Turn coverage into text.** Each character cell has 16 sample points. A line grazing the cell might produce `.`, while a stroke covering most of it produces `#` or `@`.
4. **Paint the difference.** The [renderer](src/render/canvas-renderer.ts) caches glyphs by character and colour. A [frame diff](src/render/frame-diff.ts) skips unchanged cells. [Adaptive quality](src/core/adaptive.ts) reduces grid density when rendering work consistently exceeds the frame budget.

## Keyboard shortcuts

In the full app, press `?` for help. Shortcuts pause while you type in a field.

| Key | Action |
| --- | --- |
| Arrow keys | Pan; hold `Shift` for larger steps |
| `+` / `-` | Zoom in / out |
| `0` | Reset the view |
| `N` | Add an expression |
| `Space` | Play or pause time |
| `T` | Cycle themes |
| `S` | Focus the save name; press `Enter` to save |
| `L` | Copy a shareable link |
| `?` / `Esc` | Show shortcuts / close help or leave a field |

## Embed a graph

[![Embedded red sine wave in the Paper theme with a single equation field and four examples](docs/images/wave.png)](https://ramiar-ch.github.io/ascii-grapher/?embed=1&theme=paper&example=animated)
<!-- GIF placeholder: replace docs/images/wave.png above with docs/images/wave.gif after recording. -->

```html
<iframe
  title="Interactive ASCII graph"
  src="https://ramiar-ch.github.io/ascii-grapher/?embed=1&amp;theme=paper&amp;example=animated"
  style="width: 100%; height: 420px; border: 0"
></iframe>
```

Set `example` to `explicit`, `polar`, `implicit` or `animated` (default). Set `theme` to `paper`, `terminal`, `amber` or `high-contrast`, or omit it to follow the system. The layout supports widths from 320 to 1200 px.

Wheel and one-finger scrolling stay with the page until a click or tap activates the graph. Pinch zoom works before activation. Choose **Done** or press `Esc` to release the graph. **Open full app** carries the current state into a new tab.

### Parent messages

Messaging is optional. Only the direct parent at `https://ramiar-ch.github.io` or `http://localhost` on any port can control the hosted embed. To allow a custom domain in your own build, set `CUSTOM_PARENT_ORIGIN` to the exact HTTPS origin in [embed-messages.ts](src/ui/embed-messages.ts).

| Direction | Message object | Effect |
| --- | --- | --- |
| Graph to parent | `{ type: 'grapher:ready' }` | Controls are ready. |
| Parent to graph | `{ type: 'grapher:pause' }` | Suspend animation callbacks. |
| Parent to graph | `{ type: 'grapher:resume' }` | Lift the suspension without overriding a local pause. |
| Parent to graph | `{ type: 'grapher:theme', name: 'amber' }` | Apply a theme without resetting the graph. |

Register the listener before loading the iframe. Check both `event.source` and `event.origin`, and send to the exact target origin:

```js
const frame = document.createElement('iframe');
frame.title = 'Interactive ASCII graph';
frame.style.cssText = 'width: 100%; height: 420px; border: 0';
const url = new URL('https://ramiar-ch.github.io/ascii-grapher/?embed=1');
window.addEventListener('message', (event) => {
  if (event.source !== frame.contentWindow || event.origin !== url.origin) return;
  if (event.data?.type === 'grapher:ready') {
    frame.contentWindow.postMessage({ type: 'grapher:theme', name: 'amber' }, url.origin);
  }
});
frame.src = url.href;
document.body.append(frame);
```

## Run locally

The app uses strict TypeScript, plain DOM controls, Canvas 2D and Vite. Development and tests use Node.js 24, npm, ESLint, Vitest, happy-dom, Playwright and axe.

```sh
git clone https://github.com/ramiar-ch/ascii-grapher.git
cd ascii-grapher
nvm use
npm ci
npm run dev
```

Open [the app](http://localhost:5173/ascii-grapher/), [the FPS and grid readout](http://localhost:5173/ascii-grapher/?debug) or [the scrolling iframe fixture](http://localhost:5173/ascii-grapher/tests/fixtures/embed-host.html). Use `localhost`, not `127.0.0.1`, for the fixture's parent controls.

### Test and deploy

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
```

Playwright starts its own test preview on port 4173. It covers Chromium, Firefox, WebKit and emulated iPhone and Pixel devices. `npm run test:a11y` runs the dedicated axe suite. Canvas screenshot comparisons run only on Linux CI to avoid platform font differences.

For GitHub Pages, select **Settings → Pages → Source → GitHub Actions**. On a push to `main`, [CI](.github/workflows/ci.yml) publishes `dist/` only after all checks pass, then runs Chromium against the live app and embed. PRs and manual snapshot refreshes never deploy. The test fixtures and grid reader stay out of `dist/`.

<details>
<summary>Reproduce the screenshots or record a looping GIF</summary>

After the production build and browser install, start the preview in one terminal:

```sh
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In a second terminal at the repository root, run `node scripts/smoke.mjs` to check the preview. Run `node scripts/screenshots.mjs` to refresh both PNGs, or use `--record` to also capture the wave. With the optional FFmpeg command-line tool installed, trim the recording to one period:

```sh
node scripts/screenshots.mjs --record
ffmpeg -ss 2 -t 6.28 -i test-results/wave.webm \
  -vf 'fps=15,split[a][b];[a]palettegen[p];[b][p]paletteuse' \
  -loop 0 docs/images/wave.gif
```

Change the embed image path from `docs/images/wave.png` to `docs/images/wave.gif` and review the loop. Stop the preview before running the browser tests again.

</details>

## Licence

[MIT](LICENSE) · Ramiar Chowdhury. The self-hosted [JetBrains Mono](public/fonts/OFL-JetBrainsMono.txt) and [Source Serif 4](public/fonts/OFL-SourceSerif4.txt) fonts use the SIL Open Font License.

[roses]: https://ramiar-ch.github.io/ascii-grapher/#s=eyJ2ZXJzaW9uIjoxLCJleHByZXNzaW9ucyI6W3sic291cmNlIjoiciA9IDIuOGNvcyg0dGhldGEpIiwiY29sb3IiOiJhY2NlbnQiLCJyYW5nZSI6WzAsNi4yODMxODUzMDcxNzk1ODZdfSx7InNvdXJjZSI6InIgPSAyLjFzaW4oNHRoZXRhKSIsImNvbG9yIjoiYmx1ZSIsInJhbmdlIjpbMCw2LjI4MzE4NTMwNzE3OTU4Nl19LHsic291cmNlIjoieF4yICsgeV4yID0gYV4yIiwiY29sb3IiOiJjb3BwZXIiLCJyYW5nZSI6WzAsNi4yODMxODUzMDcxNzk1ODZdfV0sInNlbGVjdGVkIjoyLCJzbGlkZXJzIjpbeyJuYW1lIjoiYSIsInZhbHVlIjoxLCJtaW4iOi0xMCwibWF4IjoxMCwic3RlcCI6MC4xLCJhbmltYXRlIjpmYWxzZSwiZGlyZWN0aW9uIjoxfV0sImNhbWVyYSI6eyJjeCI6LTEuOTc2MTYzMTIwODA2NDgyNSwiY3kiOjAsImhhbGZXaWR0aCI6Ni4yODMxODUzMDcxNzk1ODZ9LCJ0aGVtZSI6InRlcm1pbmFsIiwidGltZSI6MCwicGxheWluZyI6ZmFsc2V9
