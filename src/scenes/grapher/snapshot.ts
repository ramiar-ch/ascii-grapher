import { parseHex, swatches, type CurveColor } from '../../core/theme';
import { MAX_HALF_WIDTH, MIN_HALF_WIDTH, type Camera } from '../../math/view';
import type { GrapherScene } from './index';
import { GrapherState } from './state';

interface Playback {
  time: number;
  playing: boolean;
}

export interface RestoredGraph extends Playback {
  state: GrapherState;
  camera: Camera;
}

export function serializeGraph(scene: GrapherScene, { time, playing }: Playback): string {
  const { state, camera } = scene;
  return JSON.stringify({
    version: 2,
    expressions: state.expressions.map(({ source, curve, error, color, range }) => ({
      source: curve?.source ?? '',
      // Keep the editable text as well as the last valid curve during a failed edit.
      draft: error ? source : undefined,
      color,
      range,
    })),
    selected: state.expressions.findIndex(({ id }) => id === state.selectedId),
    sliders: state.sliders.map(({ name, value, min, max, step, animate, direction }) =>
      ({ name, value, min, max, step, animate, direction })),
    camera,
    time,
    playing,
  });
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid graph data');
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isColor(value: unknown): value is CurveColor {
  return typeof value === 'string' &&
    (swatches.some((color) => color === value) || parseHex(value) === value.toUpperCase());
}

// Version 1 links carried the theme. Any former name is accepted and ignored.
const legacyThemes = ['paper', 'terminal', 'amber', 'high-contrast'];

function isSource(value: unknown): value is string {
  // The expression editor is a single-line input; it would silently strip newlines.
  return typeof value === 'string' && !/[\r\n]/.test(value);
}

// Recompile into an independent model. A bad field must never leave half a
// graph (or sliders from the previous graph) in the running scene.
function readGraph(data: Record<string, unknown>, hasTheme: boolean): RestoredGraph {
  const { expressions, sliders, selected, camera, theme, time, playing } = data;
  check(finite(time) && time >= 0 && typeof playing === 'boolean');
  if (hasTheme) check(typeof theme === 'string' && legacyThemes.includes(theme));
  check(record(camera));
  const { cx, cy, halfWidth } = camera;
  check(finite(cx) && finite(cy) && finite(halfWidth));
  check(halfWidth >= MIN_HALF_WIDTH && halfWidth <= MAX_HALF_WIDTH);
  check(cx - halfWidth < cx + halfWidth && cy - halfWidth < cy + halfWidth);
  check(Array.isArray(expressions) && Array.isArray(sliders));
  check(finite(selected) && Number.isInteger(selected));
  check(expressions.length === 0 ? selected === -1 : selected >= 0 && selected < expressions.length);

  const state = new GrapherState();
  for (const item of expressions) {
    check(record(item));
    const { source, draft, color, range } = item;
    check(isSource(source) && isColor(color));
    check(Array.isArray(range) && range.length === 2 && finite(range[0]) && finite(range[1]));
    const expression = state.add(source);
    check(!expression.error && expression.source === source && state.setRange(expression.id, range[0], range[1]));
    expression.color = color;
    if (draft !== undefined) {
      check(isSource(draft) && !state.setSource(expression.id, draft));
    }
  }
  state.selectedId = state.expressions[selected]?.id;
  check(sliders.length === state.sliders.length);
  for (const [i, slider] of state.sliders.entries()) {
    const item: unknown = sliders[i];
    check(record(item) && item.name === slider.name);
    const { value, min, max, step, animate, direction } = item;
    check(finite(value) && finite(min) && finite(max) && finite(step));
    check(value >= min && value <= max && Number.isFinite(max - min));
    check(typeof animate === 'boolean' && (direction === 1 || direction === -1));
    check(state.setSlider(slider.name, { value, min, max, step, animate }));
    slider.direction = direction;
  }
  return { state, camera: { cx, cy, halfWidth }, time, playing };
}

export function deserializeGraph(json: string): RestoredGraph {
  const data: unknown = JSON.parse(json);
  check(record(data));
  switch (data.version) {
    case 1: return readGraph(data, true);
    case 2: return readGraph(data, false);
    default: throw new Error('Unsupported graph version');
  }
}

export function graphHash(json: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(json)) binary += String.fromCharCode(byte);
  return '#s=' + btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function readGraphHash(hash: string): RestoredGraph {
  check(/^#s=[\w-]+$/.test(hash));
  const binary = atob(hash.slice(3).replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  check(graphHash(json) === hash);
  return deserializeGraph(json);
}
