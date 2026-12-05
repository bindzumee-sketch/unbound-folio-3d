import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { overallAccuracy, realmAccuracies } from '../core/Scoring.js';
import { fullNameOf } from '../core/Profile.js';
import { REALMS } from '../data/registry.js';
import { certificateBlob, downloadBlob, portfolioHtml } from '../ending/Certificate.js';
import { startFireworks } from '../ending/Fireworks.js';
import { getMasteryThreshold } from '../online/Access.js';
import { voice } from '../audio/Voice.js';

const MASTER_TEXT =
  "The First Folio is fully restored and placed in the Stationers' Hall. William Shakespeare gifts Kit Arden a personal golden quill, acknowledging Kit not just as an apprentice scribe, but as a true composer who understands how narrative craft moves the human soul.";
const APPRENTICE_TEXT =
  'The Globe is saved, and the Folio is bound, though a few pages remain smudged. Shakespeare encourages Kit to revisit the realms where the ink is still faint, because revising and refining your understanding is part of the craft.';

const CEREMONY_MASTER = [
  { speaker: 'Narrator', text: 'Dawn over Bankside. The Globe Theatre stands whole again, its banners snapping in the wind. Every actor, printer and playgoer who was ever lost to the Unmaking has returned.' },
  { speaker: 'William Shakespeare', text: 'Friends, the Censor said stories are noise. Look at this house, full to the rafters. Feeling, meaning and mercy are what make a story live.' },
  { speaker: 'William Shakespeare', text: 'Kit Arden. You did not only mend my pages. You showed how character, setting, plot, conflict and dialogue carry a theme into a listener\'s heart. The stage is yours.' },
  { speaker: 'Narrator', text: 'The crowd roars. Fireworks bloom over the river as seven Theme Shards rise and settle into the First Folio.' }
];

const CEREMONY_APPRENTICE = [
  { speaker: 'Narrator', text: 'Dawn over Bankside. The Globe Theatre stands again, though some of its banners still hang faded and some of its pages are smudged.' },
  { speaker: 'William Shakespeare', text: 'Well played, Kit. The Censor is gone and the Folio is bound. A few pages still hold faint ink, and that is no failing. Every writer revises.' },
  { speaker: 'William Shakespeare', text: 'Return to those realms, read the clues again, and sharpen what you know. When the ink is bold, the Folio will shine.' }
];

