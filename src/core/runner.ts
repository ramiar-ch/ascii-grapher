import type { Scene } from '../scenes/scene';
import type { Grid } from './grid';

export type SceneFactory = () => Scene;

export class SceneRunner {
  index = -1;
  time = 0;
  playing = true;

  private current: Scene | undefined;

  constructor(
    private readonly factories: readonly SceneFactory[],
    private readonly onChange: (scene: Scene) => void = () => {},
  ) {}

  get scene(): Scene | undefined {
    return this.current;
  }

  select(index: number): boolean {
    const create = this.factories[index];
    if (!create) return false;
    this.current?.dispose();
    const scene = create();
    scene.init();
    this.current = scene;
    this.index = index;
    this.time = 0;
    this.playing = true;
    this.onChange(scene);
    return true;
  }

  restart(): boolean {
    return this.select(this.index);
  }

  play(): void {
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  toggle(): boolean {
    this.playing = !this.playing;
    return this.playing;
  }

  still(step = 1 / 30): void {
    const scene = this.current;
    if (!scene) return;
    const remaining = (scene.stillTime ?? 0) - this.time;
    const count = remaining > 0 && step > 0 ? Math.ceil(remaining / step) : 0;
    const dt = count > 0 ? remaining / count : 0;
    for (let i = 0; i < count; i++) {
      this.time += dt;
      scene.update(this.time, dt);
    }
    this.playing = false;
  }

  advance(dt: number): void {
    if (!this.current || !this.playing || !(dt >= 0)) return;
    this.time += dt;
    this.current.update(this.time, dt);
  }

  draw(grid: Grid): void {
    this.current?.draw(grid);
  }
}
