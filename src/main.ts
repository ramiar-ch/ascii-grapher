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
import { createEmbedScene, mountEmbed } from './ui/embed';
import { connectEmbed } from './ui/embed-messages';
import { mountGrapherPanel } from './ui/grapher-panel';
import { attachKeyboard, moveView } from './ui/keyboard';
import { attachPointer } from './ui/pointer';
import { mountPlayOverlay, watchReducedMotion } from './ui/reduced-motion';

function boot(host: HTMLElement): void {
  const canvas = document.createElement('canvas');
  canvas.className = 'stage pannable';
  host.append(canvas);

  const query = new URLSearchParams(location.search);
  const embedded = host.matches('main.grapher') && query.get('embed') === '1';
  const fullApp = host.matches('main.grapher') && !embedded;
  const runner = new SceneRunner([embedded ? () => createEmbedScene(query.get('example')) : createGrapherScene]);
  runner.select(0);
  const scene = runner.scene;
  if (!scene || !isGrapherScene(scene)) throw new Error('Could not initialise the grapher');

  const renderer = new CanvasRenderer(canvas);
  const grid = new Grid(0, 0);
  if (import.meta.env.MODE === 'test') {
    Object.defineProperty(canvas, 'readGrid', { value: () => grid.toString() });
  }
  const debug = query.has('debug');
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
    redrawStill();
  };
  // Accessing window.localStorage itself can throw in restricted contexts.
  const rememberedTheme = (): ThemeName | undefined => {
    try {
      return parseTheme(window.localStorage.getItem('ascii-grapher:theme'));
    } catch {
      return undefined;
    }
  };
  const initialTheme = (): void => {
    applyTheme(parseTheme(query.get('theme')) ?? (fullApp ? rememberedTheme() : undefined) ?? 'paper');
  };
  const chooseTheme = (name: ThemeName): void => {
    applyTheme(name);
    if (!fullApp) return;
    try {
      window.localStorage.setItem('ascii-grapher:theme', name);
    } catch {
      // Storage may be unavailable; the theme still applies for this visit.
    }
  };
  const targetFps = matchMedia('(pointer: coarse)').matches ? 30 : 60;
  const adaptive = new AdaptiveQuality({ targetFps });
  let needsResize = false;
  let fitFrame = embedded;
  let layout: GridLayout;

  const resize = (): void => {
    layout = renderer.resize(adaptive.columns(baseColumns(canvas.clientWidth)));
    grid.resize(layout.cols, layout.rows);
    grid.cellAspect = layout.cellHeight / layout.cellWidth;
    if (fitFrame) scene.resetView();
    needsResize = false;
  };
  const draw = (): void => {
    if (needsResize) resize();
    grid.clear();
    runner.draw(grid);
    if (debug) {
      const text = `${loop.fps.toFixed(0)} fps · ${loop.workMs.toFixed(1)} ms · ${grid.width}×${grid.height}`;
      grid.text(Math.max(0, Math.floor((grid.width - text.length) / 2)), grid.height - 1, text, 'grid');
    }
    renderer.draw(grid);
  };
  const loop = new Loop(
    ({ dt, fps, workMs }) => {
      if (adaptive.sample(fps, workMs, dt)) needsResize = true;
      runner.advance(dt);
      if (!embedded) panel.sync();
      draw();
    },
    {
      request: (callback) => requestAnimationFrame(callback),
      cancel: (id) => cancelAnimationFrame(id),
    },
  );
  // A paused embed has no animation callbacks. Edits and layout changes
  // still need a single paint at the frozen time.
  const redrawStill = (): void => {
    if (embedded && !runner.playing && !document.hidden) draw();
  };
  const invalidate = (): void => {
    needsResize = true;
    redrawStill();
  };
  const schedule = (): void => {
    if (document.hidden || (embedded && !runner.playing)) {
      loop.stop();
      redrawStill();
    } else {
      adaptive.reset();
      loop.start();
    }
  };
  new ResizeObserver(invalidate).observe(canvas);
  window.visualViewport?.addEventListener('resize', invalidate);
  document.fonts.load(`16px ${theme.fonts.canvas}`).then(invalidate, invalidate);
  document.addEventListener('visibilitychange', schedule);
  initialTheme();
  labelGrapher(canvas, scene, embedded);

  if (embedded) {
    let suspended = false;
    const reducedMotion = watchReducedMotion((reduced) => {
      if (reduced) {
        wantsPlayback = false;
        syncPlayback();
      }
    });
    let wantsPlayback = !reducedMotion();
    const syncPlayback = () => {
      if (wantsPlayback && !suspended) runner.play();
      else runner.pause();
      ui.setPlaying(runner.playing, suspended);
      schedule();
    };
    const view = {
      pan(dx: number, dy: number) {
        fitFrame = false;
        scene.pan(dx, dy);
        redrawStill();
      },
      zoom(factor: number, x: number, y: number) {
        fitFrame = false;
        scene.zoom(factor, x, y);
        redrawStill();
      },
      resetView() {
        fitFrame = true;
        scene.resetView();
        redrawStill();
      },
    };
    const ui = mountEmbed(host, canvas, scene, {
      link, redraw: redrawStill, resetView: view.resetView,
      togglePlay() {
        wantsPlayback = !wantsPlayback;
        syncPlayback();
      },
    });
    attachPointer(canvas, view, () => layout, ui.active);
    attachKeyboard(canvas, view, () => layout);
    resize();
    syncPlayback();
    if (runner.playing && !document.hidden) draw();
    ui.updateLink();
    connectEmbed({
      pause() {
        suspended = true;
        syncPlayback();
      },
      resume() {
        suspended = false;
        syncPlayback();
      },
      theme: chooseTheme,
    });
    return;
  }

  resize();
  attachPointer(canvas, scene, () => layout);

  const setPlaying = (playing: boolean): void => {
    if (playing) runner.play();
    else runner.pause();
    panel.setPlaying(playing);
    overlay.update(reducedMotion() && !playing);
  };
  const restore = (graph: RestoredGraph, origin: 'save' | 'link' = 'save'): void => {
    // Links and saves no longer carry a theme: keep the viewer's choice.
    graph.state.theme = scene.state.theme;
    scene.restore(graph.state, graph.camera);
    runner.time = graph.time;
    scene.update(graph.time, 0);
    if (origin === 'save' && location.hash.startsWith('#s=')) {
      const url = new URL(location.href);
      url.hash = '';
      replaceUrl(url);
    }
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
      draw();
    },
  }, { persist: fullApp });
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
      const fresh = new GrapherState();
      fresh.theme = scene.state.theme;
      scene.restore(fresh);
      scene.init();
      runner.time = 0;
      scene.update(0, 0);
      setPlaying(!reducedMotion());
      panel.sync();
      if (location.hash) panel.showLinkError();
    };
    if (location.hash) openLink();
    window.addEventListener('hashchange', openLink);
  }

  schedule();
}

document.querySelectorAll<HTMLElement>('.grapher').forEach(boot);
