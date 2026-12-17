import './reduced-motion.css';

export interface PlayOverlay {
  update(visible: boolean): void;
  dispose(): void;
}

export function mountPlayOverlay(host: HTMLElement, onPlay: () => void): PlayOverlay {
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'play-overlay';
  play.textContent = 'play';
  play.setAttribute('aria-label', 'Play animation');
  play.hidden = true;
  play.addEventListener('click', onPlay);
  host.append(play);

  return {
    update(visible) {
      if (!visible && document.activeElement === play) play.blur();
      play.hidden = !visible;
    },
    dispose() {
      play.remove();
    },
  };
}

export function watchReducedMotion(onChange: (reduced: boolean) => void): () => boolean {
  const query = matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', () => onChange(query.matches));
  return () => query.matches;
}
