import type { GrapherScene } from '../scenes/grapher';

const KEY_HINT = 'Arrow keys pan, plus and minus zoom, 0 resets the view. Press ? for keyboard shortcuts.';

export function labelGrapher(canvas: HTMLCanvasElement, scene: GrapherScene): void {
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', [`${scene.title}.`, scene.description, KEY_HINT].filter(Boolean).join(' '));
  canvas.tabIndex = 0;
}
