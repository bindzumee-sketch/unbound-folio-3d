import { el, button } from '../ui/dom.js';
import { openGame, createMeter, optionButton, percent } from './shell.js';
import { voice } from '../audio/Voice.js';

const ELEMENTS = [
  ['character', 'Character'],
  ['setting', 'Setting'],
  ['plot', 'Plot'],
  ['conflict', 'Conflict'],
  ['dialogue', 'Dialogue']
];

export function coherenceScore(choices) {
  const tags = Object.values(choices).map((choice) => choice.tag);
  const hope = tags.filter((tag) => tag === 'hope').length;
  const tragic = tags.filter((tag) => tag === 'tragic').length;
  return Math.round((Math.max(hope, tragic) / 3) * 100);
}

export function runBoss(challenge, ctx, onDone) {
  const { panel, close } = openGame('The Final Curtain');
  const resonance = createMeter('Audience Resonance');
  const censor = createMeter('The Censor', 'meter-danger');
  const meters = el('div', 'meters');
  meters.append(resonance.node, censor.node);
  const body = el('div');
  panel.append(meters, body);

  const waves = challenge.waves;
  let index = 0;
  let firstTry = 0;
  let resonanceValue = 0;
  let censorValue = 100;
  const showMeters = () => {
    resonance.set(resonanceValue, 100);
    censor.set(censorValue, 100);
  };

  function renderWave() {
    const wave = waves[index];
    let missed = false;
    body.replaceChildren();
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    const row = el('div', 'element-row');
    body.append(
      el('p', 'overlay-sub', `Phase 1: Live Performance Battle (distortion ${index + 1} of ${waves.length})`),
      el('div', 'distortion', wave.distortion),
      el('p', 'overlay-body', 'The Censor has distorted the script. Which narrative element must you restore?'),
      row,
      feedback,
      actions
    );
    ELEMENTS.forEach(([id, label]) => {
      row.append(
        optionButton(label, (node) => {
          if (id === wave.element) {
            if (!missed) firstTry += 1;
            node.classList.add('correct');
            row.querySelectorAll('button').forEach((b) => (b.disabled = true));
            resonanceValue = Math.min(100, resonanceValue + 100 / waves.length);
            censorValue = Math.max(10, censorValue - 90 / waves.length);
            showMeters();
            feedback.textContent = `Restored: "${wave.restored}"`;
            voice.speak(wave.restored, 'William Shakespeare');
            actions.append(
              button(index + 1 >= waves.length ? 'Continue' : 'Next Distortion', () => {
                index += 1;
                if (index < waves.length) renderWave();
                else renderTransition();
              }, 'overlay-button overlay-primary')
            );
          } else {
            missed = true;
            node.classList.add('wrong');
            node.disabled = true;
            resonanceValue = Math.max(0, resonanceValue - 8);
            showMeters();
            feedback.textContent = `The Censor strikes! ${wave.explain} Look again.`;
          }
        })
      );
    });
  }

  function renderTransition() {
    body.replaceChildren(
      el('p', 'overlay-body', 'At the edge of defeat, the Censor erases the final lines of the play, and the stage goes dark. Only the Folio Editor can write the ending now.'),
      button('Open the Folio Editor', renderEditor, 'overlay-button overlay-primary')
    );
  }

  function renderEditor() {
    const groups = [
      ['setting', 'Setting cue'],
      ['conflict', 'Conflict resolution'],
      ['tone', 'Dialogue tone']
    ];
    const choices = {};
    body.replaceChildren(el('p', 'overlay-sub', 'Phase 2: The Composer\'s Synthesis. Choose one option in each group to compose the final four lines.'));
    const preview = el('div', 'preview-lines');
    const actions = el('div', 'overlay-nav');
    const lock = button('Lock In the Ending', () => deliver(choices), 'overlay-button overlay-primary');
    lock.disabled = true;

    const renderPreview = () => {
      preview.replaceChildren();
      groups.forEach(([key]) => {
        preview.append(el('div', '', choices[key] ? choices[key].line : '...'));
      });
      preview.append(el('div', '', challenge.resolution.closing));
      lock.disabled = groups.some(([key]) => !choices[key]);
    };

    groups.forEach(([key, label]) => {
      body.append(el('p', 'overlay-note', label));
      const list = el('div', 'game-options');
      challenge.resolution[key].forEach((option) => {
        list.append(
          optionButton(option.label, (node) => {
            choices[key] = option;
            list.querySelectorAll('button').forEach((b) => b.classList.remove('selected'));
            node.classList.add('selected');
            renderPreview();
          })
        );
      });
      body.append(list);
    });
    actions.append(lock);
    body.append(el('p', 'overlay-note', 'Your four-line resolution'), preview, actions);
    renderPreview();
  }

  function deliver(choices) {
    const phase1 = percent(firstTry, waves.length);
    const coherence = coherenceScore(choices);
    const lines = [choices.setting.line, choices.conflict.line, choices.tone.line, challenge.resolution.closing];
    voice.speak(lines.join(' '), 'Richard Burbage');
    body.replaceChildren(el('p', 'overlay-sub', 'Richard Burbage steps into the light and delivers your ending.'));
    const stage = el('div', 'preview-lines');
    body.append(stage);
    lines.forEach((line, i) => {
      setTimeout(() => stage.append(el('div', '', line)), 900 * (i + 1));
    });
    setTimeout(() => {
      resonanceValue = 100;
      censorValue = 0;
      showMeters();
      const note = coherence >= 100
        ? 'Setting, conflict, and tone all pull in the same direction.'
        : coherence >= 67
          ? 'Two of your three choices pull in the same direction. A little more unity would strengthen the ending.'
          : 'Your choices pull in different directions, so the ending lacks unity.';
      body.append(
        el('p', 'overlay-body', `The ink turns to golden light and the Censor shatters. ${note}`),
        button('Continue', () => {
          close();
          onDone({ accuracy: Math.round((phase1 + coherence) / 2), phase1, coherence, lines });
        }, 'overlay-button overlay-primary')
      );
    }, 900 * (lines.length + 1));
  }

  showMeters();
  renderWave();
}
