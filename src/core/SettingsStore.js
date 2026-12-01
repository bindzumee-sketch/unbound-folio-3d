const SETTINGS_KEY = 'unbound-folio:settings';
const VOICE_RATES = [0.85, 1, 1.15];

function systemPrefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function defaults() {
  return { reducedMotion: systemPrefersReducedMotion(), voice: true, voiceRate: 1 };
}

export const SettingsStore = {
  get() {
    const base = defaults();
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY));
      return {
        reducedMotion: typeof raw?.reducedMotion === 'boolean' ? raw.reducedMotion : base.reducedMotion,
        voice: typeof raw?.voice === 'boolean' ? raw.voice : base.voice,
        voiceRate: VOICE_RATES.includes(raw?.voiceRate) ? raw.voiceRate : base.voiceRate
      };
    } catch {
      return base;
    }
  },

  set(key, value) {
    const next = { ...this.get(), [key]: value };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      return next;
    }
    return next;
  },

  cycleVoiceRate() {
    const index = VOICE_RATES.indexOf(this.get().voiceRate);
    return this.set('voiceRate', VOICE_RATES[(index + 1) % VOICE_RATES.length]);
  }
};
