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

function mountSidebar(persist: boolean) {
  const host = document.createElement('main');
  host.className = 'grapher';
  document.body.append(host);
  const scene = createGrapherScene({ expressions: [{ source: 'y = a*x' }] });
  scene.init();
  const sharing = { capture: () => '{}', load: () => {}, link: () => 'link' };
  const panel = mountGrapherPanel(host, scene, () => {}, undefined, sharing, undefined, { persist });
  const handle = host.querySelector<HTMLElement>('.panel-resize')!;
  const aside = host.querySelector<HTMLElement>('.panel')!;
  return { host, scene, panel, handle, aside };
}

afterEach(() => {
  document.body.replaceChildren();
  window.localStorage.clear();
});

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
    expect(host.querySelector('.theme-button')!.getAttribute('aria-label')).toBe('Theme: Terminal');
    expect(host.querySelector('.theme-option[data-name="terminal"]')!.getAttribute('aria-checked')).toBe('true');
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

  it('wires a keyboard and pointer operable separator to the sidebar width', () => {
    const { host, handle, aside } = mountSidebar(false);
    expect(handle.getAttribute('role')).toBe('separator');
    expect(handle.getAttribute('aria-orientation')).toBe('vertical');
    expect(handle.getAttribute('aria-label')).toBe('Resize sidebar');
    expect(handle.getAttribute('aria-valuemin')).toBe('280');
    expect(handle.getAttribute('aria-valuemax')).toBe('560');
    expect(handle.getAttribute('tabindex')).toBe('0');
    expect(document.getElementById(handle.getAttribute('aria-controls')!)).toBe(aside);
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('376px');
    expect(handle.getAttribute('aria-valuenow')).toBe('376');

    const key = (name: string, shiftKey = false) => {
      const event = new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true });
      const bubbles = vi.fn();
      host.addEventListener('keydown', bubbles, { once: true });
      handle.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(bubbles).not.toHaveBeenCalled();
    };
    key('ArrowRight');
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('392px');
    expect(handle.getAttribute('aria-valuenow')).toBe('392');
    key('ArrowRight', true);
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('456px');
    key('ArrowLeft');
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('440px');
    key('End');
    key('ArrowRight');
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('560px');
    key('Home');
    key('ArrowLeft');
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('280px');
    expect(handle.getAttribute('aria-valuenow')).toBe('280');
    const ignored = new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true });
    handle.dispatchEvent(ignored);
    expect(ignored.defaultPrevented).toBe(false);

    const point = (type: string, clientX: number) => Object.assign(
      new Event(type, { bubbles: true }),
      { isPrimary: true, button: 0, pointerId: 1, clientX },
    );
    handle.dispatchEvent(point('pointerdown', 376));
    expect(aside.classList.contains('resizing')).toBe(true);
    handle.dispatchEvent(point('pointermove', 900));
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('560px');
    handle.dispatchEvent(point('pointermove', 100));
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('280px');
    handle.dispatchEvent(point('pointermove', 400));
    handle.dispatchEvent(point('pointerup', 400));
    expect(aside.classList.contains('resizing')).toBe(false);
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('400px');
    handle.dispatchEvent(point('pointermove', 500));
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('400px');
    expect(window.localStorage.getItem('ascii-grapher:sidebar-width')).toBeNull();
  });

  it('persists the sidebar width and saves-open state for the full app only', () => {
    window.localStorage.setItem('ascii-grapher:sidebar-width', 'abc');
    let { host, aside, handle } = mountSidebar(true);
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('376px');
    expect(window.localStorage.getItem('ascii-grapher:sidebar-width')).toBe('abc');
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(window.localStorage.getItem('ascii-grapher:sidebar-width')).toBe('392');
    host.remove();
    window.localStorage.setItem('ascii-grapher:sidebar-width', '9999');
    ({ host, aside, handle } = mountSidebar(true));
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('560px');
    expect(window.localStorage.getItem('ascii-grapher:sidebar-width')).toBe('9999');
    const point = (type: string, clientX: number) => Object.assign(
      new Event(type, { bubbles: true }),
      { isPrimary: true, button: 0, pointerId: 1, clientX },
    );
    handle.dispatchEvent(point('pointerdown', 560));
    handle.dispatchEvent(point('pointermove', 400));
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('400px');
    expect(window.localStorage.getItem('ascii-grapher:sidebar-width')).toBe('9999');
    handle.dispatchEvent(point('pointerup', 400));
    expect(window.localStorage.getItem('ascii-grapher:sidebar-width')).toBe('400');
    host.remove();

    ({ host } = mountSidebar(true));
    const saved = host.querySelector<HTMLButtonElement>('button[aria-controls$="-saves"]')!;
    saved.click();
    expect(window.localStorage.getItem('ascii-grapher:saves-open')).toBe('true');
    saved.click();
    expect(window.localStorage.getItem('ascii-grapher:saves-open')).toBe('false');
    host.remove();

    window.localStorage.setItem('ascii-grapher:saves-open', 'true');
    ({ host } = mountSidebar(true));
    expect(host.querySelector<HTMLElement>('.save-library')!.hidden).toBe(false);
    host.remove();

    window.localStorage.clear();
    ({ host } = mountSidebar(false));
    host.querySelector<HTMLButtonElement>('button[aria-controls$="-saves"]')!.click();
    expect(window.localStorage.getItem('ascii-grapher:saves-open')).toBeNull();
    expect(window.localStorage.getItem('ascii-grapher:sidebar-width')).toBeNull();
  });

  it('mounts without error when storage access throws', () => {
    const storage = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Blocked', 'SecurityError'); },
    });
    try {
      const { aside } = mountSidebar(true);
      expect(aside.style.getPropertyValue('--sidebar-width')).toBe('376px');
    } finally {
      Object.defineProperty(window, 'localStorage', storage);
    }
  });

  it('pins the sharing controls in a footer after the scrollable body', () => {
    const { host } = mountSidebar(false);
    const body = host.querySelector('.panel-body')!;
    const foot = host.querySelector('.panel-foot')!;
    expect(foot.querySelector('.sharing')).not.toBeNull();
    expect(body.querySelector('.sharing')).toBeNull();
    expect(body.compareDocumentPosition(foot)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(foot.querySelector('button[aria-controls$="-saves"]')!.textContent).toBe('Saved graphs');
  });

  it('renders the title as a three-line box with an accessible text name', () => {
    const { host } = mount();
    const box = host.querySelector<HTMLElement>('.title-box')!;
    const title = 'ASCII GRAPHER';
    const rules = '═'.repeat(title.length + 2);
    expect(box.textContent).toBe(`╔${rules}╗\n║ ${title} ║\n╚${rules}╝`);
    expect(box.getAttribute('aria-hidden')).toBe('true');
    const toggle = host.querySelector<HTMLButtonElement>('.panel-toggle')!;
    expect(toggle.querySelector('.title-text')!.textContent).toBe('ASCII Grapher');
  });

  it('renders a fixed-width Pause label that swaps to Play', () => {
    const { host, panel } = mount();
    const playback = host.querySelector<HTMLButtonElement>('.panel-head .panel-button')!;
    expect(playback.querySelector('.play-label')!.textContent).toBe('Pause');
    panel.setPlaying(false);
    expect(playback.querySelector('.play-label')!.textContent).toBe('Play');
    panel.setPlaying(true);
    expect(playback.querySelector('.play-label')!.textContent).toBe('Pause');
  });

  it('drives the theme menu with pointer and keyboard without leaking keys', () => {
    const { host, scene, panel } = mount();
    const button = host.querySelector<HTMLButtonElement>('.theme-button')!;
    const menu = host.querySelector<HTMLElement>('.theme-menu')!;
    const options = [...host.querySelectorAll<HTMLElement>('.theme-option')];
    const leaked = vi.fn();
    host.addEventListener('keydown', leaked);

    expect(menu.hidden).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Theme: Paper');

    button.click();
    expect(menu.hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(options[0]); // Paper is checked

    const down = (key: string) => (document.activeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    down('ArrowDown');
    expect(document.activeElement).toBe(options[1]);
    down('ArrowDown');
    down('ArrowDown'); // wraps to first
    expect(document.activeElement).toBe(options[0]);
    down('ArrowUp'); // wraps to last
    expect(document.activeElement).toBe(options[2]);
    down('Home');
    expect(document.activeElement).toBe(options[0]);
    down('End');
    expect(document.activeElement).toBe(options[2]);

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    options[2]!.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(scene.state.theme).toBe('amber');
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-label')).toBe('Theme: Amber');
    expect(options[2]!.getAttribute('aria-checked')).toBe('true');
    expect(options[0]!.getAttribute('aria-checked')).toBe('false');
    expect(leaked).not.toHaveBeenCalled();

    // Reopen with ArrowDown on the button, then Escape.
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(menu.hidden).toBe(false);
    expect(document.activeElement).toBe(options[2]); // checked item focused
    options[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(button);

    // Click outside closes without stealing focus.
    button.click();
    expect(menu.hidden).toBe(false);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menu.hidden).toBe(true);

    // T / run('theme') cycles through the same select path.
    panel.run('theme');
    expect(scene.state.theme).toBe('paper');
    expect(button.getAttribute('aria-label')).toBe('Theme: Paper');
    panel.run('theme');
    expect(scene.state.theme).toBe('terminal');
    expect(options[1]!.getAttribute('aria-checked')).toBe('true');
  });

  it('paints an ASCII slider track that tracks value, bounds and width', () => {
    const rect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) };
    const measure = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const width = this instanceof HTMLElement && this.classList.contains('char-probe') ? 8
        : this instanceof HTMLElement && this.classList.contains('slider-track-wrap') ? 96 : 0;
      return { ...rect, width, height: 0 } as DOMRect;
    });
    try {
      const { host, input } = mount('y = a*x');
      const track = host.querySelector<HTMLElement>('.slider-track')!;
      const range = host.querySelector<HTMLInputElement>('input[type=range]')!;
      // 96px / 8px = 12 cells, 10 inside the brackets; a = 1 in [-10, 10] ≈ fraction 0.55.
      expect(track.textContent).toBe('[=====█----]');
      edit(range, '-10', 'input');
      expect(track.textContent).toBe('[█---------]');
      edit(range, '10', 'input');
      expect(track.textContent).toBe('[=========█]');
      edit(range, '0', 'input');
      expect(track.textContent).toBe('[=====█----]');
      edit(input('a minimum'), '-5', 'change');
      expect(track.textContent).toBe('[===█------]');
      expect(track.querySelector('.thumb')!.textContent).toBe('█');
      expect(track.querySelector('.fill')!.textContent).toBe('===');
      expect(range.getAttribute('aria-hidden')).toBeNull();
      expect(track.getAttribute('aria-hidden')).toBe('true');
    } finally {
      measure.mockRestore();
    }
  });

  it('toggles animate through the real checkbox', () => {
    const { input, host, scene } = mount();
    const animate = input('animate a');
    expect(animate.type).toBe('checkbox');
    expect(host.querySelector('.slider-animate .check')!.getAttribute('aria-hidden')).toBe('true');
    animate.click();
    expect(scene.state.sliders[0]!.animate).toBe(true);
    expect(animate.checked).toBe(true);
    animate.click();
    expect(scene.state.sliders[0]!.animate).toBe(false);
  });

  it('hides the empty saves list and shows it after a save', () => {
    const { host } = mountSidebar(true);
    const saved = host.querySelector<HTMLButtonElement>('button[aria-controls$="-saves"]')!;
    saved.click();
    const list = host.querySelector<HTMLElement>('.save-list')!;
    expect(list.hidden).toBe(true);
    const name = host.querySelector<HTMLInputElement>('.save-name')!;
    name.value = 'wave';
    host.querySelector<HTMLFormElement>('.save-form')!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }));
    expect(list.hidden).toBe(false);
    expect(list.querySelector('.save-item span')!.textContent).toBe('wave');
  });

  it('shows Copied ✓ for two seconds after a successful copy', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText },
    });
    try {
      const { host } = mountSidebar(false);
      const copy = host.querySelector<HTMLButtonElement>('.share-bar button[aria-label="Copy link"]')!;
      copy.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(copy.textContent).toBe('Copied ✓');
      expect(host.querySelector('.share-message')!.textContent).toBe('Link copied.');
      await vi.advanceTimersByTimeAsync(1500);
      copy.click(); // a second click restarts the timer
      await vi.advanceTimersByTimeAsync(1500);
      expect(copy.textContent).toBe('Copied ✓');
      await vi.advanceTimersByTimeAsync(500);
      expect(copy.textContent).toBe('Copy link');
    } finally {
      vi.useRealTimers();
    }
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
