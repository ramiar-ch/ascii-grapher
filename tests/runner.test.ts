import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { SceneRunner } from '../src/core/runner';
import type { Scene } from '../src/scenes/scene';

function fake(id: string, log: string[]): () => Scene {
  return () => ({
    id,
    title: id,
    init: () => log.push(`${id}:init`),
    update: (t, dt) => log.push(`${id}:update ${t.toFixed(2)} ${dt.toFixed(2)}`),
    draw: () => log.push(`${id}:draw`),
    dispose: () => log.push(`${id}:dispose`),
  });
}

describe('SceneRunner', () => {
  it('initialises the selected scene and reports it', () => {
    const log: string[] = [];
    const seen: string[] = [];
    const runner = new SceneRunner([fake('a', log), fake('b', log)], (scene) => seen.push(scene.id));
    expect(runner.scene).toBeUndefined();
    expect(runner.select(0)).toBe(true);
    expect(runner.scene?.id).toBe('a');
    expect(log).toEqual(['a:init']);
    expect(seen).toEqual(['a']);
  });

  it('gives each scene its own clock that starts at zero', () => {
    const log: string[] = [];
    const runner = new SceneRunner([fake('a', log), fake('b', log)]);
    runner.select(0);
    runner.advance(0.5);
    runner.advance(0.25);
    runner.select(1);
    runner.advance(0.1);
    expect(log).toEqual(['a:init', 'a:update 0.50 0.50', 'a:update 0.75 0.25', 'a:dispose', 'b:init', 'b:update 0.10 0.10']);
    expect(runner.index).toBe(1);
  });

  it('stops the clock and the updates while paused but keeps drawing', () => {
    const log: string[] = [];
    const runner = new SceneRunner([fake('a', log)]);
    runner.select(0);
    runner.advance(1);
    runner.pause();
    runner.advance(5);
    runner.draw(new Grid(4, 4));
    expect(runner.time).toBe(1);
    expect(runner.toggle()).toBe(true);
    runner.advance(0.5);
    expect(log).toEqual(['a:init', 'a:update 1.00 1.00', 'a:draw', 'a:update 1.50 0.50']);
  });

  it('restarts with a fresh scene, at time zero and playing', () => {
    const log: string[] = [];
    const runner = new SceneRunner([fake('a', log)]);
    runner.select(0);
    const first = runner.scene;
    runner.advance(2);
    runner.pause();
    expect(runner.restart()).toBe(true);
    expect(runner.scene).not.toBe(first);
    expect(runner.time).toBe(0);
    expect(runner.playing).toBe(true);
    expect(log.slice(-2)).toEqual(['a:dispose', 'a:init']);
  });

  it('ignores an unknown index and survives having no scene', () => {
    const log: string[] = [];
    const runner = new SceneRunner([fake('a', log)]);
    expect(runner.restart()).toBe(false);
    expect(() => runner.advance(1)).not.toThrow();
    expect(() => runner.draw(new Grid(2, 2))).not.toThrow();
    runner.select(0);
    expect(runner.select(7)).toBe(false);
    expect(runner.scene?.id).toBe('a');
    expect(log).toEqual(['a:init']);
  });
});
