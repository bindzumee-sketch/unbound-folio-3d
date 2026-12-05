import { realmScene } from '../core/constants.js';
import { loadRealmState, saveRealmState } from '../core/RealmProgress.js';
import { recordRealmComplete } from '../online/Records.js';
import { showReflection } from '../ui/Overlays.js';
import { Economy } from '../core/Economy.js';
import { audio } from '../audio/AudioEngine.js';
import { openLesson as openLessonPlayer } from '../edu/LessonPlayer.js';
import { showResultCard } from '../edu/ResultCard.js';
import { starsFor } from '../edu/grading.js';
import { showBriefing } from '../ui/Briefing.js';
import competencyData from '../data/content/competencies.json';
import { showAward } from '../ui/Modals.js';
import { showToast } from '../ui/Toast.js';
import { startChallenge, CHALLENGE_LABELS } from '../minigames/index.js';
import { REALMS, shortTitle } from '../data/registry.js';

const STAGES = ['intro', 'gather', 'scroll', 'writing', 'reflect', 'done'];
const DEFAULT_STATE = { stage: 'intro', arrived: false, details: [], lessonDone: false, accuracy: null, reflection: '', boss: null };
const QUILL = "Bard's Quill";
const GOLD = 0xd4a73a;
const VIOLET = 0xb48cff;

export class RealmQuest {
  constructor(game, realm) {
    this.game = game;
    this.realm = realm;
    this.key = `realm${realm.id}`;
    this.sceneKey = realmScene(realm.id);
    const stored = loadRealmState(this.key, DEFAULT_STATE);
    this.state = { ...stored, details: [...stored.details] };
    this.clueEntries = [];
    this.npcs = [];
  }

  get dialogue() {
    return this.game.dialogue;
  }

  npcName(id) {
    const def = this.realm.npcs.find((npc) => npc.id === id);
    return def ? def.name : 'the guide';
  }

  start() {
    this.game.hud.setTitle(this.realm.title);
    this.realm.npcs.forEach((def) => this.createNpc(def));
    this.createClues();
    this.createScroll();
    this.refreshMarkers();
    this.applyStageVisuals(false);
    this.refreshHud();
    Economy.playToday();
    if (!this.state.arrived) {
      this.state.arrived = true;
      this.persist();
      this.showRealmBriefing(() => this.dialogue.show(this.realm.arrival, () => {}));
    } else if (this.state.stage === 'reflect') {
      this.openReflection();
    }
  }

  competency() {
    return competencyData.competencies.find((entry) => entry.realmId === this.realm.id);
  }

  showRealmBriefing(onStart) {
    const competency = this.competency();
    showBriefing({
      title: this.realm.title,
      sections: [
        { heading: 'Learning focus', text: competency ? `${competency.name}: ${competency.description}` : this.realm.title },
        { heading: 'The story so far', text: this.realm.arrival[0].text }
      ],
      steps: [
        'Talk to the characters and find the glowing clues.',
        "Read the Muse's Scroll to study the lesson, then take a short check.",
        'Complete the realm challenge with the character who needs your help.',
        'Write a Creative Reflection Log to earn the Theme Shard.'
      ],
      startLabel: 'Enter the Realm',
      onStart
    });
  }

  persist() {
    saveRealmState(this.key, this.sceneKey, this.state);
  }

  stageIndex() {
    return STAGES.indexOf(this.state.stage);
  }

  setStage(stage) {
    this.state.stage = stage;
    this.persist();
    this.refreshMarkers();
    this.refreshHud();
  }

  restoredRatio() {
    return this.state.details.length / this.realm.clues.length;
  }

  applyStageVisuals(animate) {
    if (this.stageIndex() >= STAGES.indexOf('reflect')) {
      this.game.world.settleThawed();
      this.npcs.forEach((npc) => npc.character.setTint(false));
    } else {
      this.game.world.setRestoration(this.restoredRatio(), animate);
    }
  }

  createNpc(def) {
    const npc = this.game.addNpc(def);
    npc.character.setTint(Boolean(def.lethargic));
    this.npcs.push(npc);
    npc.entry = this.game.addInteractable({ id: def.id, label: def.name, verb: 'Talk', x: npc.x, z: npc.z, onUse: () => this.talk(def) });
  }

  createClues() {
    this.realm.clues.forEach((clue) => {
      const x = clue.tile.x + 0.5;
      const z = clue.tile.y + 0.5;
      const entry = this.game.addInteractable({ id: clue.id, label: clue.label, verb: 'Examine', x, z, radius: 1.8, hintable: true, onUse: () => this.examine(clue) });
      entry.marker = this.game.world.addMarker({ x, z, color: GOLD });
      this.clueEntries.push(entry);
    });
  }

  createScroll() {
    const x = this.realm.scroll.tile.x + 0.5;
    const z = this.realm.scroll.tile.y + 0.5;
    this.scrollEntry = this.game.addInteractable({ id: 'muse-scroll', label: "The Muse's Scroll", verb: 'Read', x, z, radius: 1.8, hintable: true, onUse: () => this.openLesson() });
    this.scrollEntry.marker = this.game.world.addMarker({ x, z, color: VIOLET });
  }

