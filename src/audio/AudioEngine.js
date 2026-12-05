import { SettingsStore } from '../core/SettingsStore.js';

const midi = (note) => 440 * 2 ** ((note - 69) / 12);

const TRACKS = {
  menu: { root: 50, scale: [0, 2, 3, 5, 7, 9, 10], tempo: 64, mood: 'calm' },
  nexus: { root: 57, scale: [0, 3, 5, 7, 10], tempo: 60, mood: 'calm' },
  1: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], tempo: 56, mood: 'calm' },
  2: { root: 53, scale: [0, 2, 4, 6, 7, 9, 11], tempo: 62, mood: 'tender' },
  3: { root: 48, scale: [0, 2, 3, 5, 7, 8, 11], tempo: 50, mood: 'eerie' },
  4: { root: 55, scale: [0, 2, 4, 5, 7, 9, 10], tempo: 76, mood: 'lively' },
  5: { root: 55, scale: [0, 2, 4, 7, 9], tempo: 70, mood: 'lively' },
  6: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], tempo: 58, mood: 'calm' },
  7: { root: 50, scale: [0, 2, 4, 5, 7, 9, 11], tempo: 72, mood: 'tender' }
};

const AMBIENCE = { 1: 'wind', 2: 'crickets', 3: 'fog', 4: 'water', 5: 'birds', 6: 'wind', 7: 'fire', nexus: 'hush' };

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.trackId = null;
    this.ambientId = null;
    this.musicTimer = null;
    this.step = 0;
    this.ambientNodes = [];
    this.ambientTimer = null;
    SettingsStore.onChange(() => this.applyVolumes());
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend();
        else if (this.enabled) this.ctx.resume();
      });
    }
  }

  get supported() {
    return typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
  }

  enable() {
    if (!this.supported) return false;
    if (!this.ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Context();
      this.master = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise();
    }
    this.ctx.resume();
    this.enabled = true;
    this.applyVolumes();
    if (this.trackId !== null) this.startMusic();
    if (this.ambientId !== null) this.startAmbient();
    return true;
  }

  makeNoise() {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const { musicVolume, sfxVolume, muted } = SettingsStore.get();
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.05);
    this.musicGain.gain.setTargetAtTime(musicVolume * 0.5, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(sfxVolume, now, 0.05);
  }

  get audible() {
    return this.enabled && this.ctx && !SettingsStore.get().muted;
  }

  tone(freq, start, duration, { type = 'sine', gain = 0.2, bus = 'sfx', glideTo = null, attack = 0.01 } = {}) {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(bus === 'music' ? this.musicGain : this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  noiseBurst(start, duration, { freq = 800, gain = 0.1, bus = 'sfx', q = 1 } = {}) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(env);
    env.connect(bus === 'music' ? this.musicGain : this.sfxGain);
    source.start(start, Math.random());
    source.stop(start + duration + 0.05);
  }

  sfx(name, pitch = 1) {
    if (!this.audible) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'click':
        this.tone(740 * pitch, t, 0.05, { type: 'square', gain: 0.05 });
        break;
      case 'step':
        this.noiseBurst(t, 0.08, { freq: 300 + Math.random() * 120, gain: 0.05, q: 0.7 });
        break;
      case 'interact':
        this.tone(520, t, 0.09, { type: 'triangle', gain: 0.12 });
        this.tone(780, t + 0.07, 0.12, { type: 'triangle', gain: 0.12 });
        break;
      case 'type':
        this.tone(300 * pitch, t, 0.03, { type: 'square', gain: 0.025 });
        break;
      case 'correct':
        [523, 659, 784].forEach((f, i) => this.tone(f, t + i * 0.07, 0.18, { type: 'triangle', gain: 0.13 }));
        break;
      case 'wrong':
        this.tone(220, t, 0.25, { type: 'sawtooth', gain: 0.08, glideTo: 150 });
        break;
      case 'success':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.1, 0.3, { type: 'triangle', gain: 0.14 }));
        break;
      case 'defeat':
        [392, 330, 262].forEach((f, i) => this.tone(f, t + i * 0.18, 0.4, { type: 'sawtooth', gain: 0.07 }));
        break;
      case 'reward':
        this.tone(988, t, 0.1, { type: 'square', gain: 0.07 });
        this.tone(1319, t + 0.08, 0.3, { type: 'square', gain: 0.07 });
        break;
      case 'achievement':
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, t + i * 0.09, 0.5, { type: 'triangle', gain: 0.12 }));
        this.noiseBurst(t + 0.4, 0.6, { freq: 6000, gain: 0.04, q: 2 });
        break;
      case 'portal':
        this.tone(200, t, 1.0, { type: 'sine', gain: 0.15, glideTo: 900 });
        this.tone(300, t, 1.0, { type: 'triangle', gain: 0.08, glideTo: 1200 });
        break;
      case 'levelup':
        [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.08, 0.35, { type: 'square', gain: 0.06 }));
        break;
      default:
        break;
    }
  }

  setMusic(trackId) {
    if (trackId === this.trackId) return;
    this.trackId = trackId;
    this.stopMusic();
    if (this.audible || this.enabled) this.startMusic();
  }

  startMusic() {
    this.stopMusic();
    if (!this.ctx || this.trackId === null || !TRACKS[this.trackId]) return;
    const track = TRACKS[this.trackId];
    const beat = 60 / track.tempo;
    this.step = 0;
    const schedule = () => {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime + 0.05;
      const degree = (offset) => track.scale[((offset % track.scale.length) + track.scale.length) % track.scale.length];
      if (this.step % 8 === 0) {
        const base = [0, 3, 4, 2][(this.step / 8) % 4];
        [0, 2, 4].forEach((interval) => {
          const note = track.root + degree(base + interval) + (base + interval >= track.scale.length ? 12 : 0);
          this.tone(midi(note), t, beat * 7.5, { type: 'sine', gain: 0.07, bus: 'music', attack: beat * 1.2 });
        });
      }
      if (this.step % 2 === 0 || track.mood === 'lively') {
        const pick = Math.floor(Math.random() * track.scale.length);
        const octave = Math.random() < 0.3 ? 24 : 12;
        this.tone(midi(track.root + octave + degree(pick)), t, beat * 1.6, { type: 'triangle', gain: 0.06, bus: 'music', attack: 0.02 });
      }
      this.step += 1;
    };
    schedule();
    this.musicTimer = setInterval(schedule, beat * 500);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  setAmbient(id) {
    const key = AMBIENCE[id] ? id : null;
    if (key === this.ambientId) return;
    this.ambientId = key;
    this.stopAmbient();
    if (this.enabled) this.startAmbient();
  }

  startAmbient() {
    this.stopAmbient();
    if (!this.ctx || this.ambientId === null) return;
    const kind = AMBIENCE[this.ambientId];
    const base = { wind: [400, 0.05], fog: [250, 0.05], water: [700, 0.03], fire: [1200, 0.025], hush: [200, 0.02], crickets: [300, 0.01], birds: [500, 0.012] }[kind];
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = base[0];
    const gain = this.ctx.createGain();
    gain.gain.value = base[1];
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = kind === 'water' ? 0.35 : 0.12;
    lfoGain.gain.value = base[1] * 0.6;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    source.start();
    lfo.start();
    this.ambientNodes = [source, lfo];
    this.ambientTimer = setInterval(() => this.ambientEvent(kind), kind === 'fire' ? 400 : 1800);
  }

  ambientEvent(kind) {
    if (!this.audible) return;
    const t = this.ctx.currentTime;
    if (kind === 'crickets') {
      for (let i = 0; i < 3; i += 1) this.tone(4200, t + i * 0.09, 0.05, { type: 'sine', gain: 0.012, bus: 'music' });
    } else if (kind === 'birds' && Math.random() < 0.7) {
      const f = 1800 + Math.random() * 1200;
      this.tone(f, t, 0.12, { type: 'sine', gain: 0.03, bus: 'music', glideTo: f * 1.4 });
      this.tone(f * 1.2, t + 0.14, 0.1, { type: 'sine', gain: 0.03, bus: 'music', glideTo: f });
    } else if (kind === 'fire') {
      this.noiseBurst(t, 0.05, { freq: 2500 + Math.random() * 2000, gain: 0.04, bus: 'music', q: 2 });
    }
  }

  stopAmbient() {
    this.ambientNodes.forEach((node) => {
      try {
        node.stop();
      } catch {
        return;
      }
    });
    this.ambientNodes = [];
    if (this.ambientTimer) clearInterval(this.ambientTimer);
    this.ambientTimer = null;
  }
}

export const audio = new AudioEngine();

export function scene(kind, id) {
  if (kind === 'menu') {
    audio.setMusic('menu');
    audio.setAmbient(null);
  } else if (kind === 'nexus') {
    audio.setMusic('nexus');
    audio.setAmbient('nexus');
  } else if (kind === 'realm') {
    audio.setMusic(id);
    audio.setAmbient(id);
  }
}
