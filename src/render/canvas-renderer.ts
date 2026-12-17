import type { Grid } from '../core/grid';
import { styleColor, theme, themes, type Ink, type ThemeName } from '../core/theme';
import { FrameDiff } from './frame-diff';
import { layoutGrid, type GridLayout, type Renderer } from './renderer';

const MEASURE_SIZE = 100;
const ATLAS_COLUMNS = 32;
const ATLAS_ROWS = 16;
const BASELINE = 0.55;

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D canvas is not available');
  return ctx;
}

export class CanvasRenderer implements Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly atlas: HTMLCanvasElement;
  private readonly atlasCtx: CanvasRenderingContext2D;
  private readonly slots = new Map<string, number>();
  private readonly diff = new FrameDiff();
  private scheme: ThemeName = 'paper';
  private layout: GridLayout = layoutGrid(1, 1, 1, 0.6, theme.lineHeight);
  private dpr = 1;
  private spriteWidth = 1;
  private spriteHeight = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = context(canvas);
    this.atlas = document.createElement('canvas');
    this.atlasCtx = context(this.atlas);
  }

  setTheme(name: ThemeName): void {
    if (this.scheme === name) return;
    this.scheme = name;
    // Atlas sprites contain both the glyph and its opaque background.
    this.slots.clear();
    this.diff.invalidate();
  }

  resize(cols: number): GridLayout {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);

    this.ctx.font = `${MEASURE_SIZE}px ${theme.fonts.canvas}`;
    const advance = this.ctx.measureText('M').width / MEASURE_SIZE || 0.6;
    this.layout = layoutGrid(width, height, cols, advance, theme.lineHeight);

    this.spriteWidth = Math.ceil(this.layout.cellWidth * this.dpr);
    this.spriteHeight = Math.ceil(this.layout.cellHeight * this.dpr);
    this.atlas.width = this.spriteWidth * ATLAS_COLUMNS;
    this.atlas.height = this.spriteHeight * ATLAS_ROWS;
    this.slots.clear();
    this.diff.invalidate();
    return this.layout;
  }

  draw(grid: Grid): void {
    const { ctx, atlas, dpr, spriteWidth, spriteHeight } = this;
    const { cellWidth, cellHeight, offsetY } = this.layout;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = themes[this.scheme].background;
    if (this.diff.begin(grid)) ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.diff.each(grid, (x, y, char, ink) => {
      const left = Math.round(x * cellWidth * dpr);
      const top = Math.round((offsetY + y * cellHeight) * dpr);
      const width = Math.round((x + 1) * cellWidth * dpr) - left;
      const height = Math.round((offsetY + (y + 1) * cellHeight) * dpr) - top;
      if (char === ' ') {
        ctx.fillRect(left, top, width, height);
        return;
      }
      const slot = this.sprite(char, ink);
      const sx = (slot % ATLAS_COLUMNS) * spriteWidth;
      const sy = Math.floor(slot / ATLAS_COLUMNS) * spriteHeight;
      ctx.drawImage(atlas, sx, sy, width, height, left, top, width, height);
    });
  }

  private sprite(char: string, ink: Ink): number {
    const key = ink + char;
    const known = this.slots.get(key);
    if (known !== undefined) return known;
    if (this.slots.size >= ATLAS_COLUMNS * ATLAS_ROWS) this.slots.clear();
    const slot = this.slots.size;
    this.slots.set(key, slot);

    const { atlasCtx: ctx, dpr, spriteWidth, spriteHeight } = this;
    const { cellWidth, cellHeight, fontSize } = this.layout;
    const sx = (slot % ATLAS_COLUMNS) * spriteWidth;
    const sy = Math.floor(slot / ATLAS_COLUMNS) * spriteHeight;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, spriteWidth, spriteHeight);
    ctx.clip();
    ctx.fillStyle = themes[this.scheme].background;
    ctx.fillRect(sx, sy, spriteWidth, spriteHeight);
    ctx.font = `${fontSize * dpr}px ${theme.fonts.canvas}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = styleColor(ink, this.scheme);
    ctx.fillText(char, sx + (cellWidth * dpr) / 2, sy + BASELINE * cellHeight * dpr);
    ctx.restore();
    return slot;
  }
}
