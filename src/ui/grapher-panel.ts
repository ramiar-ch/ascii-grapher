import './grapher-panel.css';
import { contrast, curveColor, parseHex, parseTheme, swatches, themes, type ThemeName } from '../core/theme';
import { evaluateConstant } from '../math/compile';
import type { GrapherScene } from '../scenes/grapher';
import type { Expression, Slider } from '../scenes/grapher/state';
import { el, type Attributes } from './dom';
import { createEditor } from './expression-error';
import { actionFor, shortcuts, type Action } from './keyboard';
import { createSharingControls, type SharingActions } from './sharing';
import { attachSheet } from './sheet';
import { createShortcutHelp } from './shortcut-help';

let nextPanelId = 1;

const TEXT_INPUT: Attributes = {
  type: 'text',
  spellcheck: 'false',
  autocomplete: 'off',
  autocapitalize: 'off',
  autocorrect: 'off',
};

const RANGE_SYMBOL = { parametric: 's', polar: 'θ' } as const;

function decimalsOf(step: number): number {
  return Math.min(6, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
}

function formatNumber(value: number): string {
  return String(Number(value.toPrecision(10))).replace('-', '−');
}

function rangeText(value: number): string {
  if (value === Math.PI) return 'pi';
  if (value === 2 * Math.PI) return '2pi';
  // The expression lexer treats e as Euler's number, not an exponent marker.
  return String(value).replace(/e\+?/, '*10^');
}

function setInvalid(input: HTMLInputElement, invalid: boolean): void {
  if (invalid) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

interface Row {
  item: HTMLLIElement;
  select: HTMLButtonElement;
  input: HTMLInputElement;
  remove: HTMLButtonElement;
  range: HTMLDivElement;
  rangeSymbol: HTMLSpanElement;
  from: HTMLInputElement;
  to: HTMLInputElement;
  syncRange(): void;
  syncError(): void;
}

interface SliderRow {
  item: HTMLDivElement;
  range: HTMLInputElement;
  output: HTMLSpanElement;
  min: HTMLInputElement;
  max: HTMLInputElement;
  step: HTMLInputElement;
  animate: HTMLInputElement;
}

export interface GrapherPanel {
  sync(): void;
  run(action: Action): void;
  showLinkError(): void;
  setPlaying(playing: boolean): void;
  dispose(): void;
}

const SIDEBAR_WIDTH = { min: 280, max: 560, default: 376 } as const;

export function mountGrapherPanel(
  host: HTMLElement,
  scene: GrapherScene,
  togglePlay: () => void,
  chooseTheme: (name: ThemeName) => void = (name) => { scene.state.theme = name; },
  sharing?: SharingActions,
  view?: { move(action: Action): void; resize(): void },
  settings: { persist: boolean } = { persist: false },
): GrapherPanel {
  let { state } = scene;
  const prefix = `grapher-${nextPanelId++}`;
  const rows = new Map<number, Row>();
  const sliderRows = new Map<string, SliderRow>();

  const toggle = el('button', 'panel-toggle', { type: 'button', 'aria-controls': `${prefix}-body` }, [scene.title]);
  const playback = el('button', 'panel-button', { type: 'button' }, ['Pause']);
  const reset = el('button', 'panel-button reset', {
    type: 'button', 'aria-label': 'Reset view', title: 'Reset view',
  }, ['Reset view']);
  const help = el('button', 'panel-button help-button', {
    type: 'button', 'aria-label': 'Keyboard shortcuts', 'aria-haspopup': 'dialog', title: 'Keyboard shortcuts',
  }, ['?']);
  const dialog = createShortcutHelp(prefix);
  const list = el('ol', 'expressions');
  const stale = el('div', 'stale-curves');
  const add = el('button', 'add-expression', { type: 'button' }, ['+ Add expression']);
  const scheme = el('select', 'theme-select', { 'aria-label': 'Theme' }, Object.entries(themes).map(([value, palette]) =>
    el('option', '', { value }, [palette.name])));
  const nextTheme = el('button', 'sheet-only next-theme', {
    type: 'button', 'aria-label': 'Next theme', title: 'Next theme',
  }, ['↻']);
  const actions = el('div', 'panel-actions', {}, [add, el('label', 'theme-label', {}, [
    el('span', '', {}, ['Theme']), scheme,
  ]), nextTheme]);
  const camera = el('div', 'sheet-only camera-controls', { role: 'group', 'aria-label': 'Pan and zoom' });
  for (const { action, label, display } of shortcuts) {
    if (!['left', 'right', 'up', 'down', 'in', 'out'].includes(action)) continue;
    const button = el('button', 'panel-button', { type: 'button', 'aria-label': label }, [display]);
    button.addEventListener('click', () => view?.move(action));
    camera.append(button);
  }
  const hex = el('input', 'curve-hex', {
    ...TEXT_INPUT, 'aria-label': 'Custom hex colour', 'aria-describedby': `${prefix}-colour-note`,
  });
  const note = el('div', 'colour-note', { id: `${prefix}-colour-note`, 'aria-live': 'polite' });
  const buttons = swatches.map((color) => {
    const title = color === 'accent' ? 'Theme accent' : color[0]!.toUpperCase() + color.slice(1);
    const button = el('button', 'swatch', { type: 'button', 'aria-label': title, title });
    button.addEventListener('click', () => {
      if (!state.selected) return;
      state.selected.color = color;
      renderColors();
    });
    return button;
  });
  const colors = el('div', 'curve-colours', { role: 'group' }, [...buttons, hex, note]);
  const sliders = el('div', 'sliders');
  const body = el('div', 'panel-body', { id: `${prefix}-body` }, [list, colors, actions, camera, sliders]);
  const controls = sharing && createSharingControls(prefix, sharing, settings);
  const foot = el('div', 'panel-foot', {}, controls ? [controls.element] : []);
  const edge = el('span', 'panel-edge', { 'aria-hidden': 'true' });
  edge.textContent = '║\n'.repeat(240);
  const handle = el('div', 'panel-resize', {
    role: 'separator',
    'aria-orientation': 'vertical',
    'aria-label': 'Resize sidebar',
    'aria-valuemin': String(SIDEBAR_WIDTH.min),
    'aria-valuemax': String(SIDEBAR_WIDTH.max),
    'aria-valuenow': String(SIDEBAR_WIDTH.default),
    'aria-controls': `${prefix}-panel`,
    tabindex: '0',
  });
  const head = el('div', 'panel-head', {}, [el('h1', '', {}, [toggle]), playback, reset, help]);
  const panel = el('aside', 'panel', { id: `${prefix}-panel`, 'aria-label': scene.title }, [
    head, stale, body, foot, edge, handle, dialog,
  ]);
  const sheet = attachSheet(host, panel, head, toggle, body, view?.resize);

  // Accessing window.localStorage itself can throw in restricted contexts.
  const store = {
    get(key: string): string | null {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Storage may be unavailable; the setting still applies until reload.
      }
    },
  };
  let width: number = SIDEBAR_WIDTH.default;
  const setWidth = (next: number): void => {
    width = Math.round(Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, next)));
    panel.style.setProperty('--sidebar-width', `${width}px`);
    handle.setAttribute('aria-valuenow', String(width));
  };
  const persistWidth = (): void => {
    if (settings.persist) store.set('ascii-grapher:sidebar-width', String(width));
  };
  const storedWidth = settings.persist ? parseInt(store.get('ascii-grapher:sidebar-width') ?? '', 10) : NaN;
  setWidth(Number.isFinite(storedWidth) ? storedWidth : SIDEBAR_WIDTH.default);

  let dragging: number | undefined;
  let dragStart = 0;
  handle.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || panel.classList.contains('sheet') || body.hidden) return;
    dragging = event.pointerId;
    dragStart = width;
    handle.setPointerCapture?.(event.pointerId);
    panel.classList.add('resizing');
  });
  handle.addEventListener('pointermove', (event) => {
    if (dragging !== event.pointerId) return;
    setWidth(event.clientX - panel.getBoundingClientRect().left);
  });
  const release = (event: PointerEvent): void => {
    if (dragging !== event.pointerId) return;
    dragging = undefined;
    panel.classList.remove('resizing');
    if (width !== dragStart) persistWidth();
  };
  handle.addEventListener('pointerup', release);
  handle.addEventListener('pointercancel', release);
  handle.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 64 : 16;
    let next: number | undefined;
    if (event.key === 'ArrowLeft') next = width - step;
    else if (event.key === 'ArrowRight') next = width + step;
    else if (event.key === 'Home') next = SIDEBAR_WIDTH.min;
    else if (event.key === 'End') next = SIDEBAR_WIDTH.max;
    if (next === undefined) return;
    // Keep the graph's arrow-key panning (attachKeyboard) out of this.
    event.preventDefault();
    event.stopPropagation();
    setWidth(next);
    persistWidth();
  });
  playback.addEventListener('click', togglePlay);
  reset.addEventListener('click', () => scene.resetView());
  help.addEventListener('click', () => dialog.showModal());

  let displayedTheme: ThemeName;
  let displayedSelection: number | undefined;
  let displayedColor: Expression['color'] | undefined;
  const renderColors = (): void => {
    const { selected, theme } = state;
    displayedTheme = theme;
    displayedSelection = selected?.id;
    displayedColor = selected?.color;
    scheme.value = theme;
    colors.hidden = !selected;
    if (!selected) return;
    for (const expression of state.expressions) {
      rows.get(expression.id)?.item.style.setProperty('--curve', curveColor(expression.color, theme));
    }
    colors.setAttribute('aria-label', `Colour for expression ${state.expressions.indexOf(selected) + 1}`);
    buttons.forEach((button, index) => {
      const color = swatches[index]!;
      button.style.setProperty('--curve', themes[theme][color]);
      button.setAttribute('aria-pressed', String(selected.color === color));
    });
    const value = curveColor(selected.color, theme);
    hex.value = value;
    setInvalid(hex, false);
    const lowContrast = contrast(value, themes[theme].background) < 4.5;
    list.classList.toggle('low-contrast', lowContrast);
    note.textContent = lowContrast
      ? `Low contrast on ${themes[theme].name}. Choose a swatch for better visibility.` : '';
  };
  scheme.addEventListener('change', () => {
    const name = parseTheme(scheme.value);
    if (name) chooseTheme(name);
    renderColors();
  });
  const cycleTheme = () => {
    scheme.selectedIndex = (scheme.selectedIndex + 1) % scheme.options.length;
    scheme.dispatchEvent(new Event('change'));
  };
  nextTheme.addEventListener('click', cycleTheme);
  const applyHex = (): void => {
    const color = parseHex(hex.value);
    if (!color || !state.selected) {
      setInvalid(hex, true);
      note.textContent = 'Use three or six hex digits, such as #2A65AF.';
      return;
    }
    state.selected.color = color;
    renderColors();
  };
  hex.addEventListener('change', applyHex);
  hex.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter') applyHex();
    if (actionFor(event.key) === 'escape') renderColors();
  });

  const createRow = (expression: Expression): Row => {
    const { id } = expression;
    const errorId = `${prefix}-expression-error-${id}`;
    const select = el('button', 'expression-select', { type: 'button' });
    const input = el('input', 'expression-input', { ...TEXT_INPUT, 'aria-describedby': errorId });
    const { editor, showError } = createEditor(input);
    const remove = el('button', 'expression-remove', { type: 'button' }, ['×']);
    const rangeSymbol = el('span');
    const from = el('input', 'bound', TEXT_INPUT);
    const to = el('input', 'bound', TEXT_INPUT);
    const range = el('div', 'expression-range', {}, [rangeSymbol, ' from ', from, ' to ', to]);
    const error = el('div', 'expression-error', { id: errorId, role: 'status' });
    const item = el('li', 'expression', {}, [select, editor, remove, range, error]);
    input.value = expression.source;

    const choose = (): void => {
      state.select(id);
      renderExpressions();
    };
    select.addEventListener('click', choose);
    input.addEventListener('focus', choose);
    input.addEventListener('input', () => {
      state.setSource(id, input.value);
      renderExpressions();
      renderSliders();
    });
    const syncError = (): void => {
      const { source, error: issue, curve } = expression;
      setInvalid(input, !!issue);
      error.hidden = !issue;
      error.textContent = showError(source, issue);
      if (!issue) return;
      if (curve) error.append(el('div', 'stale-expression', {}, [
        el('strong', '', {}, ['Stale curve: ']), el('code', '', {}, [curve.source]),
      ]));
    };
    remove.addEventListener('click', () => {
      state.remove(id);
      renderExpressions();
      renderSliders();
    });
    // setRange replaces the pair. Only a new pair should overwrite a draft.
    let displayedRange: Expression['range'] | undefined;
    const syncRange = (): void => {
      if (displayedRange === expression.range) return;
      displayedRange = expression.range;
      from.value = rangeText(displayedRange[0]);
      to.value = rangeText(displayedRange[1]);
      setInvalid(from, false);
      setInvalid(to, false);
    };
    syncRange();
    const applyRange = (): void => {
      const min = evaluateConstant(from.value);
      const max = evaluateConstant(to.value);
      const ok = min !== undefined && max !== undefined && state.setRange(id, min, max);
      if (ok) displayedRange = expression.range;
      setInvalid(from, !ok);
      setInvalid(to, !ok);
    };
    from.addEventListener('change', applyRange);
    to.addEventListener('change', applyRange);

    return { item, select, input, remove, range, rangeSymbol, from, to, syncRange, syncError };
  };

  const renderExpressions = (): void => {
    const retained: number[] = [];
    for (const [id, row] of rows) {
      if (!state.expressions.some((expression) => expression.id === id)) {
        row.item.remove();
        rows.delete(id);
      }
    }
    state.expressions.forEach((expression, index) => {
      let row = rows.get(expression.id);
      if (!row) {
        row = createRow(expression);
        rows.set(expression.id, row);
        list.append(row.item);
      }
      const number = index + 1;
      const selected = expression.id === state.selectedId;
      row.item.classList.toggle('selected', selected);
      row.select.setAttribute('aria-pressed', String(selected));
      row.select.setAttribute('aria-label', `Select expression ${number}`);
      row.input.setAttribute('aria-label', `Expression ${number}`);
      row.remove.setAttribute('aria-label', `Remove expression ${number}`);

      const form = expression.curve?.form;
      row.range.hidden = form !== 'parametric' && form !== 'polar';
      if (form === 'parametric' || form === 'polar') {
        row.rangeSymbol.textContent = RANGE_SYMBOL[form];
        row.from.setAttribute('aria-label', `${RANGE_SYMBOL[form]} from, expression ${number}`);
        row.to.setAttribute('aria-label', `${RANGE_SYMBOL[form]} to, expression ${number}`);
      }

      row.syncError();
      if (expression.error && expression.curve) retained.push(number);
    });
    stale.textContent = retained.length ? `Stale curve${retained.length > 1 ? 's' : ''}: ${retained.join(', ')}` : '';
    renderColors();
  };

  const createSliderRow = (slider: Slider): SliderRow => {
    const { name } = slider;
    const id = `${prefix}-slider-${name}`;
    const range = el('input', 'slider-range', { type: 'range', id });
    const output = el('span', 'slider-value');
    const animate = el('input', '', { type: 'checkbox', 'aria-label': `animate ${name}` });
    const bound = (label: string) => el('input', 'bound', { ...TEXT_INPUT, 'aria-label': `${name} ${label}` });
    const min = bound('minimum');
    const max = bound('maximum');
    const step = bound('step');
    const item = el('div', 'slider', {}, [
      el('div', 'slider-head', {}, [
        el('label', 'slider-name', { for: id }, [name]),
        ' = ',
        output,
        el('label', 'slider-animate', {}, [animate, ' Animate']),
      ]),
      range,
      el('div', 'slider-bounds', {}, [
        el('label', '', {}, ['min ', min]),
        el('label', '', {}, ['max ', max]),
        el('label', '', {}, ['step ', step]),
      ]),
    ]);
    const row: SliderRow = { item, range, output, min, max, step, animate };

    range.addEventListener('input', () => {
      state.setSlider(name, { value: Number(range.value) });
      updateSlider(slider, row);
    });
    animate.addEventListener('change', () => {
      state.setSlider(name, { animate: animate.checked });
      updateSlider(slider, row);
    });
    for (const [field, key] of [[min, 'min'], [max, 'max'], [step, 'step']] as const) {
      field.addEventListener('change', () => {
        const value = evaluateConstant(field.value);
        const ok = value !== undefined && state.setSlider(name, { [key]: value });
        if (ok) updateSlider(slider, row, true);
        setInvalid(field, !ok);
      });
    }
    updateSlider(slider, row, true);
    return row;
  };

  const updateSlider = (slider: Slider, row: SliderRow, bounds = false): void => {
    if (bounds) {
      row.range.min = String(slider.min);
      row.range.max = String(slider.max);
      row.range.step = String(slider.step);
      for (const [field, value] of [[row.min, slider.min], [row.max, slider.max], [row.step, slider.step]] as const) {
        field.value = formatNumber(value);
        setInvalid(field, false);
      }
    }
    row.range.value = String(slider.value);
    row.output.textContent = slider.value.toFixed(decimalsOf(slider.step)).replace('-', '−');
    row.animate.checked = slider.animate;
    row.item.classList.toggle('animating', slider.animate);
  };

  const renderSliders = (): void => {
    for (const [name, row] of sliderRows) {
      if (!state.sliders.some((slider) => slider.name === name)) {
        row.item.remove();
        sliderRows.delete(name);
      }
    }
    for (const slider of state.sliders) {
      let row = sliderRows.get(slider.name);
      if (!row) {
        row = createSliderRow(slider);
        sliderRows.set(slider.name, row);
      }
      sliders.append(row.item);
    }
  };

  add.addEventListener('click', () => {
    const expression = state.add();
    state.select(expression.id);
    renderExpressions();
    rows.get(expression.id)?.input.focus();
  });

  renderExpressions();
  renderSliders();
  host.append(panel);

  return {
    run(action) {
      switch (action) {
        case 'play': togglePlay(); break;
        case 'help': dialog.showModal(); break;
        case 'theme': cycleTheme(); break;
        case 'add':
          sheet.open();
          add.click();
          break;
        case 'save':
        case 'link':
          sheet.open();
          if (action === 'save') controls?.save();
          else controls?.copy();
          break;
      }
    },
    showLinkError() {
      sheet.open();
      controls?.notify('This graph link is invalid or unsupported. Showing the default graph.');
    },
    setPlaying(playing) {
      playback.textContent = playing ? 'Pause' : 'Play';
    },
    sync() {
      if (state !== scene.state) {
        // Rows close over expression and slider objects, even when IDs match.
        state = scene.state;
        controls?.notify('');
        list.replaceChildren();
        sliders.replaceChildren();
        rows.clear();
        sliderRows.clear();
        renderExpressions();
        renderSliders();
      }
      let stale = rows.size !== state.expressions.length || displayedSelection !== state.selectedId;
      for (const expression of state.expressions) {
        const row = rows.get(expression.id);
        row?.syncRange();
        if (!row) {
          stale = true;
        } else if (row.input.value !== expression.source) {
          row.input.value = expression.source;
          stale = true;
        }
      }
      if (stale) {
        renderExpressions();
        renderSliders();
      } else if (displayedTheme !== state.theme || displayedColor !== state.selected?.color) {
        renderColors();
      }
      for (const slider of state.sliders) {
        const row = sliderRows.get(slider.name);
        if (row && slider.animate) updateSlider(slider, row);
      }
    },
    dispose() {
      sheet.dispose();
      panel.remove();
    },
  };
}
