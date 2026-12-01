import { el, button } from '../ui/dom.js';
import { openGame, optionButton, shuffled, percent } from './shell.js';

export function runCourtroom(challenge, ctx, onDone) {
  const { panel, close } = openGame('The Trial');
  const body = el('div');
  panel.append(body);
  let part = 0;
  let firstTry = 0;

  function renderExcerpt() {
    const item = challenge.partA[part];
    let missed = false;
    body.replaceChildren();
    const options = el('div', 'game-options');
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    body.append(
      el('p', 'overlay-sub', `Part A: Rhetoric (${part + 1} of ${challenge.partA.length})`),
      el('div', 'card-box', `"${item.excerpt}"`),
      el('p', 'overlay-body', item.prompt),
      options,
      feedback,
      actions
    );
    shuffled(item.options).forEach((option) => {
      options.append(
        optionButton(option.text, (node) => {
          feedback.textContent = option.feedback;
          if (option.correct) {
            if (!missed) firstTry += 1;
            node.classList.add('correct');
            options.querySelectorAll('button').forEach((b) => (b.disabled = true));
            actions.append(
              button('Next', () => {
                part += 1;
                if (part < challenge.partA.length) renderExcerpt();
                else renderCase();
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
  }

  function renderCase() {
    const spec = challenge.partB;
    const chosen = new Set();
    body.replaceChildren(el('p', 'overlay-sub', 'Part B: Build the Case'), el('p', 'overlay-body', spec.prompt));
    const list = el('div', 'game-options');
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    const present = button('Present to the Duke', () => judge(), 'overlay-button overlay-primary');
    present.disabled = true;
    const cards = shuffled(spec.cards);
    cards.forEach((card) => {
      list.append(
        optionButton(card.text, (node) => {
          if (chosen.has(card)) {
            chosen.delete(card);
            node.classList.remove('selected');
          } else if (chosen.size < spec.picks) {
            chosen.add(card);
            node.classList.add('selected');
          }
          present.disabled = chosen.size !== spec.picks;
          feedback.textContent = `${chosen.size} of ${spec.picks} chosen`;
        })
      );
    });
    actions.append(present);
    body.append(list, feedback, actions);

    function judge() {
      let good = 0;
      list.querySelectorAll('button').forEach((node, i) => {
        const card = cards[i];
        node.disabled = true;
        if (chosen.has(card)) {
          node.classList.add(card.good ? 'correct' : 'wrong');
          node.textContent = `${card.text}  (${card.feedback})`;
          if (card.good) good += 1;
        }
      });
      present.remove();
      feedback.textContent = `The Duke weighs your case: ${good} of ${spec.picks} arguments were fair and balanced.`;
      actions.append(
        button('Continue', () => {
          close();
          onDone({ accuracy: percent(firstTry + good, challenge.partA.length + spec.picks) });
        }, 'overlay-button overlay-primary')
      );
    }
  }

  renderExcerpt();
}
