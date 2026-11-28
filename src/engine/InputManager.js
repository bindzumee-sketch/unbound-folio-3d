import { el } from '../ui/dom.js';
import { modalState } from '../ui/modalState.js';

const MOVE_KEYS = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right'
};
const ACTION_KEYS = new Set(['KeyE', 'Space', 'Enter']);
const STICK_RADIUS = 56;

export class InputManager {
  constructor(surface, { onJournal } = {}) {
    this.surface = surface;
    this.onJournal = onJournal;
    this.down = new Set();
    this.actionQueued = false;
    this.stick = { x: 0, y: 0 };
    this.yawDelta = 0;
    this.touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.dragPointer = null;

    this.handleKeyDown = (event) => this.keyDown(event);
    this.handleKeyUp = (event) => this.down.delete(event.code);
    this.handleBlur = () => this.down.clear();
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.bindDrag();
    if (this.touch) this.buildTouchControls();
  }

  typing(event) {
    return Boolean(event.target && event.target.closest && event.target.closest('textarea, input'));
  }

  keyDown(event) {
    if (this.typing(event) || modalState.count > 0) return;
    if (MOVE_KEYS[event.code] || ACTION_KEYS.has(event.code) || event.code === 'KeyQ' || event.code === 'KeyR') {
      event.preventDefault();
    }
    this.down.add(event.code);
    if (event.repeat) return;
    if (ACTION_KEYS.has(event.code)) this.actionQueued = true;
    if (event.code === 'KeyJ' && this.onJournal) this.onJournal();
  }

  bindDrag() {
    const surface = this.surface;
    this.onPointerDown = (event) => {
      if (this.dragPointer !== null || event.target.closest('.touch-pad, .touch-action, .hud-button, .dialogue-box, .choice')) return;
      this.dragPointer = event.pointerId;
      this.lastX = event.clientX;
    };
    this.onPointerMove = (event) => {
      if (event.pointerId !== this.dragPointer) return;
      this.yawDelta -= (event.clientX - this.lastX) * 0.006;
      this.lastX = event.clientX;
    };
    this.onPointerUp = (event) => {
      if (event.pointerId === this.dragPointer) this.dragPointer = null;
    };
    surface.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  buildTouchControls() {
    this.pad = el('div', 'touch-pad');
    this.knob = el('div', 'touch-knob');
    this.pad.append(this.knob);
    this.actionButton = el('div', 'touch-action', 'Act');
    this.surface.append(this.pad, this.actionButton);

    let stickPointer = null;
    const move = (event) => {
      const rect = this.pad.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dy);
      const scale = length > STICK_RADIUS ? STICK_RADIUS / length : 1;
      this.stick = { x: (dx * scale) / STICK_RADIUS, y: (dy * scale) / STICK_RADIUS };
      this.knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    };
    const release = (event) => {
      if (event.pointerId !== stickPointer) return;
      stickPointer = null;
      this.stick = { x: 0, y: 0 };
      this.knob.style.transform = 'translate(0, 0)';
    };
    this.pad.addEventListener('pointerdown', (event) => {
      stickPointer = event.pointerId;
      this.pad.setPointerCapture(event.pointerId);
      move(event);
    });
    this.pad.addEventListener('pointermove', (event) => {
      if (event.pointerId === stickPointer) move(event);
    });
    this.pad.addEventListener('pointerup', release);
    this.pad.addEventListener('pointercancel', release);
    this.actionButton.addEventListener('pointerdown', () => {
      this.actionQueued = true;
    });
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
      if (this.down.has('KeyR')) amount += delta * 1.8;
    }
    return amount;
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.surface.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    if (this.pad) this.pad.remove();
    if (this.actionButton) this.actionButton.remove();
  }
}
