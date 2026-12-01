import { el, button } from '../ui/dom.js';
import { openGame, optionButton, shuffled, percent } from './shell.js';

export function runSort(challenge, ctx, onDone) {
  const { panel, close } = openGame('Character Analysis');
  panel.append(el('p', 'overlay-sub', 'Inspect each line and place it where it belongs in the study of Macbeth and Banquo.'));
  const body = el('div');
  panel.append(body);
  const cards = shuffled(challenge.cards);
  let index = 0;
  let firstTry = 0;

  function renderCard() {
    const card = cards[index];
    let missed = false;
    body.replaceChildren();
    const box = el('div', 'card-box');
    box.append(el('div', 'card-speaker', card.speaker), el('div', '', `"${card.text}"`));
    const row = el('div', 'bucket-row');
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    challenge.buckets.forEach((bucket) => {
      row.append(
        optionButton(bucket.label, (node) => {
          if (bucket.id === card.bucket) {
            if (!missed) firstTry += 1;
            node.classList.add('correct');
            feedback.textContent = card.feedback;
            row.querySelectorAll('button').forEach((b) => (b.disabled = true));
            actions.append(
              button(index + 1 >= cards.length ? 'Continue' : 'Next Line', () => {
                index += 1;
                if (index < cards.length) renderCard();
                else renderFinal();
              }, 'overlay-button overlay-primary')
            );
          } else {
            missed = true;
            node.classList.add('wrong');
            node.disabled = true;
            feedback.textContent = 'Not quite. Think about what the speaker wants, fears, or suspects.';
          }
        })
      );
    });
    body.append(el('p', 'overlay-note', `Line ${index + 1} of ${cards.length}`), box, row, feedback, actions);
  }

  function renderFinal() {
    const question = challenge.finalQuestion;
    let missed = false;
    body.replaceChildren(el('p', 'overlay-body', question.prompt));
    const options = el('div', 'game-options');
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    shuffled(question.options).forEach((option) => {
      options.append(
        optionButton(option.text, (node) => {
          feedback.textContent = option.feedback;
          if (option.correct) {
            node.classList.add('correct');
            options.querySelectorAll('button').forEach((b) => (b.disabled = true));
            const total = cards.length + 1;
            const score = firstTry + (missed ? 0 : 1);
            actions.append(
              button('Finish', () => {
                close();
                onDone({ accuracy: percent(score, total) });
              }, 'overlay-button overlay-primary')
            );
          } else {
            missed = true;
            node.classList.add('wrong');
            node.disabled = true;
          }
        })
      );
    });
    body.append(options, feedback, actions);
  }

  renderCard();
}
