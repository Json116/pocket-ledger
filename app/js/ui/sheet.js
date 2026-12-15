// Bottom sheets (add/edit forms) and confirmations (styles in css/shell.css).
import { h } from './dom.js';

const CLOSE_MS = 150; // matches --screen-duration

/** Puts a layer (scrim + panel) on top; everything underneath becomes inert. */
function openLayer(panel, onScrimClick) {
  const below = [document.querySelector('#app'), ...document.querySelectorAll('.sheet-layer')];
  for (const el of below) if (el) el.inert = true;
  document.body.classList.add('sheet-open');
  const layer = h('div', { class: 'sheet-layer' }, h('div', { class: 'sheet-scrim', onClick: onScrimClick }), panel);
  document.body.append(layer);
  return layer;
}

function closeLayer(layer, returnFocus) {
  if (layer.classList.contains('closing')) return;
  layer.classList.add('closing');
  setTimeout(() => {
    layer.remove();
    const layers = document.querySelectorAll('.sheet-layer');
    const top = layers[layers.length - 1] ?? document.querySelector('#app');
    if (top) top.inert = false;
    if (!layers.length) document.body.classList.remove('sheet-open');
    returnFocus?.focus?.({ preventScroll: true });
  }, CLOSE_MS);
}

/**
 * Opens a sheet that slides up from the bottom.
 *   title     header title
 *   body      element(s) for the sheet body (e.g. field rows)
 *   onSave    called on Save (or Enter); may be async; return false to keep the sheet open
 *   canSave   false to disable Save
 *   onDelete  if given, a Delete row is shown at the bottom (always confirmed first);
 *             return false to keep the sheet open
 *   focus     element to focus immediately (opens the keypad while the tap is still active)
 *   cancelLabel  null for a view-only sheet with just a Done-style button (saveLabel)
 *   onClose   called once when the sheet closes (saved, cancelled or deleted)
 * Returns { close }.
 */
export function openSheet({ title, body, saveLabel = 'Save', onSave, canSave = true, cancelLabel = 'Cancel', deleteLabel = 'Delete', deleteMessage, onDelete, onClose, focus }) {
  const returnFocus = document.activeElement;
  const titleId = `sheet-title-${Date.now()}`;
  const save = h('button', { class: 'sheet-save', type: 'submit', disabled: !canSave || !onSave }, saveLabel);
  const form = h('form', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, novalidate: true },
    h('div', { class: 'sheet-header' },
      cancelLabel ? h('button', { class: 'sheet-cancel', type: 'button', onClick: () => close() }, cancelLabel) : h('span'),
      h('h2', { class: 'sheet-title', id: titleId }, title),
      save),
    h('div', { class: 'sheet-body' },
      body,
      onDelete ? h('div', { class: 'list-group sheet-delete' },
        h('button', { class: 'row-button row-button-negative', type: 'button', onClick: confirmDelete }, deleteLabel)) : null));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    try {
      if ((await onSave()) !== false) close();
    } finally {
      save.disabled = false;
    }
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  const layer = openLayer(form, () => close());
  (focus ?? form.querySelector('.sheet-cancel') ?? save).focus({ preventScroll: true });

  let closed = false;
  function close() {
    closeLayer(layer, returnFocus);
    if (!closed) {
      closed = true;
      onClose?.();
    }
  }

  async function confirmDelete() {
    const ok = await confirmAction({ message: deleteMessage ?? 'This can’t be undone.', confirmLabel: deleteLabel });
    if (ok && (await onDelete()) !== false) close(); // false keeps the sheet open (e.g. to explain why not)
  }

  return { close, element: form };
}

/**
 * Asks for confirmation with an iOS-style action sheet. Resolves true or false.
 * destructive: the confirm button is red (delete, replace data).
 */
export function confirmAction({ message, confirmLabel = 'Delete', destructive = true }) {
  return new Promise((resolve) => {
    const returnFocus = document.activeElement;
    let layer;
    const finish = (value) => {
      closeLayer(layer, returnFocus);
      resolve(value);
    };
    const cancel = h('button', { class: 'action-cancel', type: 'button', onClick: () => finish(false) }, 'Cancel');
    const panel = h('div', {
      class: 'action-sheet', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': message,
      onKeydown: (event) => { if (event.key === 'Escape') finish(false); },
    },
    h('div', { class: 'action-group' },
      h('p', { class: 'action-message' }, message),
      h('button', { class: destructive ? 'action-destructive' : null, type: 'button', onClick: () => finish(true) }, confirmLabel)),
    cancel);
    layer = openLayer(panel, () => finish(false));
    cancel.focus({ preventScroll: true });
  });
}
