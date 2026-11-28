import { el } from './dom.js';

export class Dialogue {
  constructor(parent) {
    this.active = false;
    this.mode = null;
    this.queue = [];
    this.index = 0;
    this.onDone = null;
    this.timer = null;
    this.full = '';
    this.typed = 0;

    this.root = el('div', 'dialogue hidden');
    this.choices = el('div', 'dialogue-choices');
    this.box = el('div', 'dialogue-box');
    this.name = el('div', 'dialogue-name');
    this.text = el('div', 'dialogue-text');
    this.hint = el('div', 'dialogue-hint');
    this.box.append(this.name, this.text, this.hint);
    this.box.addEventListener('pointerup', () => this.advance());
    this.root.append(this.choices, this.box);
    parent.append(this.root);
  }

  show(lines, onDone) {
    this.stopTyping();
    this.queue = lines;
    this.index = 0;
    this.onDone = onDone || null;
    this.active = true;
    this.mode = 'lines';
    this.choices.replaceChildren();
    this.root.classList.remove('hidden');
    this.showLine();
  }

  showLine() {
    const line = this.queue[this.index];
    this.name.textContent = line.speaker;
    this.full = line.text;
    this.typed = 0;
    this.text.textContent = '';
    this.hint.textContent = '';
    this.timer = setInterval(() => {
      this.typed += 2;
      this.text.textContent = this.full.slice(0, this.typed);
      if (this.typed >= this.full.length) this.finishTyping();
    }, 16);
  }

  finishTyping() {
    this.stopTyping();
    this.text.textContent = this.full;
    this.hint.textContent = 'Tap or press E to continue';
  }

  stopTyping() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  advance() {
    if (!this.active || this.mode !== 'lines') return;
    if (this.timer) {
      this.finishTyping();
      return;
    }
    this.index += 1;
    if (this.index >= this.queue.length) {
      const done = this.onDone;
      this.close();
      if (done) done();
    } else {
      this.showLine();
    }
  }

  choose({ speaker, prompt, options }, onPick) {
    this.stopTyping();
    this.active = true;
    this.mode = 'choice';
    this.root.classList.remove('hidden');
    this.name.textContent = speaker;
    this.text.textContent = prompt;
    this.hint.textContent = 'Choose a line';
    this.choices.replaceChildren();
    options.forEach((option) => {
      const choice = el('button', 'choice', option.label);
      choice.type = 'button';
      choice.addEventListener('click', () => {
        this.close();
        onPick(option.value);
      });
      this.choices.append(choice);
    });
  }

  close() {
    this.stopTyping();
    this.active = false;
    this.mode = null;
    this.root.classList.add('hidden');
    this.choices.replaceChildren();
  }

  destroy() {
    this.stopTyping();
    this.root.remove();
  }
}
