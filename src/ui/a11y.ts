import type { GrapherScene } from '../scenes/grapher';

const KEY_HINT = 'Arrow keys pan, plus and minus zoom, 0 resets the view.';

export function labelGrapher(canvas: HTMLCanvasElement, scene: GrapherScene, embedded = false): void {
  canvas.setAttribute('role', 'application');
  const help = embedded ? 'Press Enter to interact and Escape to release.' : 'Press ? for keyboard shortcuts.';
  canvas.setAttribute('aria-label', [`${scene.title}.`, embedded ? '' : scene.description, KEY_HINT, help].filter(Boolean).join(' '));
  canvas.tabIndex = 0;
}
