import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { overallAccuracy, realmAccuracies, MASTER_THRESHOLD } from '../core/Scoring.js';
import { REALMS } from '../data/registry.js';
import { certificateBlob, downloadBlob, portfolioHtml } from '../ending/Certificate.js';
import { voice } from '../audio/Voice.js';

const MASTER_TEXT =
  "The First Folio is fully restored and placed in the Stationers' Hall. William Shakespeare gifts Kit Arden a personal golden quill, acknowledging Kit not just as an apprentice scribe, but as a true composer who understands how narrative craft moves the human soul.";
const APPRENTICE_TEXT =
  'The Globe is saved, and the Folio is bound, though a few pages remain smudged. Shakespeare encourages Kit to revisit the realms where the ink is still faint, because revising and refining your understanding is part of the craft.';

export function createEndingScreen(app) {
  const save = SaveSystem.load();
  if (!save) {
    app.show('menu');
    return { destroy() {} };
  }
  const flags = save.progress.flags;
  const overall = overallAccuracy(flags);
  const accuracies = realmAccuracies(flags);
  const master = overall >= MASTER_THRESHOLD;
  const rows = REALMS.map((entry) => ({
    title: entry.realm.title,
    accuracy: accuracies[entry.id] ?? null,
    reflection: save.progress.reflections[`realm${entry.id}`] || ''
  }));

  const root = el('div', 'screen ending-screen');
  const card = el('div', 'ending-card');
  card.append(
    el('h2', '', master ? 'The Master Composer Ending' : "The Apprentice's Draft Ending"),
    el('p', 'overlay-body', master ? MASTER_TEXT : APPRENTICE_TEXT),
    el('p', 'overlay-sub', `Overall analytical accuracy: ${overall}%`)
  );

  const list = el('ul', 'score-list');
  rows.forEach((row) => {
    const faint = row.accuracy !== null && row.accuracy < MASTER_THRESHOLD;
    list.append(el('li', '', `${row.title}: ${row.accuracy === null ? 'not completed' : `${row.accuracy}%`}${faint && !master ? ' (the ink is still faint here)' : ''}`));
  });
  card.append(list);

  const nameInput = el('input');
  nameInput.type = 'text';
  nameInput.maxLength = 40;
  nameInput.placeholder = 'Your name for the certificate';
  nameInput.value = '';
  const actions = el('div', 'ending-actions');

  if (master) {
    card.append(el('p', 'overlay-note', 'Enter your name, then download your Bard\'s Certificate of Mastery.'), nameInput);
    actions.append(
      button('Download Certificate (PNG)', async () => {
        const name = nameInput.value.trim() || 'Kit Arden';
        const blob = await certificateBlob({ name, accuracy: overall, dateText: new Date().toLocaleDateString() });
        downloadBlob(blob, 'bards-certificate-of-mastery.png');
      }, 'btn btn-small btn-primary')
    );
  }
  actions.append(
    button('Download Reflection Portfolio', () => {
      const name = nameInput.value.trim() || 'Kit Arden';
      downloadBlob(new Blob([portfolioHtml({ name, overall, rows })], { type: 'text/html' }), 'creative-reflection-portfolio.html');
    }, 'btn btn-small'),
    button('Return to the Nexus', () => app.show('nexus'), 'btn btn-small'),
    button('Main Menu', () => app.show('menu'), 'btn btn-small')
  );
  card.append(actions);
  root.append(card);
  app.root.append(root);
  voice.speak(master ? MASTER_TEXT : APPRENTICE_TEXT, 'William Shakespeare');

  return {
    destroy() {
      voice.stop();
      root.remove();
    }
  };
}
