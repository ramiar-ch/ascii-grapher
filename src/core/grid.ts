import type { Ink, Style } from './theme';

export interface Cell {
  char: string;
  style: Style;
}

export class Grid {
  width = 0;
  height = 0;
  cellAspect = 2;
  chars: string[] = [];
  styles: Style[] = [];
  // Selection determines a cell's role, not the curve's chosen ink.
  inks: Ink[] = [];

  constructor(width: number, height: number) {
    this.resize(width, height);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(0, Math.floor(width));
    this.height = Math.max(0, Math.floor(height));
    const size = this.width * this.height;
    this.chars = new Array<string>(size).fill(' ');
    this.styles = new Array<Style>(size).fill('fg');
    this.inks = new Array<Ink>(size).fill('fg');
  }

  clear(): void {
    this.chars.fill(' ');
    this.styles.fill('fg');
    this.inks.fill('fg');
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  set(x: number, y: number, char: string, style: Style = 'fg', ink: Ink = style): void {
    if (!this.inBounds(x, y)) return;
    const i = y * this.width + x;
    this.chars[i] = char;
    this.styles[i] = style;
    this.inks[i] = ink;
  }

  get(x: number, y: number): Cell | undefined {
    if (!this.inBounds(x, y)) return undefined;
    const i = y * this.width + x;
    return { char: this.chars[i] ?? ' ', style: this.styles[i] ?? 'fg' };
  }

  text(x: number, y: number, text: string, style: Style = 'fg'): void {
    let col = x;
    const ink = style === 'grid' ? 'label' : style;
    for (const char of text) this.set(col++, y, char, style, ink);
  }

  toString(): string {
    const rows: string[] = [];
    for (let y = 0; y < this.height; y++) {
      rows.push(this.chars.slice(y * this.width, (y + 1) * this.width).join(''));
    }
    return rows.join('\n');
  }
}
