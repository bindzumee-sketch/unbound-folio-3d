import { el, button } from './dom.js';
import { trackModal } from './modalState.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { showToast } from './Toast.js';

function openModal(className) {
  const root = el('div', 'overlay');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const panel = el('div', `overlay-panel ${className || ''}`.trim());
  root.append(panel);
  document.body.append(root);
  const release = trackModal();
  const close = () => {
    root.remove();
    release();
  };
  return { root, panel, close };
}

export function confirmDialog({ message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', onConfirm }) {
  const { panel, close } = openModal('modal-small');
  const actions = el('div', 'overlay-nav');
  actions.append(
    button(cancelLabel, close, 'overlay-button'),
    button(confirmLabel, () => {
      close();
      onConfirm();
    }, 'overlay-button overlay-primary')
  );
  panel.append(el('p', 'overlay-body', message), actions);
}

export function showJournal({ steps, notes }, onClose) {
  const { panel, close } = openModal('modal-wide');
  const columns = el('div', 'journal-columns');
  const stepColumn = el('div');
  stepColumn.append(el('h3', '', 'Quest Steps'));
  steps.forEach((step) => stepColumn.append(el('p', 'journal-step', `${step.done ? '[x]' : '[ ]'} ${step.text}`)));
  const noteColumn = el('div');
  noteColumn.append(el('h3', '', 'Sensory Notes'));
  if (!notes.length) noteColumn.append(el('p', 'overlay-note', 'No notes collected yet.'));
  notes.forEach((note) => noteColumn.append(el('p', 'journal-note', `${note.category.toUpperCase()}: ${note.phrase}`)));
  columns.append(stepColumn, noteColumn);
  const actions = el('div', 'overlay-nav');
  actions.append(
    button('Close', () => {
      close();
      if (onClose) onClose();
    }, 'overlay-button overlay-primary')
  );
  panel.append(el('h2', '', 'Quest Journal'), columns, actions);
}

export function showAward({ title, lines, buttons }) {
  const { panel, close } = openModal('modal-small');
  const shard = el('div', 'shard');
  const actions = el('div', 'overlay-nav');
  buttons.forEach((spec) => {
    actions.append(
      button(spec.label, () => {
        close();
        spec.onClick();
      }, spec.primary ? 'overlay-button overlay-primary' : 'overlay-button')
    );
  });
  panel.append(shard, el('h2', 'award-title', title));
  lines.forEach((line) => panel.append(el('p', 'overlay-body', line)));
  panel.append(actions);
}

export function showArchive({ rows, overall }) {
  const { panel, close } = openModal('modal-wide');
  panel.append(el('h2', '', 'Folio Archive'), el('p', 'overlay-sub', `Overall analytical accuracy: ${overall}%`));
  rows.forEach((row) => {
    const status = row.accuracy === null ? row.status : `${row.status}, ${row.accuracy}% accuracy`;
    panel.append(el('h3', '', row.title), el('p', 'overlay-note', status));
    if (row.reflection) panel.append(el('p', 'journal-note', `Reflection: ${row.reflection}`));
  });
  const actions = el('div', 'overlay-nav');
  actions.append(button('Close', close, 'overlay-button overlay-primary'));
  panel.append(actions);
}

export function showPauseMenu({ onNexus, onMenu, onSettings }) {
  const { panel, close } = openModal('modal-small');
  panel.append(el('h2', '', 'Paused'));
  const list = el('div', 'game-options');
  list.append(
    button('Resume', close, 'game-option'),
    button('Save Progress Now', async () => {
      await SaveSystem.flush();
      showToast(SaveSystem.info().status === 'error' ? 'Could not save. Try exporting your save from Settings.' : 'Progress saved.', 2200);
    }, 'game-option')
  );
  if (onNexus) {
    list.append(button('Return to the Nexus', () => {
      close();
      onNexus();
    }, 'game-option'));
  }
  if (onSettings) {
    list.append(button('Settings', () => {
      close();
      onSettings();
    }, 'game-option'));
  }
  list.append(button('Main Menu', () => {
    close();
    onMenu();
  }, 'game-option'));
  panel.append(list, el('p', 'overlay-note', 'Progress is saved automatically after each step.'));
  list.firstChild.focus();
}
