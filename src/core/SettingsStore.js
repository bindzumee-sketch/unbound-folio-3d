const SETTINGS_KEY = 'unbound-folio:settings';
export const VOICE_RATES = [0.85, 1, 1.15];
export const TEXT_SCALES = [1, 1.15, 1.3];

const clamp01 = (value, fallback) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);

function systemPrefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function defaults() {
  return {
    reducedMotion: systemPrefersReducedMotion(),
    voice: true,
    voiceRate: 1,
    musicVolume: 0.5,
    sfxVolume: 0.7,
    muted: false,
    textScale: 1,
    highContrast: false,
    cloudEnabled: false,
    serverUrl: ''
  };
}

function sanitize(raw) {
  const base = defaults();
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    reducedMotion: typeof source.reducedMotion === 'boolean' ? source.reducedMotion : base.reducedMotion,
    voice: typeof source.voice === 'boolean' ? source.voice : base.voice,
    voiceRate: VOICE_RATES.includes(source.voiceRate) ? source.voiceRate : base.voiceRate,
    musicVolume: clamp01(source.musicVolume, base.musicVolume),
    sfxVolume: clamp01(source.sfxVolume, base.sfxVolume),
    muted: typeof source.muted === 'boolean' ? source.muted : base.muted,
    textScale: TEXT_SCALES.includes(source.textScale) ? source.textScale : base.textScale,
    highContrast: typeof source.highContrast === 'boolean' ? source.highContrast : base.highContrast,
    cloudEnabled: typeof source.cloudEnabled === 'boolean' ? source.cloudEnabled : base.cloudEnabled,
    serverUrl: typeof source.serverUrl === 'string' ? source.serverUrl.trim().slice(0, 200) : base.serverUrl
  };
}

const listeners = new Set();

export const SettingsStore = {
  get() {
    try {
      return sanitize(JSON.parse(localStorage.getItem(SETTINGS_KEY)));
    } catch {
      return defaults();
    }
  },

  set(key, value) {
    const next = sanitize({ ...this.get(), [key]: value });
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      listeners.forEach((listener) => listener(next, key));
      return next;
    }
    listeners.forEach((listener) => listener(next, key));
    return next;
  },

  cycle(key, values) {
    const index = values.indexOf(this.get()[key]);
    return this.set(key, values[(index + 1) % values.length]);
  },

  cycleVoiceRate() {
    return this.cycle('voiceRate', VOICE_RATES);
  },

  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
};
