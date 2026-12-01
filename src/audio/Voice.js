import { SettingsStore } from '../core/SettingsStore.js';

const FEMALE_NAMES = new Set(['Nurse', 'Juliet', 'Portia', 'Queen Gertrude', 'Ganymede', 'Widow', 'Weird Sister']);
const PROFILES = {
  "Bard's Quill": { pitch: 1.4, rate: 0.9 },
  Narrator: { pitch: 0.85, rate: 0.88 },
  Kit: { pitch: 1.1, rate: 1 },
  'Master Jenkins': { pitch: 0.8, rate: 0.92 },
  'Young Will': { pitch: 1.2, rate: 1 },
  Baker: { pitch: 0.9, rate: 0.95 },
  Fisherman: { pitch: 0.75, rate: 0.92 },
  Widow: { pitch: 1.05, rate: 0.92 },
  Nurse: { pitch: 1.15, rate: 1.05 },
  Juliet: { pitch: 1.3, rate: 1 },
  Romeo: { pitch: 1, rate: 1 },
  'Capulet Guard': { pitch: 0.75, rate: 0.95 },
  Banquo: { pitch: 0.85, rate: 0.95 },
  Macbeth: { pitch: 0.8, rate: 0.9 },
  'Weird Sister': { pitch: 1.6, rate: 0.8 },
  Portia: { pitch: 1.2, rate: 0.95 },
  Shylock: { pitch: 0.8, rate: 0.92 },
  Antonio: { pitch: 0.95, rate: 0.95 },
  'Duke of Venice': { pitch: 0.7, rate: 0.9 },
  'Rialto Merchant': { pitch: 0.9, rate: 1.05 },
  Touchstone: { pitch: 1.2, rate: 1.1 },
  Ganymede: { pitch: 1.15, rate: 1 },
  Orlando: { pitch: 1, rate: 1 },
  Jaques: { pitch: 0.75, rate: 0.9 },
  Hamlet: { pitch: 0.9, rate: 0.95 },
  Horatio: { pitch: 1, rate: 1 },
  'King Claudius': { pitch: 0.7, rate: 0.9 },
  'Queen Gertrude': { pitch: 1.15, rate: 0.95 },
  'Player King': { pitch: 0.8, rate: 0.95 },
  'William Shakespeare': { pitch: 0.9, rate: 0.92 },
  'Richard Burbage': { pitch: 0.85, rate: 1.05 },
  Groundling: { pitch: 1, rate: 1.05 },
  'The Censor': { pitch: 0.5, rate: 0.8 }
};
const FEMALE_VOICE = /female|samantha|victoria|karen|moira|tessa|fiona|zira|susan|hazel|serena|allison|ava|google uk english female/i;
const MALE_VOICE = /(^|\s)male|daniel|alex|fred|david|mark|george|arthur|oliver|rishi|google uk english male/i;

const baseName = (speaker) => speaker.replace(/\s*\(.*\)\s*$/, '').trim();

class VoiceEngine {
  constructor() {
    this.synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
    this.voices = [];
    this.picked = new Map();
    this.audio = null;
    this.unlocked = false;
    if (this.synth) {
      this.refreshVoices();
      this.synth.addEventListener('voiceschanged', () => {
        this.picked.clear();
        this.refreshVoices();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.stop();
      });
    }
  }

  get available() {
    return Boolean(this.synth);
  }

  get enabled() {
    return this.available && SettingsStore.get().voice;
  }

  refreshVoices() {
    this.voices = this.synth.getVoices().filter((voice) => /^en/i.test(voice.lang));
  }

  isFemale(name) {
    return FEMALE_NAMES.has(name);
  }

  pickVoice(name) {
    if (this.picked.has(name)) return this.picked.get(name);
    if (!this.voices.length) return null;
    const female = this.isFemale(name);
    const pool = this.voices.filter((voice) => (female ? FEMALE_VOICE.test(voice.name) : MALE_VOICE.test(voice.name)));
    const source = pool.length ? pool : this.voices;
    let hash = 0;
    for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    const voice = source[hash % source.length];
    this.picked.set(name, voice);
    return voice;
  }

  unlock() {
    if (this.unlocked || !this.synth) return;
    this.unlocked = true;
    const utterance = new SpeechSynthesisUtterance(' ');
    utterance.volume = 0;
    this.synth.speak(utterance);
  }

  speak(text, speaker, audioUrl) {
    this.stop();
    if (!this.enabled) return;
    if (audioUrl) {
      this.audio = new Audio(audioUrl);
      this.audio.play().catch(() => {});
      return;
    }
    const name = baseName(speaker || '');
    const profile = PROFILES[name] || { pitch: this.isFemale(name) ? 1.2 : 0.9, rate: 1 };
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = this.pickVoice(name);
    if (voice) utterance.voice = voice;
    utterance.lang = voice ? voice.lang : 'en-GB';
    utterance.pitch = profile.pitch;
    utterance.rate = Math.min(1.6, profile.rate * SettingsStore.get().voiceRate);
    setTimeout(() => this.synth.speak(utterance), 30);
  }

  stop() {
    if (this.synth) this.synth.cancel();
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
  }
}

export const voice = new VoiceEngine();
