import { SAVE_SCENES } from '../core/constants.js';
import { loadRealmState, saveRealmState } from '../core/RealmProgress.js';
import { computeAccuracy } from '../core/Scoring.js';
import { showLesson, showReflection } from '../ui/Overlays.js';
import { showAward } from '../ui/Modals.js';
import realm from '../data/realms/realm1.json';

const STATE_KEY = 'realm1';
const STAGES = ['intro', 'gather', 'scroll', 'writing', 'reflect', 'done'];
const DEFAULT_STATE = { stage: 'intro', arrived: false, details: [], lessonDone: false, accuracy: null, reflection: '' };
const QUILL = "Bard's Quill";
const GOLD = 0xd4a73a;
const VIOLET = 0xb48cff;

const shuffled = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

export class Realm1Quest {
  constructor(game) {
    this.game = game;
    const stored = loadRealmState(STATE_KEY, DEFAULT_STATE);
    this.state = { ...stored, details: [...stored.details] };
    this.spotEntries = [];
    this.npcs = [];
  }

  get dialogue() {
    return this.game.dialogue;
  }

  start() {
    this.game.hud.setTitle(realm.title);
    realm.npcs.forEach((def) => this.createNpc(def));
    this.createSenseSpots();
    this.createScroll();
    this.refreshMarkers();
    this.applyStageVisuals(false);
    this.refreshHud();
    if (!this.state.arrived) {
      this.state.arrived = true;
      this.persist();
      this.dialogue.show(realm.arrival, () => {});
    } else if (this.state.stage === 'reflect') {
      this.openReflection();
    }
  }

  persist() {
    saveRealmState(STATE_KEY, SAVE_SCENES.REALM1, this.state);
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
    return this.state.details.length / realm.senseSpots.length;
  }

