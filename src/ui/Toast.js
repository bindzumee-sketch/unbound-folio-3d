import { el } from './dom.js';

function container() {
  let node = document.getElementById('toasts');
  if (!node) {
    node = el('div', 'toast-stack');
    node.id = 'toasts';
    node.setAttribute('role', 'status');
    node.setAttribute('aria-live', 'polite');
    document.body.append(node);
  }
  return node;
}

export function showToast(message, duration = 3200, kind = '') {
  const toast = el('div', `toast ${kind}`.trim(), message);
  container().append(toast);
  requestAnimationFrame(() => toast.classList.add('toast-visible'));
  setTimeout(() => {
    toast.classList.remove('toast-visible');
    setTimeout(() => toast.remove(), 400);
  }, duration);
}
