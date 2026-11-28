import { SaveSystem } from './SaveSystem.js';

export function loadRealmState(realmKey, defaults) {
  const save = SaveSystem.load();
  const stored = save?.progress.flags[realmKey];
  return { ...defaults, ...(stored && typeof stored === 'object' ? stored : {}) };
}

export function saveRealmState(realmKey, sceneKey, state, extra) {
  return SaveSystem.update((save) => {
    save.progress.scene = sceneKey;
    save.progress.flags[realmKey] = state;
    if (extra) extra(save);
  });
}
