const SETTINGS_KEY = 'unbound-folio:settings';

function systemPrefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function defaults() {
  return { reducedMotion: systemPrefersReducedMotion() };
}

export const SettingsStore = {
  get() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY));
      const base = defaults();
      return { reducedMotion: typeof raw?.reducedMotion === 'boolean' ? raw.reducedMotion : base.reducedMotion };
    } catch {
      return defaults();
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
  }
};
