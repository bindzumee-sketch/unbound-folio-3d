import { el } from './dom.js';

export function showToast(message, duration = 3200) {
  const toast = el('div', 'toast', message);
  document.body.append(toast);
  requestAnimationFrame(() => toast.classList.add('toast-visible'));
  setTimeout(() => {
    toast.classList.remove('toast-visible');
    setTimeout(() => toast.remove(), 400);
  }, duration);
}
