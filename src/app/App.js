import { SAVE_SCENES } from '../core/constants.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { createMenuScreen } from '../screens/MenuScreen.js';
import { createSettingsScreen } from '../screens/SettingsScreen.js';
import { createCreditsScreen } from '../screens/CreditsScreen.js';
import { createCreatorScreen } from '../screens/CreatorScreen.js';
import { createIntroScreen } from '../screens/IntroScreen.js';
import { createGameScreen } from '../screens/GameScreen.js';
import { createNexusScreen } from '../screens/NexusScreen.js';
import { createEndingScreen } from '../screens/EndingScreen.js';

const SCREENS = {
  menu: createMenuScreen,
  settings: createSettingsScreen,
  credits: createCreditsScreen,
  creator: createCreatorScreen,
  intro: createIntroScreen,
  game: createGameScreen,
  nexus: createNexusScreen,
  ending: createEndingScreen
};

export class App {
  constructor(root) {
    this.root = root;
    this.current = null;
    this.token = 0;
    this.applySettings();
  }

  applySettings() {
    document.body.classList.toggle('reduced-motion', SettingsStore.get().reducedMotion);
  }

  show(name, params = {}) {
    if (this.current) this.current.destroy();
    this.current = null;
    this.token += 1;
    const token = this.token;
    const screen = SCREENS[name](this, params);
    if (token === this.token) this.current = screen;
    else screen.destroy();
  }

  routeSave(save) {
    const scene = save.progress.scene;
    const realm = /^Realm(\d)Scene$/.exec(scene);
    if (realm) this.show('game', { realmId: Number(realm[1]) });
    else if (scene === SAVE_SCENES.NEXUS) this.show('nexus');
    else this.show('intro');
  }
}
