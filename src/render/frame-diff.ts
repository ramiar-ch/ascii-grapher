import type { Grid } from '../core/grid';
import type { Style } from '../core/theme';

export type CellVisitor = (x: number, y: number, char: string, style: Style) => void;

export class FrameDiff {
  private chars: string[] = [];
  private styles: Style[] = [];
  private width = -1;
  private stale = true;

  invalidate(): void {
    this.stale = true;
  }

  begin(grid: Grid): boolean {
    const size = grid.width * grid.height;
    if (!this.stale && this.width === grid.width && this.chars.length === size) return false;
    this.chars = new Array<string>(size).fill(' ');
    this.styles = new Array<Style>(size).fill('fg');
    this.width = grid.width;
    this.stale = false;
    return true;
  }

  each(grid: Grid, visit: CellVisitor): void {
    const { chars, styles } = this;
    const { width, height } = grid;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const char = grid.chars[i] ?? ' ';
        const style = grid.styles[i] ?? 'fg';
        if (char === chars[i] && (char === ' ' || style === styles[i])) continue;
        chars[i] = char;
        styles[i] = style;
        visit(x, y, char, style);
      }
    }
  }
}
