import options from '../data/characters/kit-options.json';
import catalog from '../data/items.json';

export const SLOTS = catalog.slots;
export const SLOT_LABELS = catalog.slotLabels;
export const COLOR_KEYS = ['skin', 'hair', 'outfit', 'accent'];
export const COLOR_OPTIONS = options;
export const BODY_FORMS = ['boy', 'girl'];
export const FORM_LABELS = { boy: 'Boy', girl: 'Girl' };
export const FORM_DEFAULTS = { boy: { hairStyle: 'hair-cropped', outfitStyle: 'outfit-tunic' }, girl: { hairStyle: 'hair-ponytail', outfitStyle: 'outfit-tunic' } };

const itemMap = new Map(catalog.items.map((item) => [item.id, item]));
const HEX = /^#[0-9a-f]{6}$/i;
const LEGACY_HAIR = {
  cropped: { hairStyle: 'hair-cropped' },
  long: { hairStyle: 'hair-long' },
  'scribe-cap': { hairStyle: 'hair-cropped', hat: 'hat-scribe-cap' }
};

export const itemById = (id) => itemMap.get(id);
export const itemsForSlot = (slot, form = null, showAll = true) =>
  catalog.items.filter((item) => item.slot === slot && (showAll || !form || !item.forms || item.forms.includes(form)));
export const itemFitsForm = (item, form) => !item.forms || item.forms.includes(form);
export const allItems = () => catalog.items;

export function defaultAppearance() {
  return {
    body: 'boy',
    skin: options.skin[2],
    hair: options.hair[0],
    outfit: options.outfit[0],
    accent: options.accent[0],
    ...catalog.defaults
  };
}

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function resolveAppearance(raw, { npc = false } = {}) {
  const base = defaultAppearance();
  if (npc) base.accessory = 'acc-none';
  const source = isPlain(raw) ? { ...raw } : {};
  const legacy = LEGACY_HAIR[source.hairStyle];
  if (legacy) Object.assign(source, legacy);
  const result = { ...base };
  if (BODY_FORMS.includes(source.body)) result.body = source.body;
  COLOR_KEYS.forEach((key) => {
    if (typeof source[key] === 'string' && HEX.test(source[key])) result[key] = source[key];
  });
  SLOTS.forEach((slot) => {
    const item = itemMap.get(source[slot]);
    if (item && item.slot === slot) result[slot] = item.id;
  });
  return result;
}

export const sanitizeAppearance = (raw) => resolveAppearance(raw);