export function createEndingScreen(app) {
  const save = SaveSystem.load();
  if (!save) {
    app.show('menu');
    return { destroy() {} };
  }
  const threshold = getMasteryThreshold();
  const flags = save.progress.flags;
  const overall = overallAccuracy(flags);
  const accuracies = realmAccuracies(flags);
  const master = overall >= threshold;
  const reduced = SettingsStore.get().reducedMotion;
  const learnerName = fullNameOf(save.profile) || save.profile.name;
  const rows = REALMS.map((entry) => ({
    id: entry.id,
    title: entry.realm.title,
    accuracy: accuracies[entry.id] ?? null,
    reflection: save.progress.reflections[`realm${entry.id}`] || ''
  }));

  const root = el('div', 'screen ending-screen scroll-screen');
  const canvas = el('canvas', 'fireworks-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);
  app.root.append(root);
  let fireworks = null;
  let stopped = false;

  function ceremony() {
    const lines = master ? CEREMONY_MASTER : CEREMONY_APPRENTICE;
    root.classList.add('ending-globe');
    if (master) fireworks = startFireworks(canvas, { reducedMotion: reduced });
    const box = el('div', 'ceremony-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-live', 'polite');
    const who = el('p', 'ceremony-speaker');
    const said = el('p', 'ceremony-text');
    const actions = el('div', 'option-actions');
    let i = 0;
    const show = () => {
      who.textContent = lines[i].speaker;
      said.textContent = lines[i].text;
      voice.speak(lines[i].text, lines[i].speaker);
      next.textContent = i + 1 >= lines.length ? 'See Your Results' : 'Continue';
    };
    const advance = () => {
      if (stopped) return;
      i += 1;
      if (i >= lines.length) {
        window.removeEventListener('keydown', onKey);
        box.remove();
        results();
      } else show();
    };
    const next = button('Continue', advance, 'btn btn-small btn-primary');
    const skip = button('Skip', () => {
      i = lines.length - 1;
      advance();
    }, 'btn btn-small');
    const onKey = (event) => {
      if (['Space', 'Enter'].includes(event.code)) {
        event.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    actions.append(skip, next);
    box.append(who, said, actions);
    root.append(box);
    show();
    ceremony.cleanup = () => window.removeEventListener('keydown', onKey);
  }

  function results() {
    voice.stop();
    const card = el('div', 'ending-card');
    card.append(
      el('h2', '', master ? 'The Master Composer Ending' : "The Apprentice's Draft Ending"),
      el('p', 'overlay-body', master ? MASTER_TEXT : APPRENTICE_TEXT),
      el('p', 'overlay-sub', `Overall analytical accuracy: ${overall}%  (Master Composer needs ${threshold}%)`)
    );

    const faintRows = rows.filter((row) => row.accuracy !== null && row.accuracy < threshold).sort((a, b) => a.accuracy - b.accuracy);
    const list = el('ul', 'score-list');
    rows.forEach((row) => {
      const faint = faintRows.includes(row);
      list.append(el('li', '', `${row.title}: ${row.accuracy === null ? 'not completed' : `${row.accuracy}%`}${faint ? ' (the ink is still faint here)' : ''}`));
    });
    card.append(list);

    const nameInput = el('input', 'overlay-input');
    nameInput.type = 'text';
    nameInput.maxLength = 120;
    nameInput.placeholder = 'Your full name for the certificate';
    nameInput.setAttribute('aria-label', 'Name on the certificate');
    nameInput.value = learnerName;
    const actions = el('div', 'ending-actions');

    if (master) {
      card.append(el('p', 'overlay-note', "Check your name, then download your Bard's Certificate of Mastery."), nameInput);
      actions.append(
        button('Download Certificate (PNG)', async () => {
          const name = nameInput.value.trim() || learnerName;
          const blob = await certificateBlob({ name, accuracy: overall, dateText: new Date().toLocaleDateString() });
          downloadBlob(blob, 'bards-certificate-of-mastery.png');
        }, 'btn btn-small btn-primary')
      );
    } else if (faintRows.length) {
      const weakest = faintRows[0];
      card.append(el('p', 'overlay-note', `Your faintest page is ${weakest.title}. Revisit it, practise the challenge again, and your best score will count.`));
      actions.append(button(`Revisit ${weakest.title}`, () => app.show('game', { realmId: weakest.id }), 'btn btn-small btn-primary'));
      faintRows.slice(1).forEach((row) => actions.append(button(`Revisit ${row.title}`, () => app.show('game', { realmId: row.id }), 'btn btn-small')));
    }
    actions.append(
      button('Download Reflection Portfolio', () => {
        const name = nameInput.value.trim() || learnerName;
        downloadBlob(new Blob([portfolioHtml({ name, overall, rows })], { type: 'text/html' }), 'creative-reflection-portfolio.html');
      }, 'btn btn-small'),
      button('Return to the Nexus', () => app.show('nexus'), 'btn btn-small'),
      button('Main Menu', () => app.show('menu'), 'btn btn-small')
    );
    card.append(actions);
    root.append(card);
    voice.speak(master ? MASTER_TEXT : APPRENTICE_TEXT, 'William Shakespeare');
  }

  ceremony();

  return {
    destroy() {
      stopped = true;
      if (ceremony.cleanup) ceremony.cleanup();
      if (fireworks) fireworks.stop();
      voice.stop();
      root.remove();
    }
  };
}
