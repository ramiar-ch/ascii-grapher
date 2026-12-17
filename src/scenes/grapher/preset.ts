import type { View } from '../../math/view';
import type { GrapherState } from './state';

export interface PresetExpression {
  readonly source: string;
  readonly range?: readonly [number, number];
}

export interface PresetSlider {
  readonly name: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly animate?: boolean;
}

export interface Preset {
  readonly expressions: readonly PresetExpression[];
  readonly sliders?: readonly PresetSlider[];
  readonly view?: View;
}

export function applyPreset(state: GrapherState, preset: Preset): void {
  for (const { source, range } of preset.expressions) {
    const { id } = state.add(source);
    if (range) state.setRange(id, range[0], range[1]);
  }
  for (const { name, ...patch } of preset.sliders ?? []) state.setSlider(name, patch);
}
