import { swatches, type CurveColor, type ThemeName } from '../../core/theme';
import { compile, DEFAULT_PARAM_VALUE, type Curve } from '../../math/compile';
import type { ExpressionError } from '../../math/lexer';
import { DEFAULT_RANGE } from '../../math/plot';

export interface Slider {
  readonly name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  animate: boolean;
  direction: 1 | -1;
}

export type SliderPatch = Partial<Pick<Slider, 'value' | 'min' | 'max' | 'step' | 'animate'>>;

export interface Expression {
  readonly id: number;
  color: CurveColor;
  source: string;
  curve: Curve | undefined;
  error: ExpressionError | undefined;
  range: [number, number];
}

export const SLIDER_DEFAULTS = { value: DEFAULT_PARAM_VALUE, min: -10, max: 10, step: 0.1 } as const;
export const SWEEP_SECONDS = 8;

export class GrapherState {
  readonly expressions: Expression[] = [];
  theme: ThemeName = 'paper';
  sliders: Slider[] = [];
  selectedId: number | undefined;

  private readonly known = new Map<string, Slider>();
  private nextId = 1;

  get selected(): Expression | undefined {
    return this.expressions.find((expression) => expression.id === this.selectedId);
  }

  add(source = ''): Expression {
    const unused = swatches.find((color) => !this.expressions.some((item) => item.color === color));
    const expression: Expression = {
      color: unused ?? swatches[this.expressions.length % swatches.length]!,
      id: this.nextId++,
      source: '',
      curve: undefined,
      error: undefined,
      range: [DEFAULT_RANGE[0], DEFAULT_RANGE[1]],
    };
    this.expressions.push(expression);
    this.selectedId ??= expression.id;
    if (source.trim() !== '') this.setSource(expression.id, source);
    return expression;
  }

  remove(id: number): void {
    const index = this.expressions.findIndex((expression) => expression.id === id);
    if (index < 0) return;
    this.expressions.splice(index, 1);
    if (this.selectedId === id) {
      this.selectedId = (this.expressions[index] ?? this.expressions[index - 1])?.id;
    }
    this.syncSliders();
  }

  select(id: number): void {
    if (this.expressions.some((expression) => expression.id === id)) this.selectedId = id;
  }

  setSource(id: number, source: string): boolean {
    const expression = this.expressions.find((candidate) => candidate.id === id);
    if (!expression) return false;
    expression.source = source;
    const result = compile(source);
    if (!result.ok) {
      expression.error = result.error;
      return false;
    }
    expression.curve = result.curve;
    expression.error = undefined;
    this.syncSliders();
    return true;
  }

  setRange(id: number, min: number, max: number): boolean {
    const expression = this.expressions.find((candidate) => candidate.id === id);
    if (!expression || !Number.isFinite(min) || !Number.isFinite(max) || !(min < max)) return false;
    expression.range = [min, max];
    return true;
  }

  setSlider(name: string, patch: SliderPatch): boolean {
    const slider = this.known.get(name);
    if (!slider) return false;
    const next = { ...slider, ...patch };
    const valid =
      [next.value, next.min, next.max, next.step].every(Number.isFinite) &&
      next.min < next.max &&
      next.step > 0;
    if (!valid) return false;
    Object.assign(slider, next, { value: Math.min(next.max, Math.max(next.min, next.value)) });
    this.applySlider(slider);
    return true;
  }

  advance(dt: number): boolean {
    let moved = false;
    for (const slider of this.sliders) {
      if (!slider.animate || !(dt > 0)) continue;
      const span = slider.max - slider.min;
      let value = slider.value + slider.direction * (span / SWEEP_SECONDS) * dt;
      if (value >= slider.max) {
        value = slider.max - (value - slider.max);
        slider.direction = -1;
      } else if (value <= slider.min) {
        value = slider.min + (slider.min - value);
        slider.direction = 1;
      }
      slider.value = Math.min(slider.max, Math.max(slider.min, value));
      this.applySlider(slider);
      moved = true;
    }
    return moved;
  }

  private applySlider(slider: Slider): void {
    for (const { curve } of this.expressions) curve?.setParam(slider.name, slider.value);
  }

  private syncSliders(): void {
    const names: string[] = [];
    for (const { curve } of this.expressions) {
      for (const name of curve?.params ?? []) if (!names.includes(name)) names.push(name);
    }
    this.sliders = names.map((name) => {
      let slider = this.known.get(name);
      if (!slider) {
        slider = { name, ...SLIDER_DEFAULTS, animate: false, direction: 1 };
        this.known.set(name, slider);
      }
      this.applySlider(slider);
      return slider;
    });
  }
}
