import './sharing.css';
import { GraphSaves } from '../scenes/grapher/saves';
import { deserializeGraph, type RestoredGraph } from '../scenes/grapher/snapshot';
import { el } from './dom';

export interface SharingActions {
  capture(): string;
  load(graph: RestoredGraph): void;
  link(): string;
}

function button(text: string, label = text): HTMLButtonElement {
  return el('button', 'panel-button', { type: 'button', 'aria-label': label }, [text]);
}

export function createSharingControls(
  prefix: string,
  actions: SharingActions,
  settings: { persist: boolean } = { persist: false },
) {
  const toggle = button('Saved graphs');
  toggle.classList.add('share-toggle');
  const copy = button('Copy link');
  const message = el('div', 'share-message', { 'aria-live': 'polite' });
  const fallback = el('input', 'share-link', { type: 'text', readonly: '', 'aria-label': 'Graph link' });
  const name = el('input', 'save-name', {
    type: 'text', placeholder: 'Graph name', 'aria-label': 'Graph name', autocomplete: 'off',
  });
  const submit = el('button', 'panel-button', { type: 'submit' }, ['Save']);
  const cancel = button('Cancel');
  const form = el('form', 'save-form', {}, [name, submit, cancel]);
  const list = el('ul', 'save-list', { 'aria-label': 'Saved graphs' });
  list.hidden = true;
  const library = el('div', 'save-library', { id: `${prefix}-saves` }, [
    form, el('div', 'save-caption', {}, ['Saved in this browser only.']), list,
  ]);
  const element = el('div', 'sharing', {}, [
    el('div', 'share-bar', {}, [toggle, copy]), message, fallback, library,
  ]);
  toggle.setAttribute('aria-controls', library.id);
  toggle.setAttribute('aria-expanded', 'false');
  library.hidden = fallback.hidden = cancel.hidden = true;

  const notify = (text: string) => {
    message.textContent = text;
    fallback.hidden = true;
  };
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  copy.addEventListener('click', async () => {
    const link = actions.link();
    try {
      await navigator.clipboard.writeText(link);
      notify('Link copied.');
      copy.textContent = 'Copied ✓';
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
    } catch {
      notify('Clipboard unavailable. Copy this link instead:');
      fallback.value = link;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
    }
  });

  // Accessing window.localStorage itself can throw in restricted contexts.
  const withSaves = (operation: (saves: GraphSaves) => void) => {
    try {
      operation(new GraphSaves(window.localStorage));
    } catch (error) {
      notify(error instanceof DOMException && error.name === 'QuotaExceededError'
        ? 'Browser storage is full. Free some space or copy a link instead.'
        : 'Browser storage is unavailable. You can still copy a link.');
    }
  };

  let renaming: string | undefined;
  const editName = (current?: string) => {
    renaming = current;
    name.value = current ?? '';
    submit.textContent = current === undefined ? 'Save' : 'Rename';
    cancel.hidden = current === undefined;
    notify('');
  };
  cancel.addEventListener('click', () => {
    editName();
    name.focus();
  });

  const renderList = (saves: GraphSaves) => {
    const items = saves.names().map((title) => {
      const load = button('Load', `Load ${title}`);
      const rename = button('Rename', `Rename ${title}`);
      const remove = button('Delete', `Delete ${title}`);
      const item = el('li', 'save-item', {}, [el('span', '', {}, [title]), load, rename, remove]);
      load.addEventListener('click', () => withSaves((store) => {
        const json = store.read(title);
        if (json === null) {
          renderList(store);
          notify('This saved graph no longer exists.');
          return;
        }
        let graph: RestoredGraph;
        try {
          graph = deserializeGraph(json);
        } catch {
          notify('This save is damaged or unsupported. Your current graph is unchanged.');
          return;
        }
        actions.load(graph);
        editName();
        notify(`Loaded "${title}".`);
      }));
      rename.addEventListener('click', () => {
        editName(title);
        name.focus();
        name.select();
      });
      remove.addEventListener('click', () => {
        if (!window.confirm(`Delete "${title}" from this browser?`)) return;
        withSaves((store) => {
          store.remove(title);
          if (renaming === title) editName();
          renderList(store);
          notify(`Deleted "${title}".`);
          name.focus();
        });
      });
      return item;
    });
    list.replaceChildren(...items);
    list.hidden = items.length === 0;
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = name.value.trim();
    if (!title) {
      notify('Enter a graph name.');
      name.focus();
      return;
    }
    withSaves((saves) => {
      const previous = renaming;
      if (previous !== undefined) {
        if (previous !== title && !saves.rename(previous, title)) {
          notify('Cannot rename this graph. Check the original and choose an unused name.');
          return;
        }
      } else {
        if (saves.read(title) !== null && !window.confirm(`Replace "${title}" with the current graph?`)) return;
        saves.save(title, actions.capture());
      }
      editName();
      renderList(saves);
      notify(previous === undefined ? `Saved "${title}".` : `Renamed to "${title}".`);
    });
  });
  // Accessing window.localStorage itself can throw in restricted contexts.
  const setOpen = (open: boolean): void => {
    library.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (!settings.persist) return;
    try {
      window.localStorage.setItem('ascii-grapher:saves-open', String(open));
    } catch {
      // Storage may be unavailable; the disclosure still works for this visit.
    }
  };
  toggle.addEventListener('click', () => {
    setOpen(library.hidden === true);
    editName();
    if (!library.hidden) withSaves(renderList);
  });
  if (settings.persist) {
    try {
      if (window.localStorage.getItem('ascii-grapher:saves-open') === 'true') {
        setOpen(true);
        withSaves(renderList);
      }
    } catch {
      // Storage may be unavailable; the disclosure starts closed.
    }
  }

  return {
    element,
    notify,
    copy: () => copy.click(),
    save() {
      if (library.hidden) toggle.click();
      else if (renaming !== undefined) editName();
      name.focus();
      name.select();
    },
  };
}
