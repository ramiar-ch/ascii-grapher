import { el } from './dom';

type Position = 'collapsed' | 'half' | 'full';

export function attachSheet(
  host: HTMLElement, panel: HTMLElement, head: HTMLElement, toggle: HTMLButtonElement, body: HTMLElement,
  resize?: () => void,
) {
  const coarse = matchMedia('(pointer: coarse)');
  const size = el('button', 'sheet-size', { type: 'button' });
  head.append(size);
  const abort = new AbortController();
  const { signal } = abort;
  let position: Position = 'collapsed';
  let mobile = false;

  const set = (next: Position) => {
    const resized = (position === 'half') !== (next === 'half');
    position = next;
    panel.dataset.position = next;
    body.hidden = next === 'collapsed';
    toggle.setAttribute('aria-expanded', String(!body.hidden));
    const full = next === 'full';
    size.title = full ? 'Half height' : 'Expand sheet';
    size.setAttribute('aria-label', size.title);
    size.textContent = full ? '⇊' : '⇈';
    if (mobile && resized && panel.isConnected) resize?.();
  };
  const layout = () => {
    mobile = (host.clientWidth || innerWidth) <= 640 || coarse.matches;
    panel.classList.toggle('sheet', mobile);
    // Keep controls reachable above the software keyboard, including on iOS.
    const viewport = window.visualViewport;
    if (mobile && viewport && host.matches('main.grapher') && viewport.scale === 1) {
      panel.style.setProperty('--keyboard', `${Math.max(0, host.clientHeight - viewport.height - viewport.offsetTop)}px`);
    } else {
      panel.style.removeProperty('--keyboard');
    }
  };
  layout();
  set(mobile || (host.clientHeight || innerHeight) <= 480 ? 'collapsed' : 'half');
  const observer = new ResizeObserver(layout);
  observer.observe(host);
  coarse.addEventListener('change', layout, { signal });
  window.visualViewport?.addEventListener('resize', layout, { signal });
  window.visualViewport?.addEventListener('scroll', layout, { signal });
  toggle.addEventListener('click', () => set(body.hidden ? 'half' : 'collapsed'));
  size.addEventListener('click', () => set(position === 'full' ? 'half' : 'full'));

  let drag: { id: number; y: number } | undefined;
  let swiped = false;
  head.addEventListener('pointerdown', (event) => {
    swiped = false;
    if (!mobile || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, y: event.clientY };
  });
  head.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId || Math.abs(event.clientY - drag.y) < 8) return;
    head.setPointerCapture(event.pointerId);
  });
  head.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId) return;
    const distance = drag.y - event.clientY;
    drag = undefined;
    if (Math.abs(distance) < 24) return;
    swiped = true;
    if (distance > 0) set(position === 'collapsed' ? 'half' : 'full');
    else set(position === 'full' ? 'half' : 'collapsed');
  });
  head.addEventListener('pointercancel', () => { drag = undefined; });
  head.addEventListener('click', (event) => {
    if (swiped && event.detail) event.stopPropagation();
  }, true);

  return {
    open() { if (body.hidden) set('half'); },
    dispose() {
      observer.disconnect();
      abort.abort();
    },
  };
}