  refreshMarkers() {
    const gathering = this.state.stage === 'gather';
    this.clueEntries.forEach((entry) => {
      const show = gathering && !this.state.details.includes(entry.id);
      entry.active = show;
      entry.marker.setVisible(show);
    });
    const wanted = { intro: this.realm.introNpc, writing: this.realm.challenge.npc, reflect: this.realm.introNpc }[this.state.stage];
    this.npcs.forEach((npc) => {
      npc.entry.hintable = npc.def.id === wanted;
    });
    const showScroll = this.state.stage === 'scroll';
    this.scrollEntry.active = showScroll;
    this.scrollEntry.marker.setVisible(showScroll);
  }

  categories() {
    return [...new Set(this.realm.clues.map((clue) => clue.category))];
  }

  categoryCount(category) {
    const clues = this.realm.clues.filter((clue) => clue.category === category);
    return `${clues.filter((clue) => this.state.details.includes(clue.id)).length}/${clues.length}`;
  }

  objectiveText() {
    const total = this.realm.clues.length;
    const texts = {
      intro: `Speak with ${this.npcName(this.realm.introNpc)}.`,
      gather: `Examine the glowing marks and gather clues (${this.state.details.length}/${total}).`,
      scroll: "Find and read the Muse's Scroll (look for the violet glow).",
      writing: `${CHALLENGE_LABELS[this.realm.challenge.type]}: speak to ${this.npcName(this.realm.challenge.npc)}.`,
      reflect: 'Complete your Creative Reflection Log.',
      done: 'Realm restored. Explore, practice again, or return to the Nexus.'
    };
    return texts[this.state.stage];
  }

  refreshHud() {
    const hud = this.game.hud;
    hud.setObjective(this.objectiveText());
    if (this.stageIndex() < STAGES.indexOf('gather')) {
      hud.setCounts('');
      return;
    }
    const categories = this.categories();
    hud.setCounts(
      categories.length <= 5
        ? categories.map((category) => `${category} ${this.categoryCount(category)}`).join(categories.length > 3 ? ' \u00b7 ' : '   ')
        : `Clues ${this.state.details.length}/${this.realm.clues.length}`
    );
  }

  journalData() {
    const at = this.stageIndex();
    const done = (i) => (i <= 3 ? at > i : at >= 5);
    const labels = [
      `Speak with ${this.npcName(this.realm.introNpc)}`,
      `Gather ${this.realm.clues.length} clues (${this.state.details.length}/${this.realm.clues.length})`,
      "Read the Muse's Scroll",
      CHALLENGE_LABELS[this.realm.challenge.type],
      'Complete the Creative Reflection Log',
      'Collect the Theme Shard'
    ];
    return {
      steps: labels.map((text, i) => ({ text, done: done(i) })),
      notes: this.realm.clues
        .filter((clue) => this.state.details.includes(clue.id))
        .map((clue) => ({ category: clue.category, phrase: clue.phrase }))
    };
  }

  talk(def) {
    const stage = this.state.stage;
    const lines = def.lines[stage] || def.lines.default || [];
    if (!lines.length) return;
    const intro = this.realm.introNpc;
    const challengeNpc = this.realm.challenge.npc;
    if (def.id === intro && stage === 'intro') this.dialogue.show(lines, () => this.setStage('gather'));
    else if (def.id === intro && stage === 'reflect') this.dialogue.show(lines, () => this.openReflection());
    else if (def.id === challengeNpc && stage === 'writing') this.dialogue.show(lines, () => this.runChallenge(false));
    else if (def.id === challengeNpc && stage === 'done') this.dialogue.show(lines, () => this.offerReplay());
    else this.dialogue.show(lines, () => {});
  }

  offerReplay() {
    this.dialogue.choose(
      {
        speaker: QUILL,
        prompt: `Practice the challenge again to improve your score? Your best so far is ${this.state.accuracy ?? 0}%.`,
        options: [
          { label: 'Yes, practice again', value: true },
          { label: 'Not now', value: false }
        ]
      },
      (again) => {
        if (again) this.runChallenge(true);
      }
    );
  }

  examine(clue) {
    if (this.state.details.includes(clue.id)) return;
    const lines = [
      ...clue.observe.map((text) => ({ speaker: 'Kit', text })),
      { speaker: QUILL, text: `Clue collected (${clue.category.toUpperCase()}): ${clue.phrase}${/[.!?]$/.test(clue.phrase) ? '' : '.'}` }
    ];
    this.dialogue.show(lines, () => this.collectClue(clue));
  }

  collectClue(clue) {
    this.game.noteProgress();
    this.state.details.push(clue.id);
    this.persist();
    Economy.grantOnce(`clue:${this.realm.id}:${clue.id}`, { xp: Economy.scoring.xp.clue, coins: Economy.scoring.coins.clue }, 'Clue');
    this.refreshMarkers();
    this.refreshHud();
    this.game.world.setRestoration(this.restoredRatio(), true);
    if (this.state.details.length === this.realm.clues.length) {
      this.setStage('scroll');
      this.dialogue.show(this.realm.scroll.foundLines, () => {});
    }
  }

