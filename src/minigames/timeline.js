import { el, button } from '../ui/dom.js';
import { openGame, optionButton, shuffled, percent } from './shell.js';

export function runTimeline(challenge, ctx, onDone) {
  const { panel, close } = openGame('The Narrative Timeline');
  panel.append(el('p', 'overlay-sub', 'Tap an event, then tap a slot to place it. Tap a placed event to take it back.'));
  const body = el('div');
  panel.append(body);
  const slots = Array(challenge.slots.length).fill(null);
  let selected = null;
  let checked = false;
  let firstCheckCorrect = 0;
  let marks = [];

  const pool = () => challenge.events.filter((event) => !slots.includes(event));

  function render() {
    body.replaceChildren();
    const slotList = el('div');
    challenge.slots.forEach((label, i) => {
      const row = el('div', 'timeline-slot');
      const box = el('div', `slot-box${slots[i] ? ' filled' : ''}${marks[i] === true ? ' correct' : marks[i] === false ? ' wrong' : ''}`, slots[i] ? slots[i].text : 'Empty');
      box.addEventListener('click', () => {
        if (selected && marks[i] !== true) {
          if (slots[i]) slots[i] = null;
          slots[i] = selected;
          selected = null;
        } else if (slots[i] && marks[i] !== true) {
          slots[i] = null;
        }
        render();
      });
      row.append(el('div', 'timeline-label', label), box);
      slotList.append(row);
    });
    const options = el('div', 'game-options');
    pool().forEach((event) => {
      const node = optionButton(event.text, () => {
        selected = selected === event ? null : event;
        render();
      });
      if (selected === event) node.classList.add('selected');
      options.append(node);
    });
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    const check = button('Check Order', evaluate, 'overlay-button overlay-primary');
    check.disabled = slots.some((slot) => !slot);
    actions.append(check);
    body.append(slotList, el('p', 'overlay-note', 'Scrambled events'), options, feedback, actions);
  }

  function evaluate() {
    marks = slots.map((event, i) => event.slot === i);
    const correct = marks.filter(Boolean).length;
    if (!checked) {
      checked = true;
      firstCheckCorrect = correct;
    }
    if (correct === slots.length) {
      render();
      const nav = body.querySelector('.overlay-nav');
      if (nav) nav.remove();
      renderIrony();
      return;
    }
    slots.forEach((event, i) => {
      if (!marks[i]) slots[i] = null;
    });
    marks = marks.map((mark) => (mark ? true : null));
    render();
    body.querySelector('.game-feedback').textContent = `${correct} of ${slots.length} are in the right place. The rest return to the pile. Think about cause and effect.`;
  }

  function renderIrony() {
    const question = challenge.irony;
    let missed = false;
    const options = el('div', 'game-options');
    const feedback = el('p', 'game-feedback');
    const actions = el('div', 'overlay-nav');
    body.append(el('p', 'overlay-body', question.prompt), options, feedback, actions);
    shuffled(question.options).forEach((option) => {
      options.append(
        optionButton(option.text, (node) => {
          feedback.textContent = option.feedback;
          if (option.correct) {
            node.classList.add('correct');
            options.querySelectorAll('button').forEach((b) => (b.disabled = true));
            actions.append(
              button('Finish', () => {
                close();
                onDone({ accuracy: percent(firstCheckCorrect + (missed ? 0 : 1), slots.length + 1) });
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

  render();
}
