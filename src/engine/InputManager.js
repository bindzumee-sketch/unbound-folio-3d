import { el } from '../ui/dom.js';
import { modalState } from '../ui/modalState.js';
import { CAMERA, keyboardYawDirection, keyboardZoomDirection } from '../world/CameraView.js';

const ACTION_KEYS = new Set(['Space', 'Enter', 'KeyF']);
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'Minus', 'Equal', 'NumpadAdd', 'NumpadSubtract', 'Space', 'Enter', 'KeyF']);
const STICK_RADIUS = 58;
const DEAD_ZONE = 0.12;
const UI_SELECTOR = '.hud-button, .hud-panel, .touch-action, .touch-rotate, .touch-zoom, .dialogue-box, .choice, .overlay';

// `navigator` does not exist in every Node version the tests run on, so never touch it unguarded.
const hasNavigator = () => typeof navigator !== 'undefined' && navigator !== null;

export class InputManager {
  constructor(surface, { onJournal } = {}) {
    this.surface = surface;
    this.onJournal = onJournal;
    this.down = new Set();
    this.actionQueued = false;
    this.stick = { x: 0, y: 0 };
    this.yawDelta = 0;
    this.rotateHeld = 0;
    this.zoomHeld = 0;
    this.zoomDelta = 0;
    this.pinchDistance = null;
    this.pointers = new Map();
    this.stickPointer = null;
    this.touch = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (hasNavigator() && navigator.maxTouchPoints > 0);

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
    this.onWheel = (event) => this.wheel(event);
    surface.addEventListener('wheel', this.onWheel, { passive: false });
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
    this.zoomHeld = 0;
    this.pinchDistance = null;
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
    this.pointers.set(event.pointerId, { role: 'look', lastX: event.clientX, x: event.clientX, y: event.clientY });
    // A second finger starts a brand new pinch from its own spacing, never from an earlier one.
    const looks = [...this.pointers.values()].filter((entry) => entry.role === 'look');
    this.pinchDistance = looks.length >= 2 ? Math.hypot(looks[0].x - looks[1].x, looks[0].y - looks[1].y) : null;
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
      info.x = event.clientX;
      info.y = event.clientY;
      const looks = [...this.pointers.values()].filter((entry) => entry.role === 'look');
      if (looks.length >= 2) {
        const distance = Math.hypot(looks[0].x - looks[1].x, looks[0].y - looks[1].y);
        if (this.pinchDistance !== null) this.zoomDelta -= (distance - this.pinchDistance) * 0.03;
        this.pinchDistance = distance;
        looks.forEach((entry) => {
          entry.lastX = entry.x;
        });
        return;
      }
      this.pinchDistance = null;
      this.yawDelta -= (event.clientX - info.lastX) * 0.006;
      info.lastX = event.clientX;
    }
  }

  wheel(event) {
    if (event.target.closest && event.target.closest(UI_SELECTOR)) return;
    event.preventDefault();
    this.zoomDelta += Math.sign(event.deltaY) * 0.7;
  }

  pointerUp(event) {
    const info = this.pointers.get(event.pointerId);
    if (!info) return;
    this.pointers.delete(event.pointerId);
    if (info.role === 'look') {
      // Ending a pinch: forget its distance so the next pinch starts from its own spacing
      // (a stale value made the zoom lurch), and re-anchor any finger left behind.
      this.pinchDistance = null;
      this.pointers.forEach((entry) => {
        if (entry.role === 'look') entry.lastX = entry.x;
      });
    }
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
      if (hasNavigator() && navigator.vibrate) navigator.vibrate(15);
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
    const zoom = (label, direction, className, name) => {
      const node = el('div', `touch-zoom ${className}`, label);
      node.setAttribute('role', 'button');
      node.setAttribute('aria-label', name);
      const stop = () => {
        if (this.zoomHeld === direction) this.zoomHeld = 0;
      };
      node.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.zoomHeld = direction;
      });
      node.addEventListener('pointerup', stop);
      node.addEventListener('pointercancel', stop);
      node.addEventListener('pointerleave', stop);
      return node;
    };
    this.zoomInButton = zoom('+', -1, 'zoom-in', 'Zoom in');
    this.zoomOutButton = zoom('\u2212', 1, 'zoom-out', 'Zoom out');
    this.surface.append(this.zoomInButton, this.zoomOutButton);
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
    if (modalState.count === 0) amount += (keyboardYawDirection(this.down) + this.rotateHeld) * CAMERA.yawRate * delta;
    return amount;
  }

  /** Positive zooms out, negative zooms in. */
  consumeZoom(delta) {
    let amount = this.zoomDelta;
    this.zoomDelta = 0;
    if (modalState.count === 0) amount += (keyboardZoomDirection(this.down) + this.zoomHeld) * CAMERA.zoomRate * delta;
    return amount;
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.surface.removeEventListener('pointerdown', this.onPointerDown);
    this.surface.removeEventListener('contextmenu', this.handleContextMenu);
    this.surface.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    [this.pad, this.actionButton, this.rotateLeft, this.rotateRight, this.zoomInButton, this.zoomOutButton].forEach((node) => {
      if (node) node.remove();
    });
  }
}
