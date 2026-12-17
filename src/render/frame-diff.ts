import type { Grid } from '../core/grid';
import type { Ink } from '../core/theme';

export type CellVisitor = (x: number, y: number, char: string, ink: Ink) => void;

export class FrameDiff {
  private chars: string[] = [];
  private inks: Ink[] = [];
  private width = -1;
  private stale = true;

  invalidate(): void {
    this.stale = true;
  }

  begin(grid: Grid): boolean {
    const size = grid.width * grid.height;
    if (!this.stale && this.width === grid.width && this.chars.length === size) return false;
    this.chars = new Array<string>(size).fill(' ');
    this.inks = new Array<Ink>(size).fill('fg');
    this.width = grid.width;
    this.stale = false;
    return true;
  }

  each(grid: Grid, visit: CellVisitor): void {
    const { chars, inks } = this;
    const { width, height } = grid;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const char = grid.chars[i] ?? ' ';
        const ink = grid.inks[i] ?? 'fg';
        if (char === chars[i] && (char === ' ' || ink === inks[i])) continue;
        chars[i] = char;
        inks[i] = ink;
        visit(x, y, char, ink);
      }
    }
  }
}
