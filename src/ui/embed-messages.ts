import { parseTheme, type ThemeName } from '../core/theme';

// Set to an exact HTTPS origin when the portfolio moves to a custom domain.
const CUSTOM_PARENT_ORIGIN: string | undefined = undefined;

export function allowedParent(origin: string): boolean {
  if (origin === 'https://ramiar-ch.github.io' || (CUSTOM_PARENT_ORIGIN && origin === CUSTOM_PARENT_ORIGIN)) return true;
  try {
    const url = new URL(origin);
    return url.origin === origin && url.protocol === 'http:' && url.hostname === 'localhost';
  } catch {
    return false;
  }
}

interface EmbedCommands {
  pause(): void;
  resume(): void;
  theme(name: ThemeName): void;
}

export function connectEmbed(commands: EmbedCommands): void {
  if (window.parent === window) return;
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (event.source !== window.parent || !allowedParent(event.origin)) return;
    const { data } = event;
    if (!data || typeof data !== 'object' || !('type' in data)) return;
    switch (data.type) {
      case 'grapher:pause': commands.pause(); break;
      case 'grapher:resume': commands.resume(); break;
      case 'grapher:theme': {
        if (!('name' in data) || typeof data.name !== 'string') return;
        const name = parseTheme(data.name);
        if (name) commands.theme(name);
        break;
      }
    }
  });

  // Never broadcast to an unknown parent, even with a stripped referrer.
  const parent = location.ancestorOrigins?.[0] || (document.referrer && new URL(document.referrer).origin);
  if (parent && allowedParent(parent)) window.parent.postMessage({ type: 'grapher:ready' }, parent);
}
