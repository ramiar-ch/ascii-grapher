import { theme } from './theme';

export function baseColumns(viewWidth: number): number {
  const { phone, desktop } = theme.density;
  const k = (viewWidth - phone.width) / (desktop.width - phone.width);
  const cols = phone.columns + k * (desktop.columns - phone.columns);
  return Math.round(Math.min(desktop.columns, Math.max(phone.columns, cols)));
}

export interface AdaptiveOptions {
  targetFps: number;
  scales?: readonly number[];
  minColumns?: number;
  coarsenAfter?: number;
  refineAfter?: number;
  lowFpsRatio?: number;
  headroomRatio?: number;
  minWorkShare?: number;
}

export class AdaptiveQuality {
  level = 0;

  private readonly targetFps: number;
  private readonly scales: readonly number[];
  private readonly minColumns: number;
  private readonly coarsenAfter: number;
  private readonly baseRefineAfter: number;
  private readonly lowFpsRatio: number;
  private readonly headroomRatio: number;
  private readonly minWorkShare: number;

  private refineAfter: number;
  private slowFor = 0;
  private headroomFor = 0;
  private sinceRefine = Infinity;

  constructor(options: AdaptiveOptions) {
    this.targetFps = options.targetFps;
    this.scales = options.scales ?? [1, 0.82, 0.68, 0.55];
    this.minColumns = options.minColumns ?? theme.density.phone.columns;
    this.coarsenAfter = options.coarsenAfter ?? 2;
    this.baseRefineAfter = options.refineAfter ?? 5;
    this.lowFpsRatio = options.lowFpsRatio ?? 0.9;
    this.headroomRatio = options.headroomRatio ?? 0.35;
    this.minWorkShare = options.minWorkShare ?? 0.3;
    this.refineAfter = this.baseRefineAfter;
  }

  columns(base: number): number {
    const scale = this.scales[this.level] ?? 1;
    return Math.max(Math.min(base, this.minColumns), Math.round(base * scale));
  }

  reset(): void {
    this.slowFor = 0;
    this.headroomFor = 0;
  }

  sample(fps: number, workMs: number, dt: number): boolean {
    if (fps <= 0 || dt <= 0) return false;
    this.sinceRefine += dt;
    const budgetMs = 1000 / this.targetFps;
    const slow = fps < this.targetFps * this.lowFpsRatio && workMs * fps >= 1000 * this.minWorkShare;
    const headroom = !slow && workMs < budgetMs * this.headroomRatio;
    this.slowFor = slow ? this.slowFor + dt : 0;
    this.headroomFor = headroom ? this.headroomFor + dt : 0;

    if (this.slowFor >= this.coarsenAfter && this.level < this.scales.length - 1) {
      this.level++;
      this.refineAfter =
        this.sinceRefine < 10 ? Math.min(this.refineAfter * 2, 60) : this.baseRefineAfter;
      this.reset();
      return true;
    }
    if (this.headroomFor >= this.refineAfter && this.level > 0) {
      this.level--;
      this.sinceRefine = 0;
      this.reset();
      return true;
    }
    return false;
  }
}
