import { el, button } from './dom.js';
import { SettingsStore } from '../core/SettingsStore.js';

export class Hud {
  constructor(parent, { onJournal, onMenu, onNexus, onVoice, onHint, onSideTasks, voiceAvailable }) {
    this.root = el('div', 'hud');
    const panel = el('div', 'hud-panel');
    this.title = el('div', 'hud-title');
    this.objective = el('div', 'hud-objective');
    this.counts = el('div', 'hud-counts');
    this.stats = el('div', 'hud-stats');
    this.statsBar = el('div', 'hud-xp');
    this.statsFill = el('div', 'hud-xp-fill');
    this.statsBar.append(this.statsFill);
    this.statsBar.setAttribute('role', 'progressbar');
    this.statsBar.setAttribute('aria-label', 'Experience to next level');
    panel.append(this.title, this.objective, this.counts, this.stats, this.statsBar);

    const buttons = el('div', 'hud-buttons');
    buttons.append(button('Journal', onJournal, 'hud-button'));
    if (onSideTasks) buttons.append(button('Side Tasks', onSideTasks, 'hud-button'));
    if (onHint) buttons.append(button('Hint', onHint, 'hud-button'));
    if (onNexus) buttons.append(button('Nexus', onNexus, 'hud-button'));
    if (voiceAvailable) {
      this.voiceButton = button('', () => {
        onVoice();
        this.refreshVoice();
      }, 'hud-button');
      buttons.append(this.voiceButton);
      this.refreshVoice();
    }
    buttons.append(button('Menu', onMenu, 'hud-button'));

    this.prompt = el('div', 'hud-prompt hidden');
    this.labels = new Map();
    this.labelLayer = el('div', 'label-layer');
    this.saveChip = el('div', 'save-chip');
    this.saveChip.setAttribute('role', 'status');
    this.compass = el('div', 'hud-compass hidden', '\u25B2');
    this.compass.setAttribute('aria-hidden', 'true');
    this.root.append(this.labelLayer, panel, buttons, this.prompt, this.compass, this.saveChip);
    parent.append(this.root);
  }

  refreshVoice() {
    if (this.voiceButton) this.voiceButton.textContent = `Voice: ${SettingsStore.get().voice ? 'On' : 'Off'}`;
  }

  setStats(info) {
    if (!info) return;
    this.stats.textContent = `${info.name}  |  Level ${info.level}  |  ${info.coins} coins`;
    this.statsFill.style.width = `${Math.round(info.ratio * 100)}%`;
    this.statsBar.setAttribute('aria-valuenow', String(Math.round(info.ratio * 100)));
    this.statsBar.title = `${info.into} / ${info.needed} XP to next level`;
  }

  setSaveStatus(info) {
    const text = { saving: 'Saving...', saved: 'Progress saved \u2713', error: 'Could not save \u2717' }[info.status];
    if (!text) return;
    this.saveChip.textContent = text;
    this.saveChip.classList.add('visible');
    clearTimeout(this.saveTimer);
    if (info.status !== 'saving') this.saveTimer = setTimeout(() => this.saveChip.classList.remove('visible'), 2200);
  }

  setTitle(text) {
    this.title.textContent = text;
  }

  setObjective(text) {
    this.objective.textContent = text;
  }

  setCounts(text) {
    this.counts.textContent = text || '';
  }

  setPrompt(info) {
    if (!info) {
      this.prompt.classList.add('hidden');
      return;
    }
    this.prompt.textContent = info.text;
    this.prompt.style.transform = `translate(${info.x}px, ${info.y}px) translate(-50%, -100%)`;
    this.prompt.classList.remove('hidden');
  }

  setCompass(info) {
    if (!info) {
      this.compass.classList.add('hidden');
      return;
    }
    this.compass.style.transform = `translate(${info.x}px, ${info.y}px) translate(-50%, -50%) rotate(${info.angle}rad)`;
    this.compass.classList.remove('hidden');
  }

  addLabel(id, text) {
    const label = el('div', 'npc-label', text);
    this.labelLayer.append(label);
    this.labels.set(id, label);
  }

  placeLabel(id, x, y, visible) {
    const label = this.labels.get(id);
    if (!label) return;
    label.style.display = visible ? 'block' : 'none';
    if (visible) label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }

  destroy() {
    this.root.remove();
  }
}
