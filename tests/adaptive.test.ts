import { describe, expect, it } from 'vitest';
import { AdaptiveQuality, baseColumns } from '../src/core/adaptive';

const DT = 1 / 60;

function run(adaptive: AdaptiveQuality, seconds: number, fps: number, workMs: number): number {
  let changes = 0;
  for (let elapsed = 0; elapsed < seconds; elapsed += DT) {
    if (adaptive.sample(fps, workMs, DT)) changes++;
  }
  return changes;
}

describe('baseColumns', () => {
  it('gives 40 columns on a phone and 220 on a desktop', () => {
    expect(baseColumns(390)).toBe(40);
    expect(baseColumns(1440)).toBe(220);
  });

  it('clamps below a phone and above a desktop', () => {
    expect(baseColumns(320)).toBe(40);
    expect(baseColumns(2560)).toBe(220);
  });

  it('scales linearly and monotonically in between', () => {
    expect(baseColumns(915)).toBe(130);
    let previous = 0;
    for (let width = 300; width <= 1600; width += 10) {
      const cols = baseColumns(width);
      expect(cols).toBeGreaterThanOrEqual(previous);
      previous = cols;
    }
  });
});

describe('AdaptiveQuality', () => {
  it('holds full quality while the target is met', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    expect(run(adaptive, 30, 60, 12)).toBe(0);
    expect(adaptive.columns(220)).toBe(220);
  });

  it('coarsens once the frame rate has been low for about 2 seconds', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    expect(run(adaptive, 1.9, 40, 25)).toBe(0);
    expect(run(adaptive, 0.3, 40, 25)).toBe(1);
    expect(adaptive.columns(220)).toBeLessThan(220);
  });

  it('ignores a short dip', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    run(adaptive, 1.5, 30, 30);
    run(adaptive, 1, 60, 10);
    run(adaptive, 1.5, 30, 30);
    expect(adaptive.level).toBe(0);
  });

  it('keeps coarsening while slow, down to a floor', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    run(adaptive, 60, 20, 50);
    const floor = adaptive.columns(220);
    run(adaptive, 60, 20, 50);
    expect(adaptive.columns(220)).toBe(floor);
    expect(floor).toBeGreaterThanOrEqual(40);
    expect(adaptive.columns(40)).toBe(40);
  });

  it('refines again when there is sustained headroom', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    run(adaptive, 3, 40, 25);
    expect(adaptive.level).toBe(1);
    expect(run(adaptive, 4, 60, 3)).toBe(0);
    expect(run(adaptive, 2, 60, 3)).toBe(1);
    expect(adaptive.level).toBe(0);
  });

  it('does not refine when the target is met without headroom', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    run(adaptive, 3, 40, 25);
    expect(run(adaptive, 60, 60, 12)).toBe(0);
    expect(adaptive.level).toBe(1);
  });

  it('waits longer before refining again after a refine that did not hold', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    run(adaptive, 3, 40, 25);
    run(adaptive, 6, 60, 3);
    expect(adaptive.level).toBe(0);
    run(adaptive, 3, 40, 25);
    expect(adaptive.level).toBe(1);
    expect(run(adaptive, 8, 60, 3)).toBe(0);
    expect(run(adaptive, 3, 60, 3)).toBe(1);
  });

  it('uses the target it is given', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 30 });
    expect(run(adaptive, 10, 30, 20)).toBe(0);
    expect(run(adaptive, 3, 20, 45)).toBe(1);
  });

  it('keeps full quality when the browser caps the frame rate and the work is light', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    expect(run(adaptive, 60, 30, 2)).toBe(0);
    expect(adaptive.columns(220)).toBe(220);
  });

  it('still coarsens under a capped frame rate when the work fills the frame', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    expect(run(adaptive, 3, 30, 28)).toBe(1);
  });

  it('refines under a capped frame rate once the work is light again', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    run(adaptive, 3, 40, 25);
    expect(adaptive.level).toBe(1);
    expect(run(adaptive, 6, 30, 2)).toBe(1);
    expect(adaptive.level).toBe(0);
  });

  it('ignores frames with no measurement yet', () => {
    const adaptive = new AdaptiveQuality({ targetFps: 60 });
    expect(run(adaptive, 10, 0, 0)).toBe(0);
  });
});
