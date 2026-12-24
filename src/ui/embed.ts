import './embed.css';
import { createGrapherScene, type GrapherScene } from '../scenes/grapher';
import { el } from './dom';
import { createEditor } from './expression-error';

const wave = { id: 'animated', label: 'Wave', source: 'y = sin(2x - t)' };
const examples = [
  { id: 'explicit', label: 'Cosine', source: 'y = cos(x)' },
  { id: 'polar', label: 'Rose', source: 'r = 2cos(3theta)' },
  { id: 'implicit', label: 'Circle', source: 'x^2 + y^2 = 4' },
  wave,
];

export function createEmbedScene(example: string | null): GrapherScene {
  const name = example?.toLowerCase();
  const initial = examples.find((item) => item.id === name || item.label.toLowerCase() === name) ?? wave;
  return createGrapherScene({
    expressions: [{ source: initial.source }],
    // Keep both the rose and the circle inside even a wide, shallow frame.
    view: { xMin: -Math.PI, xMax: Math.PI, yMin: -2.8, yMax: 2.8 },
  });
}

interface EmbedActions {
  link(): string;
  togglePlay(): void;
  redraw(): void;
  resetView(): void;
}

export function mountEmbed(
  host: HTMLElement, canvas: HTMLCanvasElement, scene: GrapherScene, actions: EmbedActions,
) {
  host.classList.add('embed');
  host.prepend(el('h1', 'embed-title', {}, [scene.title]));
  const { state } = scene;
  const expression = state.selected!;
  const hint = el('span', 'embed-hint', { id: 'embed-hint' }, ['Click to interact']);
  const release = el('button', 'embed-release', { type: 'button' }, ['Done']);
  const open = el('a', 'embed-open', {
    href: import.meta.env.BASE_URL, target: '_blank', rel: 'noopener noreferrer',
  }, ['Open full app ↗']);
  const toolbar = el('div', 'embed-tools', {}, [hint, release, open]);
  const playback = el('button', 'embed-play', { type: 'button' }, [
    el('span', 'play-glyph', { 'aria-hidden': 'true' }),
  ]);
  const input = el('input', 'embed-input expression-input', {
    type: 'text', 'aria-label': 'Expression', 'aria-describedby': 'embed-error',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', autocorrect: 'off',
  });
  const { editor, showError } = createEditor(input);
  const error = el('div', 'embed-error', { id: 'embed-error', role: 'status' });
  const buttons = examples.map(({ label, source }) => {
    const button = el('button', 'embed-example', { type: 'button', title: source }, [label]);
    button.setAttribute('aria-pressed', String(source === expression.source));
    button.addEventListener('click', () => {
      input.value = source;
      edit(true);
    });
    return button;
  });
  const chips = el('div', 'embed-examples', { role: 'group', 'aria-label': 'Example graphs' }, buttons);
  const dock = el('div', 'embed-dock', {}, [error, playback, editor, chips]);
  host.append(toolbar, dock);

  // Capture the moving frame at navigation time, not on every animation tick.
  const updateLink = () => { open.href = actions.link(); };
  for (const event of ['focus', 'pointerdown', 'contextmenu', 'click', 'auxclick']) {
    open.addEventListener(event, updateLink);
  }
  const edit = (reset: boolean) => {
    state.setSource(expression.id, input.value);
    const issue = expression.error;
    input.setAttribute('aria-invalid', String(!!issue));
    const message = showError(input.value, issue);
    error.textContent = issue ? `${message} Stale curve: ${expression.curve?.source}` : '';
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(input.value === examples[i]!.source));
    });
    if (reset) actions.resetView();
    else actions.redraw();
    updateLink();
  };
  input.value = expression.source;
  input.addEventListener('input', () => edit(false));
  playback.addEventListener('click', actions.togglePlay);

  const activate = () => {
    host.classList.add('interacting');
    canvas.removeAttribute('aria-describedby');
    canvas.focus({ preventScroll: true });
  };
  const deactivate = () => {
    host.classList.remove('interacting');
    canvas.setAttribute('aria-describedby', hint.id);
  };
  canvas.addEventListener('click', activate);
  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') activate();
  });
  canvas.addEventListener('blur', deactivate);
  window.addEventListener('blur', deactivate);
  release.addEventListener('click', deactivate);
  deactivate();

  return {
    active: () => host.classList.contains('interacting'),
    updateLink,
    setPlaying(playing: boolean, suspended: boolean) {
      const label = suspended ? 'Paused by host' : playing ? 'Pause animation' : 'Play animation';
      playback.disabled = suspended;
      playback.setAttribute('aria-label', label);
      playback.title = label;
      playback.classList.toggle('playing', playing);
    },
  };
}
