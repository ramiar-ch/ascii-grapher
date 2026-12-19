// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGrapherScene } from '../src/scenes/grapher';
import { mountGrapherPanel } from '../src/ui/grapher-panel';

function mount(source = 'y = a*x', range?: [number, number]) {
  const host = document.createElement('div');
  document.body.append(host);
  const scene = createGrapherScene({ expressions: [{ source, range }] });
  scene.init();
  const toggle = vi.fn();
  const panel = mountGrapherPanel(host, scene, toggle);
  const input = (name: string) => host.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)!;
  return { host, scene, panel, toggle, input };
}

function edit(input: HTMLInputElement, value: string, event = 'change'): void {
  input.value = value;
  input.dispatchEvent(new Event(event, { bubbles: true }));
}

afterEach(() => document.body.replaceChildren());

describe('grapher panel', () => {
  it.each([
    ['y = bogus(x)', 'bogus', 'spelling'],
    ['y = sin x', 'sin', 'parentheses'],
    ['y = sin(cos(x)', '(', 'Close'],
    ['y = x 12.5', '12.5', 'operator'],
    ['y = sin(', '(', 'value'],
    ['y = θ + x', 'θ', 'cannot be used'],
    ['y = theta + x', 'theta', 'cannot be used'],
    ['y = x + #', '#', 'unsupported'],
  ])('marks the token in %s, then clears the stale label when repaired', (text, token, hint) => {
    const { input, host } = mount();
    const field = input('Expression 1');
    edit(field, text, 'input');
    expect(host.querySelector('mark')?.textContent).toBe(token);
    expect(host.querySelector('.error-highlight')?.textContent).toBe(text);
    expect(host.querySelector('.expression-error')?.textContent).toContain(hint);
    expect(host.querySelector('.stale-expression')?.textContent).toContain('y = a*x');
    edit(field, 'y = x', 'input');
    expect(host.querySelector('mark, .stale-expression')).toBeNull();
    expect(host.querySelector('.stale-curves')?.textContent).toBe('');
  });

  it('does not mark a nonexistent curve stale', () => {
    const { input, host } = mount();
    host.querySelector<HTMLButtonElement>('.add-expression')!.click();
    edit(input('Expression 2'), 'y = <', 'input');
    expect(host.querySelector('mark')?.textContent).toBe('<');
    expect(host.querySelector('.stale-expression')).toBeNull();
  });

  it('applies swatches and custom colours only to the selected expression', () => {
    const { host, input, scene, panel } = mount();
    const first = scene.state.selected!;
    const hex = input('Custom hex colour');
    const swatch = (name: string) => host.querySelector<HTMLButtonElement>(`.swatch[aria-label="${name}"]`)!;
    expect(host.querySelectorAll('.swatch')).toHaveLength(8);
    swatch('Teal').click();
    expect(first.color).toBe('teal');
    const second = scene.state.add('r = 2');
    scene.state.select(second.id);
    panel.sync();
    expect(hex.value).toBe('#B03A2E');
    edit(hex, '#319');
    expect(second.color).toBe('#331199');
    expect(host.querySelector('.swatch[aria-pressed=true]')).toBeNull();
    edit(hex, '#bad-hex');
    panel.sync();
    expect(hex.getAttribute('aria-invalid')).toBe('true');
    expect(second.color).toBe('#331199');
    hex.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(hex.value).toBe('#331199');
    expect(hex.hasAttribute('aria-invalid')).toBe(false);
    scene.state.theme = 'terminal';
    panel.sync();
    expect(hex.value).toBe('#331199');
    expect(host.querySelector('.colour-note')!.textContent).toContain('Low contrast');
    scene.state.select(first.id);
    panel.sync();
    expect(swatch('Teal').getAttribute('aria-pressed')).toBe('true');
    expect(hex.value).toBe('#49E4DF');
    expect(host.querySelector('.colour-note')!.textContent).toBe('');
    scene.state.remove(first.id);
    scene.state.remove(second.id);
    panel.sync();
    expect(host.querySelector<HTMLElement>('.curve-colours')!.hidden).toBe(true);
    expect(host.querySelector('select')!.value).toBe('terminal');
  });

  it('keeps disclosure, error and slider references inside their panel', () => {
    const first = mount();
    const second = mount();
    const ids = [...document.querySelectorAll('[id]')].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { host, input } of [first, second]) {
      const toggle = host.querySelector('button[aria-controls]')!;
      expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBe(host.querySelector('.panel-body'));
      const error = input('Expression 1').getAttribute('aria-describedby')!;
      expect(document.getElementById(error)).toBe(host.querySelector('[role=status]'));
      const label = host.querySelector<HTMLLabelElement>('label[for]')!;
      expect(document.getElementById(label.htmlFor)).toBe(host.querySelector('input[type=range]'));
    }
    first.host.querySelector<HTMLButtonElement>('.panel-toggle')!.click();
    expect(first.host.querySelector<HTMLElement>('.panel-body')!.hidden).toBe(true);
    expect(second.host.querySelector<HTMLElement>('.panel-body')!.hidden).toBe(false);
    first.panel.dispose();
    expect(first.host.childElementCount).toBe(0);
    expect(second.input('Expression 1').value).toBe('y = a*x');
  });

  it.each([['(cos(s), sin(s))', 's'], ['r = 2', 'θ']])('binds both bounds of %s without losing edits', (source, symbol) => {
    const { input, panel, scene } = mount(source, [-2, 4]);
    const expression = scene.state.selected!;
    const from = input(`${symbol} from, expression 1`);
    const to = input(`${symbol} to, expression 1`);
    expect([from.value, to.value]).toEqual(['-2', '4']);
    edit(from, 'pi/2');
    expect(expression.range).toEqual([Math.PI / 2, 4]);
    edit(to, '1');
    panel.sync();
    expect(to.getAttribute('aria-invalid')).toBe('true');
    expect(expression.range).toEqual([Math.PI / 2, 4]);
    edit(to, '2pi');
    expect(expression.range).toEqual([Math.PI / 2, 2 * Math.PI]);
    to.value = '3*';
    panel.sync();
    expect(to.value).toBe('3*');
    expect(from.value).toBe('pi/2');
    scene.state.setRange(expression.id, 1, 9);
    panel.sync();
    expect([from.value, to.value]).toEqual(['1', '9']);
    expect(to.hasAttribute('aria-invalid')).toBe(false);
  });

  it('adds, selects, validates and renumbers expressions and their sliders', () => {
    const { host, input, scene } = mount();
    host.querySelector<HTMLButtonElement>('.add-expression')!.click();
    const second = input('Expression 2');
    expect(document.activeElement).toBe(second);
    edit(second, 'y = b*x', 'input');
    expect(scene.state.selected?.source).toBe('y = b*x');
    expect(host.querySelectorAll('input[type=range]')).toHaveLength(2);
    edit(second, 'y = b*', 'input');
    expect(second.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(second.getAttribute('aria-describedby')!)!.textContent).toContain('column');
    expect(scene.state.selected?.curve?.source).toBe('y = b*x');
    host.querySelector<HTMLButtonElement>('[aria-label="Remove expression 1"]')!.click();
    expect(input('Expression 1')).toBe(second);
    expect(host.querySelector('label[for]')!.textContent).toBe('b');
  });

  it('connects playback, reset and slider changes to the scene', () => {
    const { input, host, scene, panel, toggle } = mount();
    const reset = vi.spyOn(scene, 'resetView');
    const buttons = host.querySelectorAll<HTMLButtonElement>('.panel-button');
    buttons[0]!.click();
    expect(toggle).toHaveBeenCalledOnce();
    buttons[1]!.click();
    expect(reset).toHaveBeenCalledOnce();
    edit(input('a maximum'), '4');
    const range = host.querySelector<HTMLInputElement>('input[type=range]')!;
    expect(range.max).toBe('4');
    edit(range, '2', 'input');
    expect(scene.state.selected?.curve?.getParam('a')).toBe(2);
    input('animate a').click();
    scene.update(0.5, 0.5);
    panel.sync();
    expect(Number(range.value)).toBeGreaterThan(2);
  });
});
