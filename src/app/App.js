import { SAVE_SCENES } from '../core/constants.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { createMenuScreen } from '../screens/MenuScreen.js';
import { createSettingsScreen } from '../screens/SettingsScreen.js';
import { createCreditsScreen } from '../screens/CreditsScreen.js';
import { createCreatorScreen } from '../screens/CreatorScreen.js';
import { createIntroScreen } from '../screens/IntroScreen.js';
import { createGameScreen } from '../screens/GameScreen.js';

const SCREENS = {
  menu: createMenuScreen,
  settings: createSettingsScreen,
  credits: createCreditsScreen,
  creator: createCreatorScreen,
  intro: createIntroScreen,
  game: createGameScreen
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

  show(name) {
    if (this.current) this.current.destroy();
    this.current = null;
    this.token += 1;
    const token = this.token;
    const screen = SCREENS[name](this);
    if (token === this.token) this.current = screen;
    else screen.destroy();
  }

  routeSave(save) {
    this.show(save.progress.scene === SAVE_SCENES.REALM1 ? 'game' : 'intro');
  }
}