  openLesson() {
    openLessonPlayer({
      realmId: this.realm.id,
      realmLesson: this.realm.lesson,
      onDone: () => {
        this.state.lessonDone = true;
        audio.sfx('success');
        this.setStage('writing');
        this.dialogue.show(this.realm.scroll.afterLessonLines, () => {});
      }
    });
  }

  runChallenge(replay) {
    startChallenge(this.realm.challenge, { dialogue: this.dialogue, realmId: this.realm.id }, (result) => {
      this.presentResult(result, () => {
        if (replay) this.finishReplay(result);
        else this.finishChallenge(result);
      });
    });
  }

  presentResult(result, then) {
    const competency = this.competency();
    const percent = result.accuracy;
    Object.entries(result.byFocus || {}).forEach(([focus, firstTry]) => {
      Economy.recordActivity(`realm${this.realm.id}:focus:${focus.toLowerCase().replace(/[^a-z]+/g, '-')}`, {
        percent: firstTry ? 100 : 0,
        passed: Boolean(firstTry),
        byCompetency: {}
      });
    });
    Economy.recordActivity(`realm${this.realm.id}:challenge`, {
      percent,
      passed: percent >= Economy.scoring.pass.activity,
      byCompetency: competency ? { [competency.id]: { correct: percent / 100, total: 1 } } : {}
    });
    const outcome = Economy.rewardForPercent(`challenge:realm${this.realm.id}`, percent, 'challenge', 'Challenge');
    audio.sfx('success');
    showResultCard({
      title: 'Challenge Complete',
      percent,
      stars: starsFor(percent, Economy.scoring.stars),
      details: [percent >= Economy.scoring.pass.activity ? 'You met the pass mark for this activity.' : 'You can practice again later to improve your score.'],
      rewards: outcome.result && outcome.result.granted ? { xp: outcome.result.xp, coins: outcome.result.coins } : null,
      onClose: then
    });
  }

  finishReplay(result) {
    const best = this.state.accuracy ?? 0;
    if (result.accuracy > best) {
      this.state.accuracy = result.accuracy;
      if (result.lines) this.state.boss = { phase1: result.phase1, coherence: result.coherence, lines: result.lines };
      this.persist();
      showToast(`New best score: ${result.accuracy}%`);
    } else {
      showToast(`Score ${result.accuracy}%. Your best stays at ${best}%.`);
    }
  }

  finishChallenge(result) {
    this.state.accuracy = result.accuracy;
    if (result.lines) this.state.boss = { phase1: result.phase1, coherence: result.coherence, lines: result.lines };
    this.setStage('reflect');
    this.game.world.thaw();
    this.game.flash();
    this.npcs.forEach((npc) => {
      npc.character.setTint(false);
      npc.character.hop();
    });
    this.dialogue.show(this.realm.thawLines, () => this.openReflection());
  }

  openReflection() {
    showReflection({
      title: 'Creative Reflection Log',
      prompt: this.realm.reflection.prompt,
      minWords: this.realm.reflection.minWords,
      initial: this.state.reflection,
      cancelLabel: 'Later',
      onSubmit: (text) => this.completeRealm(text)
    });
  }

  completeRealm(text) {
    const realm = this.realm;
    this.state.reflection = text;
    this.state.stage = 'done';
    saveRealmState(this.key, this.sceneKey, this.state, (save) => {
      if (!save.progress.completedRealms.includes(realm.id)) save.progress.completedRealms.push(realm.id);
      if (!save.progress.shards.includes(realm.id)) save.progress.shards.push(realm.id);
      save.progress.reflections[this.key] = text;
    });
    recordRealmComplete(realm.id, this.state.accuracy);
    Economy.grantOnce(`reflection:realm${realm.id}`, { xp: Economy.scoring.xp.reflection, coins: Economy.scoring.coins.reflection }, 'Reflection');
    Economy.grantOnce(`realm:${realm.id}`, { xp: Economy.scoring.xp.realmComplete, coins: Economy.scoring.coins.realmComplete }, 'Realm restored');
    audio.sfx('achievement');
    this.refreshMarkers();
    this.refreshHud();
    const next = REALMS.find((entry) => entry.id === realm.id + 1);
    const buttons = [{ label: 'Keep Exploring', primary: false, onClick: () => {} }];
    if (next) buttons.push({ label: 'Return to the Nexus', primary: true, onClick: () => this.game.leave() });
    else buttons.push({ label: 'Watch the Ending', primary: true, onClick: () => this.game.showEnding() });
    showAward({
      title: `${realm.shardName} collected!`,
      lines: [
        `Analytical accuracy for this realm: ${this.state.accuracy}%`,
        next ? `${shortTitle(next.realm)} is now unlocked in the Nexus.` : 'All seven Theme Shards are yours. The Folio awaits its final epilogue.'
      ],
      buttons
    });
  }
}
