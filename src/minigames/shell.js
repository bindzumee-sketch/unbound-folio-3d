import { el } from '../ui/dom.js';
import { trackModal } from '../ui/modalState.js';
import { audio } from '../audio/AudioEngine.js';

export function openGame(title) {
  const root = el('div', 'overlay');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', title);
  const panel = el('div', 'overlay-panel modal-wide');
  root.append(panel);
  document.body.append(root);
  const release = trackModal();
  panel.append(el('h2', '', title));
  return {
    panel,
    close() {
      root.remove();
      release();
    }
  };
}

export function createMeter(label, className = '') {
  const node = el('div', `meter ${className}`.trim());
  const bar = el('div', 'meter-bar');
  const fill = el('div', 'meter-fill');
  bar.append(fill);
  const value = el('span', '', '0%');
  node.append(el('span', '', label), bar, value);
  return {
    node,
    set(amount, max = 100) {
      const percent = Math.max(0, Math.min(100, (amount / max) * 100));
      fill.style.width = `${percent}%`;
      value.textContent = `${Math.round(percent)}%`;
    }
  };
}

export function optionButton(text, onClick, className = 'game-option') {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', () => {
    onClick(node);
    if (node.classList.contains('correct')) audio.sfx('correct');
    else if (node.classList.contains('wrong')) audio.sfx('wrong');
  });
  return node;
}

export function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const percent = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);
