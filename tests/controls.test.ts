// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { attachKeyboard } from '../src/ui/keyboard';
import { attachPointer } from '../src/ui/pointer';

function controls() {
  const canvas = document.createElement('canvas');
  const view = { pan: vi.fn(), zoom: vi.fn(), resetView: vi.fn() };
  const layout = { cols: 80, rows: 30, cellWidth: 10, cellHeight: 20, fontSize: 16, offsetY: 5 };
  const pointer = (type: string, pointerId: number, x: number, y: number) =>
    canvas.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', clientX: x, clientY: y }));
  return { canvas, view, layout, pointer };
}

describe('canvas event wiring', () => {
  it('leaves shortcuts alone in editable controls and during composition, modifier chords and repeats', () => {
    const { view, layout } = controls();
    const host = document.createElement('section');
    const run = vi.fn();
    const detach = attachKeyboard(host, view, () => layout, run);
    const press = (node: HTMLElement, key: string, options: KeyboardEventInit = {}) =>
      node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }));
    for (const tag of ['input', 'textarea', 'select', 'div']) {
      const field = document.createElement(tag);
      if (tag === 'div') field.setAttribute('contenteditable', 'true');
      host.append(field);
      for (const key of ['n', 't', 'l', 's', ' ', '?', 'ArrowRight', '0', '+']) expect(press(field, key)).toBe(true);
    }
    for (const options of [{ metaKey: true }, { altKey: true }, { ctrlKey: true }, { isComposing: true }]) {
      expect(press(host, 's', options)).toBe(true);
    }
    press(host, 'n', { repeat: true });
    expect(run).not.toHaveBeenCalled();
    expect(view.pan).not.toHaveBeenCalled();
    expect(view.zoom).not.toHaveBeenCalled();
    expect(view.resetView).not.toHaveBeenCalled();
    expect(press(host, 'N')).toBe(false);
    expect(run).toHaveBeenCalledWith('add');
    detach();
    expect(press(host, 'n')).toBe(true);
  });

  it('pans in cells, pinches around the midpoint and releases cancelled touches', () => {
    const { canvas, view, layout, pointer } = controls();
    const detach = attachPointer(canvas, view, () => layout);
    pointer('pointerdown', 1, 10, 25);
    pointer('pointermove', 1, 30, 65);
    expect(view.pan).toHaveBeenLastCalledWith(2, 2);
    expect(canvas.classList.contains('dragging')).toBe(true);
    pointer('pointerdown', 2, 50, 65);
    pointer('pointermove', 2, 70, 65);
    expect(view.zoom).toHaveBeenCalledWith(0.5, 5, 3);
    pointer('pointercancel', 2, 70, 65);
    pointer('pointerup', 1, 30, 65);
    expect(canvas.classList.contains('dragging')).toBe(false);
    pointer('pointermove', 2, 10, 20);
    expect(view.pan).toHaveBeenCalledTimes(2);
    detach();
  });

  it('leaves a single touch to the page but tracks a pinch even before embed activation', () => {
    const { canvas, view, layout, pointer } = controls();
    const detach = attachPointer(canvas, view, () => layout, () => false);
    pointer('pointerdown', 1, 10, 25);
    pointer('pointermove', 1, 30, 65);
    expect(view.pan).not.toHaveBeenCalled();
    expect(canvas.classList.contains('dragging')).toBe(false);
    pointer('pointerdown', 2, 50, 65);
    pointer('pointermove', 2, 70, 65);
    expect(view.zoom).toHaveBeenCalledWith(0.5, 5, 3);
    pointer('pointerup', 2, 70, 65);
    pointer('pointermove', 1, 10, 65);
    expect(view.pan).toHaveBeenCalledOnce();
    expect(view.zoom).toHaveBeenCalledOnce();
    detach();
  });

  it('returns focus to the canvas on touch and stops panning if capture is lost', () => {
    const { canvas, view, layout, pointer } = controls();
    const input = document.createElement('input');
    canvas.tabIndex = 0;
    document.body.append(input, canvas);
    const detach = attachPointer(canvas, view, () => layout);
    try {
      input.focus();
      pointer('pointerdown', 1, 20, 20);
      expect(document.activeElement).toBe(canvas);
      pointer('lostpointercapture', 1, 20, 20);
      pointer('pointermove', 1, 50, 50);
      expect(view.pan).not.toHaveBeenCalled();
      expect(canvas.classList.contains('dragging')).toBe(false);
    } finally {
      detach();
      input.remove();
      canvas.remove();
    }
  });

  it('anchors wheel zoom to the canvas, not the page, and detaches cleanly', () => {
    const { canvas, view, layout } = controls();
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 200, 800, 610));
    const detach = attachPointer(canvas, view, () => layout);
    // happy-dom's WheelEvent constructor drops inherited mouse coordinates.
    const wheel = () => Object.assign(new WheelEvent('wheel', { deltaY: -50, cancelable: true }), {
      clientX: 130, clientY: 245,
    });
    expect(canvas.dispatchEvent(wheel())).toBe(false);
    const [factor, x, y] = view.zoom.mock.calls[0]!;
    expect(factor).toBeLessThan(1);
    expect([x, y]).toEqual([3, 2]);
    detach();
    expect(canvas.dispatchEvent(wheel())).toBe(true);
    expect(view.zoom).toHaveBeenCalledOnce();
  });

  it('only handles view keys on the bound canvas, using the current grid size', () => {
    const { canvas, view, layout } = controls();
    const detach = attachKeyboard(canvas, view, () => layout);
    const press = (key: string, options: KeyboardEventInit = {}) =>
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...options }));
    expect(press('ArrowRight')).toBe(false);
    expect(view.pan).toHaveBeenLastCalledWith(-5, 0);
    layout.cols = 160;
    expect(press('ArrowRight', { shiftKey: true })).toBe(false);
    expect(view.pan).toHaveBeenLastCalledWith(-40, 0);
    expect(press('0', { metaKey: true })).toBe(true);
    expect(press('+', { ctrlKey: true })).toBe(true);
    expect(press('Tab')).toBe(true);
    expect(view.zoom).not.toHaveBeenCalled();
    detach();
    expect(press('0')).toBe(true);
    expect(view.resetView).not.toHaveBeenCalled();
  });
});
