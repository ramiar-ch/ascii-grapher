import './style.css';
import { AdaptiveQuality, baseColumns } from './core/adaptive';
import { Grid } from './core/grid';
import { Loop } from './core/loop';
import { SceneRunner } from './core/runner';
import { parseTheme, theme, type ThemeName } from './core/theme';
import { CanvasRenderer } from './render/canvas-renderer';
import type { GridLayout } from './render/renderer';
import { createGrapherScene, isGrapherScene } from './scenes/grapher';
import { graphHash, readGraphHash, serializeGraph, type RestoredGraph } from './scenes/grapher/snapshot';
import { GrapherState } from './scenes/grapher/state';
import { labelGrapher } from './ui/a11y';
import { mountGrapherPanel } from './ui/grapher-panel';
import { attachKeyboard, moveView } from './ui/keyboard';
import { attachPointer } from './ui/pointer';
import { mountPlayOverlay, watchReducedMotion } from './ui/reduced-motion';

function boot(host: HTMLElement): void {
  const canvas = document.createElement('canvas');
  canvas.className = 'stage pannable';
  host.append(canvas);

  const runner = new SceneRunner([createGrapherScene]);
  runner.select(0);
  const scene = runner.scene;
  if (!scene || !isGrapherScene(scene)) throw new Error('Could not initialise the grapher');

  const renderer = new CanvasRenderer(canvas);
  const grid = new Grid(0, 0);
  if (import.meta.env.MODE === 'test') {
    Object.defineProperty(canvas, 'readGrid', { value: () => grid.toString() });
  }
  const query = new URLSearchParams(location.search);
  const debug = query.has('debug');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const fullApp = host.matches('main.grapher');
  const capture = () => serializeGraph(scene, runner);
  const replaceUrl = (url: URL): void => {
    if (!fullApp) return;
    try {
      history.replaceState(history.state, '', url);
    } catch {
      // Some embedded browsers restrict history. The link is still copyable.
    }
  };
  const link = (): string => {
    const url = new URL(fullApp ? location.href : import.meta.env.BASE_URL, location.href);
    url.hash = graphHash(capture());
    replaceUrl(url);
    return url.href;
  };
  const applyTheme = (name: ThemeName): void => {
    scene.state.theme = name;
    host.dataset.theme = name;
    renderer.setTheme(name);
  };
  const followSystem = () => applyTheme(dark.matches ? 'terminal' : 'paper');
  const initialTheme = (): void => {
    const requested = parseTheme(new URLSearchParams(location.search).get('theme'));
    if (requested) applyTheme(requested);
    else {
      followSystem();
      dark.addEventListener('change', followSystem);
    }
  };
  const chooseTheme = (name: ThemeName, origin: 'picker' | 'save' | 'link' = 'picker'): void => {
    dark.removeEventListener('change', followSystem);
    applyTheme(name);
    if (fullApp && origin !== 'link') {
      const url = new URL(location.href);
      url.searchParams.set('theme', name);
      if (origin === 'save') url.hash = '';
      else if (url.hash.startsWith('#s=')) url.hash = graphHash(capture());
      replaceUrl(url);
    }
  };
  initialTheme();
  const targetFps = matchMedia('(pointer: coarse)').matches ? 30 : 60;
  const adaptive = new AdaptiveQuality({ targetFps });
  let needsResize = false;
  let layout: GridLayout;

  const resize = (): void => {
    layout = renderer.resize(adaptive.columns(baseColumns(canvas.clientWidth)));
    grid.resize(layout.cols, layout.rows);
    grid.cellAspect = layout.cellHeight / layout.cellWidth;
    needsResize = false;
  };
  resize();
  labelGrapher(canvas, scene);
  attachPointer(canvas, scene, () => layout);

  const setPlaying = (playing: boolean): void => {
    if (playing) runner.play();
    else runner.pause();
    panel.setPlaying(playing);
    overlay.update(reducedMotion() && !playing);
  };
  const restore = (graph: RestoredGraph, origin: 'save' | 'link' = 'save'): void => {
    scene.restore(graph.state, graph.camera);
    runner.time = graph.time;
    scene.update(graph.time, 0);
    chooseTheme(graph.state.theme, origin);
    setPlaying(graph.playing && !reducedMotion());
    panel.sync();
  };
  const panel = mountGrapherPanel(host, scene, () => setPlaying(!runner.playing), chooseTheme, {
    capture, link, load: restore,
  }, {
    move: (action) => moveView(action, false, layout.cols, layout.rows, scene),
    resize() {
      // A sheet snap changes the visible grid immediately, before the next
      // ResizeObserver callback. Keep pointer coordinates in the new view.
      resize();
      runner.draw(grid);
      renderer.draw(grid);
    },
  });
  attachKeyboard(host, scene, () => layout, panel.run);
  const overlay = mountPlayOverlay(host, () => setPlaying(true));
  const reducedMotion = watchReducedMotion((reduced) => setPlaying(!reduced));
  setPlaying(!reducedMotion());

  if (fullApp) {
    const openLink = (): void => {
      let graph: RestoredGraph | undefined;
      if (location.hash) {
        try {
          graph = readGraphHash(location.hash);
        } catch {
          // Fall back to a fresh graph, not any previous or partially decoded state.
        }
      }
      if (graph) return restore(graph, 'link');
      scene.restore(new GrapherState());
      scene.init();
      runner.time = 0;
      scene.update(0, 0);
      initialTheme();
      setPlaying(!reducedMotion());
      panel.sync();
      if (location.hash) panel.showLinkError();
    };
    if (location.hash) openLink();
    window.addEventListener('hashchange', openLink);
  }

  const loop = new Loop(
    ({ dt, fps, workMs }) => {
      if (adaptive.sample(fps, workMs, dt) || needsResize) resize();
      runner.advance(dt);
      panel.sync();
      grid.clear();
      runner.draw(grid);
      if (debug) {
        const text = `${fps.toFixed(0)} fps · ${workMs.toFixed(1)} ms · ${grid.width}×${grid.height}`;
        grid.text(Math.max(0, Math.floor((grid.width - text.length) / 2)), grid.height - 1, text, 'grid');
      }
      renderer.draw(grid);
    },
    {
      request: (callback) => requestAnimationFrame(callback),
      cancel: (id) => cancelAnimationFrame(id),
    },
  );

  const invalidate = (): void => {
    needsResize = true;
  };
  new ResizeObserver(invalidate).observe(canvas);
  window.visualViewport?.addEventListener('resize', invalidate);
  document.fonts.load(`16px ${theme.fonts.canvas}`).then(invalidate, invalidate);

  const schedule = (): void => {
    if (document.hidden) {
      loop.stop();
    } else {
      adaptive.reset();
      loop.start();
    }
  };
  document.addEventListener('visibilitychange', schedule);
  schedule();
}

document.querySelectorAll<HTMLElement>('.grapher').forEach(boot);
