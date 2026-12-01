import { el, button } from '../ui/dom.js';
import { openGame, createMeter, optionButton, shuffled, percent } from './shell.js';
import { voice } from '../audio/Voice.js';

export function runMousetrap(challenge, ctx, onDone) {
  const { panel, close } = openGame('The Mousetrap');
  const meter = createMeter("Claudius's Suspicion", 'meter-danger');
  const meters = el('div', 'meters');
  meters.append(meter.node);
  const body = el('div');
  panel.append(el('p', 'overlay-sub', 'Direct the play within the play. Choose actions, props, and lines that mirror the crime.'), meters, body);

  let step = 0;
  let suspicion = 0;
  let best = 0;
  let picks = 0;
  const reaction = () => [...challenge.reactions].reverse().find((r) => suspicion >= r.min).text;
  const restart = () => {
    step = 0;
    suspicion = 0;
    meter.set(0, 100);
    render();
  };

  function render() {
    const current = challenge.steps[step];
    body.replaceChildren();
    const options = el('div', 'game-options');
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    body.append(
      el('p', 'overlay-note', `${current.category} (step ${step + 1} of ${challenge.steps.length})`),
      el('p', 'overlay-body', current.prompt),
      options,
      feedback,
      actions
    );
    shuffled(current.options).forEach((option) => {
      options.append(
        optionButton(option.text, (node) => {
          picks += 1;
          if (option.best) best += 1;
          suspicion = Math.min(100, suspicion + option.delta);
          meter.set(suspicion, 100);
          node.classList.add(option.best ? 'correct' : 'wrong');
          options.querySelectorAll('button').forEach((b) => (b.disabled = true));
          feedback.textContent = `${option.feedback} ${reaction()}`;
          voice.speak(reaction(), 'King Claudius');
          actions.append(
            button(step + 1 >= challenge.steps.length ? 'See the Result' : 'Next', () => {
              step += 1;
              if (step < challenge.steps.length) render();
              else conclude();
            }, 'overlay-button overlay-primary')
          );
        })
      );
    });
  }

  function conclude() {
    if (suspicion >= challenge.goal) {
      body.replaceChildren(
        el('p', 'overlay-body', 'Claudius leaps to his feet and calls for light. The court is in uproar, and Hamlet has his proof.'),
        button('Continue', () => {
          close();
          onDone({ accuracy: percent(best, picks) });
        }, 'overlay-button overlay-primary')
      );
    } else {
      body.replaceChildren(
        el('p', 'overlay-body', "Claudius watches calmly and the trap does not spring. The mirror was not sharp enough. Try again with choices that echo the crime more closely."),
        button('Try Again', restart, 'overlay-button overlay-primary')
      );
    }
  }

  render();
}
