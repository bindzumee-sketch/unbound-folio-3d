import { resolveAppearance } from './Appearance.js';
import { cleanName, cleanPronouns, cleanPart } from './Profile.js';
import { createIndexedDbBackend, createMemoryBackend } from './storage.js';

export const SAVE_VERSION = 2;
const SAVE_KEY = 'unbound-folio:save';
const BACKUP_KEY = 'unbound-folio:save-corrupt-backup';
const DEFAULT_SCENE = 'IntroScene';

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const integerList = (value) => (Array.isArray(value) ? value.filter(Number.isInteger) : []);
const stringList = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []);
const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

function record(value, check) {
  const result = {};
  if (!isPlain(value)) return result;
  Object.entries(value).forEach(([key, item]) => {
    if (check(item)) result[key] = item;
  });
  return result;
}

export function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitize(raw) {
  if (!isPlain(raw) || (raw.version !== 1 && raw.version !== 2)) return null;
  const progress = isPlain(raw.progress) ? raw.progress : {};
  const profile = isPlain(raw.profile) ? raw.profile : {};
  const economy = isPlain(raw.economy) ? raw.economy : {};
  const stats = isPlain(raw.stats) ? raw.stats : {};
  const now = Date.now();
  return {
    version: SAVE_VERSION,
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
    revision: Number.isInteger(raw.revision) && raw.revision >= 0 ? raw.revision : 0,
    profile: {
      name: cleanName(profile.name) || cleanName(profile.firstName) || 'Kit Arden',
      pronouns: cleanPronouns(profile.pronouns),
      firstName: cleanPart(profile.firstName),
      middleName: cleanPart(profile.middleName),
      lastName: cleanPart(profile.lastName),
      noMiddleName: profile.noMiddleName === true,
      registeredAt: Number(profile.registeredAt) || 0
    },
    appearance: resolveAppearance(raw.appearance),
    progress: {
      scene: typeof progress.scene === 'string' ? progress.scene : DEFAULT_SCENE,
      completedRealms: integerList(progress.completedRealms),
      shards: integerList(progress.shards),
      flags: isPlain(progress.flags) ? progress.flags : {},
      reflections: isPlain(progress.reflections) ? progress.reflections : {}
    },
    economy: { xp: count(economy.xp), coins: count(economy.coins) },
    claimed: record(raw.claimed, (item) => item === true),
    bests: record(raw.bests, isPlain),
    inventory: { owned: stringList(raw.inventory?.owned) },
    achievements: record(raw.achievements, (item) => Number.isFinite(item)),
    activities: record(raw.activities, isPlain),
    lessons: record(raw.lessons, isPlain),
    stats: {
      streak: count(stats.streak),
      bestStreak: count(stats.bestStreak),
      lastPlayDate: typeof stats.lastPlayDate === 'string' ? stats.lastPlayDate : '',
      duelsPlayed: count(stats.duelsPlayed),
      duelWins: count(stats.duelWins),
      duelLosses: count(stats.duelLosses)
    }
  };
}

const parse = (text) => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return undefined;
  }
};

const state = {
  cache: null,
  backend: null,
  queue: Promise.resolve(),
  status: 'idle',
  savedAt: null,
  notice: '',
  listeners: new Set()
};

function notify(status) {
  state.status = status;
  if (status === 'saved') state.savedAt = Date.now();
  state.listeners.forEach((listener) => listener({ status, at: state.savedAt }));
}

function mirrorWrite(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export const SaveSystem = {
  async init({ backend } = {}) {
    state.backend = backend || createIndexedDbBackend() || createMemoryBackend();
    state.notice = '';
    let fromBackend = null;
    let backendCorrupt = false;
    let backendRaw = null;
    try {
      const stored = await state.backend.get('save');
      backendRaw = stored || null;
      fromBackend = stored ? sanitize(stored) : null;
      backendCorrupt = Boolean(stored) && !fromBackend;
    } catch {
      state.notice = 'Browser storage was unavailable; using a backup copy where possible.';
    }
    let fromMirror = null;
    let mirrorCorrupt = false;
    try {
      const raw = parse(localStorage.getItem(SAVE_KEY));
      if (raw === undefined) mirrorCorrupt = true;
      else fromMirror = raw ? sanitize(raw) : null;
      if (raw && !fromMirror) mirrorCorrupt = true;
    } catch {
      fromMirror = null;
    }
    if (backendCorrupt || mirrorCorrupt) {
      state.notice = 'Some saved data was unreadable. We recovered what we could.';
      try {
        // Keep whichever copy was unreadable so nothing is lost when a fresh save overwrites it.
        const unreadable = mirrorCorrupt ? localStorage.getItem(SAVE_KEY) : backendRaw ? JSON.stringify(backendRaw) : '';
        localStorage.setItem(BACKUP_KEY, unreadable || '');
      } catch {
        state.notice += ' (Backup could not be stored.)';
      }
    }
    const candidates = [fromBackend, fromMirror].filter(Boolean);
    state.cache = candidates.sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
    if (state.cache) {
      const stale = fromBackend === null || fromMirror === null || fromBackend.updatedAt !== fromMirror.updatedAt;
      if (stale) this.persist(state.cache);
    }
    return { loaded: Boolean(state.cache), notice: state.notice, backend: state.backend.name };
  },

  persist(save) {
    notify('saving');
    const mirrorOk = mirrorWrite(save);
    const backend = state.backend || createMemoryBackend();
    state.queue = state.queue
      .then(() => backend.set('save', save))
      .then(() => notify('saved'))
      .catch(() => notify(mirrorOk ? 'saved' : 'error'));
    return mirrorOk;
  },

  flush() {
    return state.queue;
  },

  load() {
    return state.cache ? structuredClone(state.cache) : null;
  },

  hasSave() {
    return state.cache !== null;
  },

  create(appearance, profile = {}, { id } = {}) {
    const now = Date.now();
    const save = sanitize({ version: SAVE_VERSION, id, createdAt: now, updatedAt: now, profile: { registeredAt: now, ...profile }, appearance, progress: {} });
    return this.write(save) ? save : null;
  },

  write(save) {
    const clean = sanitize({ ...save, version: SAVE_VERSION });
    if (!clean) return false;
    clean.updatedAt = Date.now();
    clean.revision = (save.revision || 0) + 1;
    state.cache = clean;
    const ok = this.persist(clean);
    return ok || Boolean(state.backend && state.backend.name !== 'memory');
  },

  update(mutate) {
    if (!state.cache) return null;
    const draft = structuredClone(state.cache);
    mutate(draft);
    return this.write(draft) ? this.load() : null;
  },

  replace(save) {
    const clean = sanitize({ ...save, version: SAVE_VERSION });
    if (!clean) return false;
    state.cache = clean;
    return this.persist(clean);
  },

  async clear() {
    state.cache = null;
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      state.notice = 'Could not clear the local copy.';
    }
    state.queue = state.queue.then(() => (state.backend ? state.backend.delete('save') : undefined)).catch(() => {});
    await state.queue;
    notify('idle');
  },

  exportJson() {
    return state.cache ? JSON.stringify(state.cache, null, 2) : '';
  },

  importJson(text) {
    const raw = parse(text);
    const clean = raw ? sanitize(raw) : null;
    if (!clean) return { ok: false, error: 'That file is not a valid Unbound Folio save.' };
    this.replace(clean);
    return { ok: true };
  },

  onChange(listener) {
    state.listeners.add(listener);
    return () => state.listeners.delete(listener);
  },

  info() {
    return { status: state.status, savedAt: state.savedAt, notice: state.notice, backend: state.backend ? state.backend.name : 'none' };
  }
};
