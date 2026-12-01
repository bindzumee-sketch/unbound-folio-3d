import { el, button } from './dom.js';
import { SettingsStore } from '../core/SettingsStore.js';

export class Hud {
  constructor(parent, { onJournal, onMenu, onNexus, onVoice, voiceAvailable }) {
    this.root = el('div', 'hud');
    const panel = el('div', 'hud-panel');
    this.title = el('div', 'hud-title');
    this.objective = el('div', 'hud-objective');
    this.counts = el('div', 'hud-counts');
    panel.append(this.title, this.objective, this.counts);

    const buttons = el('div', 'hud-buttons');
    buttons.append(button('Journal', onJournal, 'hud-button'));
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
    this.root.append(this.labelLayer, panel, buttons, this.prompt);
    parent.append(this.root);
  }

  refreshVoice() {
    if (this.voiceButton) this.voiceButton.textContent = `Voice: ${SettingsStore.get().voice ? 'On' : 'Off'}`;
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
