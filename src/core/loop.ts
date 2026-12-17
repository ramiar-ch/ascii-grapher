export interface Frame {
  t: number;
  dt: number;
  fps: number;
  workMs: number;
}

export interface FrameScheduler {
  request(callback: (now: number) => void): number;
  cancel(id: number): void;
}

const MAX_DT = 0.1;
const FPS_WINDOW = 0.5;

export class Loop {
  t = 0;
  fps = 0;
  workMs = 0;
  running = false;

  private handle = 0;
  private last: number | undefined;
  private windowTime = 0;
  private windowFrames = 0;

  constructor(
    private readonly onFrame: (frame: Frame) => void,
    private readonly scheduler: FrameScheduler,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = undefined;
    this.windowTime = 0;
    this.windowFrames = 0;
    this.handle = this.scheduler.request(this.tick);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.scheduler.cancel(this.handle);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    const elapsed = this.last === undefined ? 0 : Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const dt = Math.min(elapsed, MAX_DT);
    this.t += dt;

    if (elapsed > 0) {
      this.windowTime += elapsed;
      this.windowFrames++;
      if (this.windowTime >= FPS_WINDOW) {
        this.fps = this.windowFrames / this.windowTime;
        this.windowTime = 0;
        this.windowFrames = 0;
      }
    }

    const begin = this.clock();
    this.onFrame({ t: this.t, dt, fps: this.fps, workMs: this.workMs });
    const work = this.clock() - begin;
    this.workMs = this.workMs === 0 ? work : this.workMs * 0.9 + work * 0.1;

    if (this.running) this.handle = this.scheduler.request(this.tick);
  };
}
