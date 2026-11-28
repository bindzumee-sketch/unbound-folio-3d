import options from '../data/characters/kit-options.json';

const SAVE_KEY = 'unbound-folio:save';
const SAVE_VERSION = 1;
const DEFAULT_SCENE = 'IntroScene';

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const integerList = (value) => (Array.isArray(value) ? value.filter(Number.isInteger) : []);

export function defaultAppearance() {
  return {
    skin: options.skin[0],
    hair: options.hair[0],
    outfit: options.outfit[0],
    accent: options.accent[0],
    hairStyle: options.hairStyles[0].id
  };
}

function sanitizeAppearance(raw) {
  const fallback = defaultAppearance();
  const source = isPlainObject(raw) ? raw : {};
  const pick = (key) => (options[key].includes(source[key]) ? source[key] : fallback[key]);
  return {
    skin: pick('skin'),
    hair: pick('hair'),
    outfit: pick('outfit'),
    accent: pick('accent'),
    hairStyle: options.hairStyles.some((style) => style.id === source.hairStyle) ? source.hairStyle : fallback.hairStyle
  };
}

function sanitize(raw) {
  if (!isPlainObject(raw) || raw.version !== SAVE_VERSION) return null;
  const progress = isPlainObject(raw.progress) ? raw.progress : {};
  return {
    version: SAVE_VERSION,
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
    appearance: sanitizeAppearance(raw.appearance),
    progress: {
      scene: typeof progress.scene === 'string' ? progress.scene : DEFAULT_SCENE,
      completedRealms: integerList(progress.completedRealms),
      shards: integerList(progress.shards),
      flags: isPlainObject(progress.flags) ? progress.flags : {},
      reflections: isPlainObject(progress.reflections) ? progress.reflections : {}
    }
  };
}

export const SaveSystem = {
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? sanitize(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  },

  hasSave() {
    return this.load() !== null;
  },

  create(appearance) {
    const now = Date.now();
    const save = sanitize({ version: SAVE_VERSION, createdAt: now, updatedAt: now, appearance, progress: {} });
    return this.write(save) ? save : null;
  },

  write(save) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...save, updatedAt: Date.now() }));
      return true;
    } catch {
      return false;
    }
  },

  update(mutate) {
    const save = this.load();
    if (!save) return null;
    mutate(save);
    return this.write(save) ? save : null;
  },

  clear() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      return;
    }
  }
};
