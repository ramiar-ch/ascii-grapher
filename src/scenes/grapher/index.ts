import type { Grid } from '../../core/grid';
import { drawAxes, drawTickLabels, PlotContext, plotCurve } from '../../math/plot';
import { defaultCamera, fitCamera, pan, viewOf, zoom, type Camera, type Viewport } from '../../math/view';
import type { Scene } from '../scene';
import { applyPreset, type Preset } from './preset';
import { GrapherState } from './state';

export const GRAPHER_ID = 'grapher';
export const INITIAL_EXPRESSION = 'y = a*sin(b*x - t)';
const DEFAULT_GRAPH: Preset = { expressions: [{ source: INITIAL_EXPRESSION }] };

export interface GrapherScene extends Scene {
  readonly state: GrapherState;
  readonly camera: Camera;
  restore(state: GrapherState, camera?: Camera): void;
  pan(dxCells: number, dyCells: number): void;
  zoom(factor: number, cellX: number, cellY: number): void;
  resetView(): void;
}

export function isGrapherScene(scene: Scene): scene is GrapherScene {
  return 'state' in scene && scene.state instanceof GrapherState;
}

export function displayExpression(source: string): string {
  return source.replaceAll('theta', 'θ').replaceAll('-', '−');
}

function fitLabel(text: string, width: number): string {
  const chars = [...text];
  return chars.length <= width ? text : chars.slice(0, Math.max(0, width - 1)).join('') + '…';
}

export function createGrapherScene(preset: Preset = DEFAULT_GRAPH): GrapherScene {
  let state = new GrapherState();
  const context = new PlotContext();
  let camera: Camera | undefined;
  let viewport: Viewport = { width: 0, height: 0, cellAspect: 2 };
  let time = 0;

  const home = (): Camera => (preset.view ? fitCamera(preset.view, viewport) : defaultCamera(viewport));
  const current = (): Camera => (camera ??= home());

  return {
    id: GRAPHER_ID,
    title: 'ASCII Grapher',
    description:
      'Type explicit, parametric, polar or implicit equations to plot them in text characters, with a slider for each parameter.',
    get state() { return state; },
    get camera() { return { ...current() }; },
    restore(next, view) {
      state = next;
      camera = view;
    },
    init() {
      if (state.expressions.length === 0) applyPreset(state, preset);
    },
    update(t, dt) {
      time = t;
      state.advance(dt);
    },
    draw(grid: Grid) {
      if (grid.width === 0 || grid.height === 0) return;
      viewport = { width: grid.width, height: grid.height, cellAspect: grid.cellAspect };
      const view = viewOf(current(), viewport);
      drawAxes(grid, view);
      const selected = state.selected;
      for (const { id, curve, range, color } of state.expressions) {
        if (curve && id !== selected?.id) plotCurve(grid, curve, time, view, { context, range, color });
      }
      if (selected?.curve) {
        plotCurve(grid, selected.curve, time, view, {
          context, range: selected.range, color: selected.color, style: 'accent',
        });
      }
      drawTickLabels(grid, view);
      if (selected?.curve) {
        const text = fitLabel(displayExpression(selected.curve.source), grid.width - 4);
        grid.text(grid.width - [...text].length - 2, grid.height - 2, text, 'grid');
      }
    },
    pan(dxCells, dyCells) {
      if (viewport.width > 0) camera = pan(current(), viewport, dxCells, dyCells);
    },
    zoom(factor, cellX, cellY) {
      if (viewport.width > 0) camera = zoom(current(), viewport, factor, cellX, cellY);
    },
    resetView() {
      camera = undefined;
    },
    dispose() {
      camera = undefined;
    },
  };
}
