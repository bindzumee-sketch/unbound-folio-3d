import { el, button } from '../ui/dom.js';
import { openGame, createMeter, optionButton, shuffled, percent } from './shell.js';
import { voice } from '../audio/Voice.js';

export function runDuel(challenge, ctx, onDone) {
  const { panel, close } = openGame('Dialogue Duel');
  const [firstName, secondName] = challenge.meterNames;
  const devotionMeter = createMeter(firstName);
  const dangerMeter = createMeter(secondName, 'meter-danger');
  const meters = el('div', 'meters');
  meters.append(devotionMeter.node, dangerMeter.node);
  const body = el('div');
  panel.append(
    el('p', 'overlay-sub', "Answer as Romeo. Win Juliet's heart with figurative language, and keep the guards from hearing."),
    meters,
    body
  );

  let turn = 0;
  let devotion = 0;
  let danger = 0;
  let best = 0;
  let picks = 0;
  const refresh = () => {
    devotionMeter.set(devotion, 100);
    dangerMeter.set(danger, challenge.dangerLimit);
  };
  const restart = () => {
    turn = 0;
    devotion = 0;
    danger = 0;
    refresh();
    renderTurn();
  };
  const failure = (message) => {
    body.replaceChildren(el('p', 'overlay-body', message), button('Try Again', restart, 'overlay-button overlay-primary'));
  };

  function renderTurn() {
    const current = challenge.turns[turn];
    body.replaceChildren();
    voice.speak(current.line, 'Juliet');
    const options = el('div', 'game-options');
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    body.append(el('p', 'game-line', `Juliet: "${current.line}"`), el('p', 'overlay-body', current.prompt), options, feedback, actions);
    shuffled(current.options).forEach((option) => {
      options.append(
        optionButton(option.text, (node) => {
          picks += 1;
          if (option.best) best += 1;
          devotion = Math.min(100, Math.max(0, devotion + option.devotion));
          danger = Math.max(0, danger + option.danger);
          refresh();
          feedback.textContent = option.feedback;
          options.querySelectorAll('button').forEach((b) => (b.disabled = true));
          node.classList.add(option.best ? 'correct' : 'wrong');
          if (danger >= challenge.dangerLimit) {
            actions.append(button('Continue', () => failure('The guards have heard you! Lanterns swing toward the balcony. Try again, and keep your voice low and your language rich.'), 'overlay-button overlay-primary'));
            return;
          }
          actions.append(
            button(turn + 1 >= challenge.turns.length ? 'Finish the Duel' : 'Next', () => {
              turn += 1;
              if (turn < challenge.turns.length) renderTurn();
              else if (devotion >= challenge.devotionGoal) finish();
              else failure('Your words were gentle, but they lacked heat. Juliet is not yet sure of you. Try again with richer imagery.');
            }, 'overlay-button overlay-primary')
          );
        })
      );
    });
  }

  function finish() {
    body.replaceChildren(
      el('p', 'overlay-body', 'Juliet leans over the balcony and smiles. Your words carried love without alerting a single guard.'),
      button('Continue', () => {
        close();
        onDone({ accuracy: percent(best, picks) });
      }, 'overlay-button overlay-primary')
    );
  }

  refresh();
  renderTurn();
}