  applyStageVisuals(animate) {
    const restored = this.stageIndex() >= STAGES.indexOf('reflect');
    if (restored) {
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
    this.game.addInteractable({
      id: def.id,
      label: def.name,
      verb: 'Talk',
      x: npc.x,
      z: npc.z,
      onUse: () => this.talk(def)
    });
  }

  createSenseSpots() {
    realm.senseSpots.forEach((spot) => {
      const x = spot.tile.x + 0.5;
      const z = spot.tile.y + 0.5;
      const entry = this.game.addInteractable({
        id: spot.id,
        label: spot.label,
        verb: 'Examine',
        x,
        z,
        radius: 1.8,
        onUse: () => this.examine(spot)
      });
      entry.marker = this.game.world.addMarker({ x, z, color: GOLD });
      this.spotEntries.push(entry);
    });
  }

  createScroll() {
    const x = realm.scroll.tile.x + 0.5;
    const z = realm.scroll.tile.y + 0.5;
    this.scrollEntry = this.game.addInteractable({
      id: 'muse-scroll',
      label: "The Muse's Scroll",
      verb: 'Read',
      x,
      z,
      radius: 1.8,
      onUse: () => this.openLesson()
    });
    this.scrollEntry.marker = this.game.world.addMarker({ x, z, color: VIOLET });
  }

  refreshMarkers() {
    const gathering = this.state.stage === 'gather';
    this.spotEntries.forEach((entry) => {
      const show = gathering && !this.state.details.includes(entry.id);
      entry.active = show;
      entry.marker.setVisible(show);
    });
    const showScroll = this.state.stage === 'scroll';
    this.scrollEntry.active = showScroll;
    this.scrollEntry.marker.setVisible(showScroll);
  }

  objectiveText() {
    const total = realm.senseSpots.length;
    const texts = {
      intro: 'Speak with Master Jenkins near the grammar school.',
      gather: `Examine the glowing marks and gather sensory notes (${this.state.details.length}/${total}).`,
      scroll: "Read the Muse's Scroll on the street by the schoolhouse.",
      writing: 'Help Young Will write his exercise (south bank of the river).',
      reflect: 'Complete your Creative Reflection Log.',
      done: 'Realm restored. Explore freely or return to the menu.'
    };
    return texts[this.state.stage];
  }

  categoryCount(category) {
    const spots = realm.senseSpots.filter((spot) => spot.category === category);
    const found = spots.filter((spot) => this.state.details.includes(spot.id)).length;
    return `${found}/${spots.length}`;
  }

  refreshHud() {
    const hud = this.game.hud;
    hud.setObjective(this.objectiveText());
    const showCounts = this.stageIndex() >= STAGES.indexOf('gather');
    hud.setCounts(showCounts ? `Sight ${this.categoryCount('sight')}  Sound ${this.categoryCount('sound')}  Smell ${this.categoryCount('smell')}` : '');
  }

  journalData() {
    const at = this.stageIndex();
    const done = (i) => (i <= 3 ? at > i : at >= 5);
    const labels = [
      'Speak with Master Jenkins',
      `Gather six sensory notes (${this.state.details.length}/${realm.senseSpots.length})`,
      "Read the Muse's Scroll",
      'Help Young Will write his exercise',
      'Complete the Creative Reflection Log',
      'Collect the Theme Shard'
    ];
    return {
      steps: labels.map((text, i) => ({ text, done: done(i) })),
      notes: realm.senseSpots
        .filter((spot) => this.state.details.includes(spot.id))
        .map((spot) => ({ category: spot.category, phrase: spot.phrase }))
    };
  }

  talk(def) {
    const stage = this.state.stage;
    const lines = def.lines[stage] || def.lines.default || [];
    if (!lines.length) return;
    if (def.id === 'jenkins' && stage === 'intro') this.dialogue.show(lines, () => this.setStage('gather'));
    else if (def.id === 'jenkins' && stage === 'reflect') this.dialogue.show(lines, () => this.openReflection());
    else if (def.id === 'will' && stage === 'writing') this.dialogue.show(lines, () => this.runWriting());
    else this.dialogue.show(lines, () => {});
  }

  examine(spot) {
    if (this.state.details.includes(spot.id)) return;
    const lines = [
      ...spot.observe.map((text) => ({ speaker: 'Kit', text })),
      { speaker: QUILL, text: `Sensory note collected (${spot.category.toUpperCase()}): ${spot.phrase}.` }
    ];
    this.dialogue.show(lines, () => this.collectDetail(spot));
  }

  collectDetail(spot) {
    this.state.details.push(spot.id);
    this.persist();
    this.refreshMarkers();
    this.refreshHud();
    this.game.world.setRestoration(this.restoredRatio(), true);
    if (this.state.details.length === realm.senseSpots.length) {
      this.setStage('scroll');
      this.dialogue.show(realm.scroll.foundLines, () => {});
    }
  }

  openLesson() {
    showLesson({
      title: realm.lesson.title,
      videoUrl: realm.lesson.videoUrl,
      slides: realm.lesson.slides,
      onDone: () => {
        this.state.lessonDone = true;
        this.setStage('writing');
        this.dialogue.show(realm.scroll.afterLessonLines, () => {});
      }
    });
  }

  runWriting() {
    const rounds = realm.rounds;
    let index = 0;
    let firstTry = 0;

    const ask = (round, options, isFirstAttempt) => {
      this.dialogue.choose(
        {
          speaker: `Kit (${round.focus})`,
          prompt: round.prompt,
          options: options.map((option) => ({ label: option.text, value: option }))
        },
        (picked) => {
          this.dialogue.show([{ speaker: QUILL, text: picked.feedback }], () => {
            if (picked.correct) {
              if (isFirstAttempt) firstTry += 1;
              index += 1;
              next();
            } else {
              ask(round, options.filter((option) => option !== picked), false);
            }
          });
        }
      );
    };

    const next = () => {
      if (index >= rounds.length) {
        this.finishWriting(firstTry);
        return;
      }
      const round = rounds[index];
      this.dialogue.show([{ speaker: 'Young Will', text: round.willLine }], () => ask(round, shuffled(round.options), true));
    };
    next();
  }

  finishWriting(firstTry) {
    this.state.accuracy = computeAccuracy(firstTry, realm.rounds.length);
    this.setStage('reflect');
    this.game.world.thaw();
    this.game.flash();
    this.npcs.forEach((npc) => {
      npc.character.setTint(false);
      npc.character.hop();
    });
    this.dialogue.show(realm.thawLines, () => this.openReflection());
  }

  openReflection() {
    showReflection({
      title: 'Creative Reflection Log',
      prompt: realm.reflection.prompt,
      minWords: realm.reflection.minWords,
      initial: this.state.reflection,
      cancelLabel: 'Later',
      onSubmit: (text) => this.completeRealm(text)
    });
  }

  completeRealm(text) {
    this.state.reflection = text;
    this.state.stage = 'done';
    saveRealmState(STATE_KEY, SAVE_SCENES.REALM1, this.state, (save) => {
      if (!save.progress.completedRealms.includes(realm.id)) save.progress.completedRealms.push(realm.id);
      if (!save.progress.shards.includes(realm.id)) save.progress.shards.push(realm.id);
      save.progress.reflections.realm1 = text;
    });
    this.refreshMarkers();
    this.refreshHud();
    showAward({
      title: `${realm.shardName} collected!`,
      lines: [
        `Writing accuracy (correct on the first try): ${this.state.accuracy}%`,
        "Realm 2: Capulet's Orchard is now unlocked. It will be playable in the next milestone."
      ],
      buttons: [
        { label: 'Keep Exploring', primary: true, onClick: () => {} },
        { label: 'Main Menu', onClick: () => this.game.leave() }
      ]
    });
  }
}
