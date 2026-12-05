import { SAVE_SCENES } from '../core/constants.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { el } from '../ui/dom.js';
import { installRewardFeedback } from '../ui/RewardFeedback.js';
import { scene as audioScene } from '../audio/AudioEngine.js';
import { createSplashScreen } from '../screens/SplashScreen.js';
import { createMenuScreen } from '../screens/MenuScreen.js';
import { createSettingsScreen } from '../screens/SettingsScreen.js';
import { createCreditsScreen } from '../screens/CreditsScreen.js';
import { createCreatorScreen } from '../screens/CreatorScreen.js';
import { createWardrobeScreen } from '../screens/WardrobeScreen.js';
import { createPracticeScreen } from '../screens/PracticeScreen.js';
import { createProgressScreen } from '../screens/ProgressScreen.js';
import { createDuelScreen } from '../screens/DuelScreen.js';
import { createIntroScreen } from '../screens/IntroScreen.js';
import { createGameScreen } from '../screens/GameScreen.js';
import { createNexusScreen } from '../screens/NexusScreen.js';
import { createEndingScreen } from '../screens/EndingScreen.js';
import { createApprovalScreen } from '../screens/ApprovalScreen.js';
import { isConfigured } from '../online/config.js';

const SCREENS = {
  splash: createSplashScreen,
  menu: createMenuScreen,
  settings: createSettingsScreen,
  credits: createCreditsScreen,
  creator: createCreatorScreen,
  wardrobe: createWardrobeScreen,
  practice: createPracticeScreen,
  progress: createProgressScreen,
  duel: createDuelScreen,
  intro: createIntroScreen,
  game: createGameScreen,
  nexus: createNexusScreen,
  ending: createEndingScreen,
  approval: createApprovalScreen
};

export class App {
  constructor(root) {
    this.root = root;
    this.current = null;
    this.token = 0;
    installRewardFeedback();
    this.applySettings();
  }

  applySettings() {
    const settings = SettingsStore.get();
    document.body.classList.toggle('reduced-motion', settings.reducedMotion);
    document.body.classList.toggle('high-contrast', settings.highContrast);
    document.documentElement.style.setProperty('--ts', String(settings.textScale));
  }

  start() {
    this.show('splash');
  }

  show(name, params = {}) {
    const run = () => {
      if (this.current) this.current.destroy();
      this.current = null;
      this.token += 1;
      const token = this.token;
      if (name === 'game') audioScene('realm', params.realmId || 1);
      else if (name === 'nexus' || name === 'ending') audioScene('nexus');
      else if (name !== 'intro') audioScene('menu');
      const screen = SCREENS[name](this, params);
      if (token === this.token) this.current = screen;
      else screen.destroy();
    };
    if (this.current && !SettingsStore.get().reducedMotion) {
      const fade = el('div', 'screen-fade');
      document.body.append(fade);
      requestAnimationFrame(() => fade.classList.add('on'));
      setTimeout(() => {
        run();
        fade.classList.remove('on');
        setTimeout(() => fade.remove(), 260);
      }, 200);
    } else {
      run();
    }
  }

  /** Opens the saved scene. With a server configured, the teacher's approval is checked first. */
  routeSave(save, { skipGate = false } = {}) {
    if (!skipGate && isConfigured()) {
      this.show('approval');
      return;
    }
    const scene = save.progress.scene;
    const realm = /^Realm(\d)Scene$/.exec(scene);
    if (realm) this.show('game', { realmId: Number(realm[1]) });
    else if (scene === SAVE_SCENES.NEXUS) this.show('nexus');
    else this.show('intro');
  }
}
