import './style.css';
import { AdaptiveQuality, baseColumns } from './core/adaptive';
import { Grid } from './core/grid';
import { Loop } from './core/loop';
import { SceneRunner } from './core/runner';
import { theme } from './core/theme';
import { CanvasRenderer } from './render/canvas-renderer';
import type { GridLayout } from './render/renderer';
import { createGrapherScene, isGrapherScene } from './scenes/grapher';
import { labelGrapher } from './ui/a11y';
import { mountGrapherPanel } from './ui/grapher-panel';
import { attachKeyboard } from './ui/keyboard';
import { attachPointer } from './ui/pointer';
import { mountPlayOverlay, watchReducedMotion } from './ui/reduced-motion';

function boot(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#stage');
  const ui = document.querySelector<HTMLElement>('#ui');
  if (!canvas || !ui) return;

  const runner = new SceneRunner([createGrapherScene]);
  runner.select(0);
  const scene = runner.scene;
  if (!scene || !isGrapherScene(scene)) throw new Error('Could not initialise the grapher');

  const renderer = new CanvasRenderer(canvas);
  const grid = new Grid(0, 0);
  const debug = new URLSearchParams(location.search).has('debug');
  const targetFps = matchMedia('(pointer: coarse)').matches ? 30 : 60;
  const adaptive = new AdaptiveQuality({ targetFps });
  let needsResize = true;
  let layout: GridLayout;

  const resize = (): void => {
    layout = renderer.resize(adaptive.columns(baseColumns(window.innerWidth)));
    grid.resize(layout.cols, layout.rows);
    grid.cellAspect = layout.cellHeight / layout.cellWidth;
    needsResize = false;
  };
  resize();
  labelGrapher(canvas, scene);
  attachPointer(canvas, scene, () => layout);
  attachKeyboard(canvas, scene, () => layout);

  const setPlaying = (playing: boolean): void => {
    if (playing) runner.play();
    else runner.pause();
    panel.setPlaying(playing);
    overlay.update(reducedMotion() && !playing);
  };
  const panel = mountGrapherPanel(ui, scene, () => setPlaying(!runner.playing));
  const overlay = mountPlayOverlay(ui, () => setPlaying(true));
  const reducedMotion = watchReducedMotion((reduced) => setPlaying(!reduced));
  setPlaying(!reducedMotion());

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
  window.addEventListener('resize', invalidate);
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

boot();
