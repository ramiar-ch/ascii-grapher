type Field = (x: number, y: number) => number;
type SampleRow = (y: number, out: Float64Array) => void;
type Segment = (x0: number, y0: number, x1: number, y1: number) => void;

// A sign change alone could be a pole or a jump. Require the interpolated
// point to get closer to zero than either endpoint, bisecting curved edges.
function crossing(
  field: Field, x: number, y: number, dx: number, dy: number, a: number, b: number,
): number {
  if (a === 0) return 0;
  if (b === 0) return 1;
  const tolerance = Math.min(Math.abs(a), Math.abs(b)) / 4;
  let lo = 0;
  let hi = 1;
  for (let step = 0; step < 8; step++) {
    const u = lo + (hi - lo) * (a / (a - b));
    const value = field(x + u * dx, y + u * dy);
    if (!Number.isFinite(value)) return NaN;
    if (Math.abs(value) <= tolerance) return u;

    const mid = (lo + hi) / 2;
    const m = field(x + mid * dx, y + mid * dy);
    if (!Number.isFinite(m)) return NaN;
    if (m === 0) return mid;
    if ((m < 0) === (a < 0)) {
      lo = mid;
      a = m;
    } else {
      hi = mid;
      b = m;
    }
  }
  return NaN;
}

export class MarchingSquares {
  private top = new Float64Array(0);
  private bottom = new Float64Array(0);
  private readonly xs = new Float64Array(4);
  private readonly ys = new Float64Array(4);

  // Coordinates are in sample intervals, with the origin at the top left.
  trace(cols: number, rows: number, sampleRow: SampleRow, field: Field, segment: Segment): void {
    if (this.top.length !== cols + 1) {
      this.top = new Float64Array(cols + 1);
      this.bottom = new Float64Array(cols + 1);
    }
    const { xs, ys } = this;
    let count = 0;
    const edge = (x: number, y: number, dx: number, dy: number, a: number, b: number) => {
      const u = crossing(field, x, y, dx, dy, a, b);
      xs[count] = x + dx * u;
      ys[count] = y + dy * u;
      count++;
    };
    const join = (i: number, j: number) => {
      // A rejected crossing puts NaN in both coordinates.
      if (Number.isFinite(xs[i]) && Number.isFinite(xs[j])) segment(xs[i]!, ys[i]!, xs[j]!, ys[j]!);
    };

    sampleRow(0, this.top);
    for (let y = 0; y < rows; y++) {
      // Corners clockwise from top left: a, b, c, d.
      const { top, bottom } = this;
      sampleRow(y + 1, bottom);
      let a = top[0]!;
      let d = bottom[0]!;
      for (let x = 0; x < cols; x++) {
        const b = top[x + 1]!;
        const c = bottom[x + 1]!;
        const mask = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
        if (mask !== 0 && mask !== 15 &&
            Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && Number.isFinite(d)) {
          count = 0;
          if ((a < 0) !== (b < 0)) edge(x, y, 1, 0, a, b);
          if ((b < 0) !== (c < 0)) edge(x + 1, y, 0, 1, b, c);
          if ((d < 0) !== (c < 0)) edge(x, y + 1, 1, 0, d, c);
          if ((a < 0) !== (d < 0)) edge(x, y, 0, 1, a, d);
          if (count === 2) {
            join(0, 1);
          } else {
            // The bilinear saddle decides which opposite corners connect.
            const determinant = a * c - b * d;
            if (determinant > 0) {
              join(0, 1);
              join(2, 3);
            } else if (determinant < 0) {
              join(0, 3);
              join(1, 2);
            } else {
              join(0, 2);
              join(1, 3);
            }
          }
        }
        a = b;
        d = c;
      }
      this.top = bottom;
      this.bottom = top;
    }
  }
}
