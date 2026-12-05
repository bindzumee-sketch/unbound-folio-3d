import { el } from '../ui/dom.js';
import { modalState } from '../ui/modalState.js';

const ACTION_KEYS = new Set(['Space', 'Enter', 'KeyF']);
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'Space', 'Enter', 'KeyF']);
const STICK_RADIUS = 58;
const DEAD_ZONE = 0.12;
const UI_SELECTOR = '.hud-button, .hud-panel, .touch-action, .touch-rotate, .dialogue-box, .choice, .overlay';

export class InputManager {
  constructor(surface, { onJournal } = {}) {
    this.surface = surface;
    this.onJournal = onJournal;
    this.down = new Set();
    this.actionQueued = false;
    this.stick = { x: 0, y: 0 };
    this.yawDelta = 0;
    this.rotateHeld = 0;
    this.pointers = new Map();
    this.stickPointer = null;
    this.touch = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;

    this.handleKeyDown = (event) => this.keyDown(event);
    this.handleKeyUp = (event) => this.down.delete(event.code);
    this.handleBlur = () => this.reset();
    this.handleContextMenu = (event) => event.preventDefault();
    this.onPointerDown = (event) => this.pointerDown(event);
    this.onPointerMove = (event) => this.pointerMove(event);
    this.onPointerUp = (event) => this.pointerUp(event);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    surface.addEventListener('pointerdown', this.onPointerDown);
    surface.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);

    if (this.touch) this.buildTouchControls();
  }

  reset() {
    this.down.clear();
    this.stick = { x: 0, y: 0 };
    this.stickPointer = null;
    this.pointers.clear();
    this.rotateHeld = 0;
    if (this.pad) this.pad.classList.remove('active');
  }

  typing(event) {
    return Boolean(event.target && event.target.closest && event.target.closest('textarea, input'));
  }

  keyDown(event) {
    if (this.typing(event) || modalState.count > 0) return;
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    this.down.add(event.code);
    if (event.repeat) return;
    if (ACTION_KEYS.has(event.code)) this.actionQueued = true;
    if (event.code === 'KeyJ' && this.onJournal) this.onJournal();
  }

  pointerDown(event) {
    if (event.target.closest(UI_SELECTOR) || this.pointers.has(event.pointerId)) return;
    const rect = this.surface.getBoundingClientRect();
    const onLeft = event.clientX - rect.left < rect.width * 0.45;
    if (event.pointerType === 'touch' && onLeft && this.stickPointer === null) {
      this.stickPointer = event.pointerId;
      this.pointers.set(event.pointerId, { role: 'stick', originX: event.clientX, originY: event.clientY });
      this.showPad(event.clientX, event.clientY, rect);
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointers.set(event.pointerId, { role: 'look', lastX: event.clientX });
  }

  pointerMove(event) {
    const info = this.pointers.get(event.pointerId);
    if (!info) return;
    if (info.role === 'stick') {
      const dx = event.clientX - info.originX;
      const dy = event.clientY - info.originY;
      const length = Math.hypot(dx, dy);
      const scale = length > STICK_RADIUS ? STICK_RADIUS / length : 1;
      const x = (dx * scale) / STICK_RADIUS;
      const y = (dy * scale) / STICK_RADIUS;
      this.stick = Math.hypot(x, y) < DEAD_ZONE ? { x: 0, y: 0 } : { x, y };
      if (this.knob) this.knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    } else {
      this.yawDelta -= (event.clientX - info.lastX) * 0.006;
      info.lastX = event.clientX;
    }
  }

  pointerUp(event) {
    const info = this.pointers.get(event.pointerId);
    if (!info) return;
    this.pointers.delete(event.pointerId);
    if (info.role === 'stick') {
      this.stickPointer = null;
      this.stick = { x: 0, y: 0 };
      this.hidePad();
    }
  }

  showPad(x, y, rect) {
    if (!this.pad) return;
    const left = Math.min(Math.max(x - rect.left, 70), rect.width - 70);
    const top = Math.min(Math.max(y - rect.top, 70), rect.height - 70);
    this.pad.style.left = `${left}px`;
    this.pad.style.top = `${top}px`;
    this.pad.style.bottom = 'auto';
    this.pad.classList.add('active');
  }

  hidePad() {
    if (!this.pad) return;
    this.pad.classList.remove('active');
    this.pad.style.left = '';
    this.pad.style.top = '';
    this.pad.style.bottom = '';
    this.knob.style.transform = 'translate(0, 0)';
  }

  buildTouchControls() {
    this.pad = el('div', 'touch-pad');
    this.knob = el('div', 'touch-knob');
    this.pad.append(this.knob);

    this.actionButton = el('div', 'touch-action', 'Act');
    this.actionButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.actionQueued = true;
      if (navigator.vibrate) navigator.vibrate(15);
    });
    const rotate = (label, direction, className) => {
      const node = el('div', `touch-rotate ${className}`, label);
      const stop = () => {
        if (this.rotateHeld === direction) this.rotateHeld = 0;
      };
      node.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.rotateHeld = direction;
      });
      node.addEventListener('pointerup', stop);
      node.addEventListener('pointercancel', stop);
      node.addEventListener('pointerleave', stop);
      return node;
    };
    this.rotateLeft = rotate('\u25C0', -1, 'rotate-left');
    this.rotateRight = rotate('\u25B6', 1, 'rotate-right');
    this.surface.append(this.pad, this.actionButton, this.rotateLeft, this.rotateRight);
  }

  get vector() {
    if (modalState.count > 0) return { x: 0, y: 0 };
    const x = (this.down.has('KeyD') || this.down.has('ArrowRight') ? 1 : 0) - (this.down.has('KeyA') || this.down.has('ArrowLeft') ? 1 : 0);
    const y = (this.down.has('KeyS') || this.down.has('ArrowDown') ? 1 : 0) - (this.down.has('KeyW') || this.down.has('ArrowUp') ? 1 : 0);
    if (x || y) {
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    }
    return { ...this.stick };
  }

  consumeAction() {
    const queued = this.actionQueued;
    this.actionQueued = false;
    return queued;
  }

  consumeYaw(delta) {
    let amount = this.yawDelta;
    this.yawDelta = 0;
    if (modalState.count === 0) {
      if (this.down.has('KeyQ')) amount -= delta * 1.8;
      if (this.down.has('KeyE')) amount += delta * 1.8;
      amount += this.rotateHeld * delta * 1.8;
    }
    return amount;
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.surface.removeEventListener('pointerdown', this.onPointerDown);
    this.surface.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    [this.pad, this.actionButton, this.rotateLeft, this.rotateRight].forEach((node) => {
      if (node) node.remove();
    });
  }
}
