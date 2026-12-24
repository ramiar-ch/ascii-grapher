import { el } from './dom';
import { shortcuts } from './keyboard';

export function createShortcutHelp(prefix: string) {
  const heading = el('h2', '', { id: `${prefix}-help-title` }, ['Keyboard shortcuts']);
  const close = el('button', 'panel-button help-close', { type: 'button', 'aria-label': 'Close help' }, ['Close']);
  const list = el('dl', 'shortcut-list');
  for (const { label, display } of shortcuts) {
    list.append(el('div', 'shortcut-row', {}, [
      el('dt', '', {}, [label]),
      el('dd', '', {}, [el('span', 'leader', { 'aria-hidden': 'true' }, ['.'.repeat(80)]), el('kbd', '', {}, [display])]),
    ]));
  }
  const dialog = el('dialog', 'shortcut-help', { 'aria-labelledby': heading.id }, [
    heading, list,
    el('p', '', {}, ['Hold Shift with an arrow to pan farther. Shortcuts pause while you type.']),
    close,
  ]);
  close.addEventListener('click', () => dialog.close());
  return dialog;
}
