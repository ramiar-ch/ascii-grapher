import { describe, expect, it } from 'vitest';
import { Loop, type Frame, type FrameScheduler } from '../src/core/loop';

function harness() {
  let pending: ((now: number) => void) | undefined;
  let now = 0;
  const frames: Frame[] = [];
  const scheduler: FrameScheduler = {
    request(callback) {
      pending = callback;
      return 1;
    },
    cancel() {
      pending = undefined;
    },
  };
  const loop = new Loop((frame) => frames.push({ ...frame }), scheduler, () => now);
  const step = (ms: number, count = 1): void => {
    for (let i = 0; i < count; i++) {
      now += ms;
      const callback = pending;
      pending = undefined;
      callback?.(now);
    }
  };
  return { loop, frames, step, isScheduled: () => pending !== undefined };
}

describe('Loop', () => {
  it('advances t by the time between frames', () => {
    const { loop, frames, step } = harness();
    loop.start();
    step(16, 4);
    expect(frames).toHaveLength(4);
    expect(frames[0]?.t).toBe(0);
    expect(frames[3]?.t).toBeCloseTo(0.048, 9);
    expect(frames[3]?.dt).toBeCloseTo(0.016, 9);
  });

  it('measures frames per second', () => {
    const { loop, step } = harness();
    loop.start();
    step(1000 / 60, 120);
    expect(loop.fps).toBeCloseTo(60, 0);
    step(1000 / 30, 60);
    expect(loop.fps).toBeCloseTo(30, 0);
  });

  it('stops requesting frames when stopped', () => {
    const { loop, frames, step, isScheduled } = harness();
    loop.start();
    step(16, 2);
    loop.stop();
    expect(isScheduled()).toBe(false);
    step(16, 5);
    expect(frames).toHaveLength(2);
    expect(loop.running).toBe(false);
  });

  it('does not jump in t after a pause', () => {
    const { loop, frames, step } = harness();
    loop.start();
    step(16, 3);
    const before = loop.t;
    loop.stop();
    step(10_000);
    loop.start();
    step(16);
    expect(loop.t).toBe(before);
    step(16);
    expect(loop.t).toBeCloseTo(before + 0.016, 9);
    expect(frames.at(-1)?.dt).toBeCloseTo(0.016, 9);
  });

  it('clamps a very long frame', () => {
    const { loop, step } = harness();
    loop.start();
    step(16);
    step(5000);
    expect(loop.t).toBeCloseTo(0.1, 9);
  });

  it('starting twice schedules only once', () => {
    const { loop, frames, step } = harness();
    loop.start();
    loop.start();
    step(16, 3);
    expect(frames).toHaveLength(3);
  });
});
