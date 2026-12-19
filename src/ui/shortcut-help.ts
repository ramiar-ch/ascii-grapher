import { el } from './dom';
import { shortcuts } from './keyboard';

export function createShortcutHelp(prefix: string) {
  const heading = el('h2', '', { id: `${prefix}-help-title` }, ['Keyboard shortcuts']);
  const close = el('button', 'panel-button', { type: 'button', 'aria-label': 'Close help' }, ['Close']);
  const list = el('dl', 'shortcut-list');
  for (const { label, display } of shortcuts) {
    list.append(el('dt', '', {}, [label]), el('dd', '', {}, [el('kbd', '', {}, [display])]));
  }
  const dialog = el('dialog', 'shortcut-help', { 'aria-labelledby': heading.id }, [
    el('div', 'help-head', {}, [heading, close]), list,
    el('p', '', {}, ['Hold Shift with an arrow to pan farther. Shortcuts pause while you type.']),
  ]);
  close.addEventListener('click', () => dialog.close());
  return dialog;
}
