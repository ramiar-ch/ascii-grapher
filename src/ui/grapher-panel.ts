import './grapher-panel.css';
import { evaluateConstant } from '../math/compile';
import { formatError } from '../math/lexer';
import type { GrapherScene } from '../scenes/grapher';
import type { Expression, Slider } from '../scenes/grapher/state';

// Provisional standalone layout until the Phase 1 panel pass.

type Attributes = Record<string, string>;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  attributes: Attributes = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const TEXT_INPUT: Attributes = {
  type: 'text',
  spellcheck: 'false',
  autocomplete: 'off',
  autocapitalize: 'off',
  autocorrect: 'off',
};

const RANGE_SYMBOL = { parametric: 's', polar: 'θ' } as const;
const NARROW = '(max-width: 640px), (max-height: 480px)';

function decimalsOf(step: number): number {
  return Math.min(6, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
}

function formatNumber(value: number): string {
  return String(Number(value.toPrecision(10))).replace('-', '−');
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
  error: HTMLDivElement;
  caret: HTMLSpanElement;
  message: HTMLSpanElement;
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
  setPlaying(playing: boolean): void;
  dispose(): void;
}

export function mountGrapherPanel(host: HTMLElement, scene: GrapherScene, togglePlay: () => void): GrapherPanel {
  const { state } = scene;
  const rows = new Map<number, Row>();
  const sliderRows = new Map<string, SliderRow>();

  const toggle = el('button', 'panel-toggle', { type: 'button', 'aria-controls': 'grapher-body' }, [scene.title]);
  const playback = el('button', 'panel-button', { type: 'button' }, ['pause']);
  const reset = el('button', 'panel-button', { type: 'button' }, ['reset view']);
  const list = el('ol', 'expressions');
  const add = el('button', 'panel-button', { type: 'button' }, ['+ expression']);
  const sliders = el('div', 'sliders');
  const body = el('div', 'panel-body', { id: 'grapher-body' }, [list, add, sliders]);
  const panel = el('aside', 'panel', { 'aria-label': scene.title }, [
    el('div', 'panel-head', {}, [toggle, playback, reset]),
    body,
  ]);

  const setOpen = (open: boolean): void => {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  setOpen(!matchMedia(NARROW).matches);
  toggle.addEventListener('click', () => setOpen(body.hidden !== false));
  playback.addEventListener('click', togglePlay);
  reset.addEventListener('click', () => scene.resetView());

  const createRow = (expression: Expression): Row => {
    const { id } = expression;
    const select = el('button', 'expression-select', { type: 'button' });
    const input = el('input', 'expression-input', { ...TEXT_INPUT, 'aria-describedby': `expression-error-${id}` });
    const remove = el('button', 'expression-remove', { type: 'button' }, ['×']);
    const rangeSymbol = el('span');
    const from = el('input', 'bound', { ...TEXT_INPUT, value: '0' });
    const to = el('input', 'bound', { ...TEXT_INPUT, value: '2pi' });
    const range = el('div', 'expression-range', {}, [rangeSymbol, ' from ', from, ' to ', to]);
    const caret = el('span', 'error-caret', { 'aria-hidden': 'true' });
    const message = el('span', 'error-message');
    const error = el('div', 'expression-error', { id: `expression-error-${id}`, role: 'status' }, [caret, message]);
    const item = el('li', 'expression', {}, [select, input, remove, range, error]);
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
    input.addEventListener('scroll', () => {
      caret.style.transform = `translateX(${-input.scrollLeft}px)`;
    });
    remove.addEventListener('click', () => {
      state.remove(id);
      renderExpressions();
      renderSliders();
    });
    const applyRange = (): void => {
      const min = evaluateConstant(from.value);
      const max = evaluateConstant(to.value);
      const ok = min !== undefined && max !== undefined && state.setRange(id, min, max);
      setInvalid(from, !ok);
      setInvalid(to, !ok);
    };
    from.addEventListener('change', applyRange);
    to.addEventListener('change', applyRange);

    return { item, select, input, remove, range, rangeSymbol, error, caret, message };
  };

  const renderExpressions = (): void => {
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
      row.range.hidden = form === undefined || form === 'explicit';
      if (form === 'parametric' || form === 'polar') {
        row.rangeSymbol.textContent = RANGE_SYMBOL[form];
        const [from, to] = row.range.querySelectorAll('input');
        from?.setAttribute('aria-label', `${RANGE_SYMBOL[form]} from, expression ${number}`);
        to?.setAttribute('aria-label', `${RANGE_SYMBOL[form]} to, expression ${number}`);
      }

      const { error } = expression;
      setInvalid(row.input, error !== undefined);
      row.error.hidden = error === undefined;
      row.caret.textContent = error ? ' '.repeat(Math.max(0, error.column - 1)) + '^' : '';
      row.message.textContent = error ? formatError(error) : '';
    });
  };

  const createSliderRow = (slider: Slider): SliderRow => {
    const { name } = slider;
    const id = `slider-${name}`;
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
        el('label', 'slider-animate', {}, [animate, ' animate']),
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
    setPlaying(playing) {
      playback.textContent = playing ? 'pause' : 'play';
    },
    sync() {
      let stale = rows.size !== state.expressions.length;
      for (const expression of state.expressions) {
        const row = rows.get(expression.id);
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
      }
      for (const slider of state.sliders) {
        const row = sliderRows.get(slider.name);
        if (row && slider.animate) updateSlider(slider, row);
      }
    },
    dispose() {
      panel.remove();
    },
  };
}
