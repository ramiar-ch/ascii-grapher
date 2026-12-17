import type { Grid } from '../core/grid';

export interface GridLayout {
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  fontSize: number;
  offsetY: number;
}

export interface Renderer {
  resize(cols: number): GridLayout;
  draw(grid: Grid): void;
}

export function layoutGrid(
  viewWidth: number,
  viewHeight: number,
  cols: number,
  glyphAdvance: number,
  lineHeight: number,
): GridLayout {
  const columns = Math.max(1, Math.round(cols));
  const cellWidth = viewWidth / columns;
  const fontSize = cellWidth / glyphAdvance;
  const cellHeight = Math.max(1, Math.round(fontSize * lineHeight));
  const rows = Math.max(1, Math.floor(viewHeight / cellHeight));
  return {
    cols: columns,
    rows,
    cellWidth,
    cellHeight,
    fontSize,
    offsetY: Math.floor((viewHeight - rows * cellHeight) / 2),
  };
}

export function cellAt(layout: GridLayout, px: number, py: number): { x: number; y: number } {
  return { x: px / layout.cellWidth, y: (py - layout.offsetY) / layout.cellHeight };
}
