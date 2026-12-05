import { shuffled } from './shell.js';

const QUILL = "Bard's Quill";

export function runRounds(challenge, { dialogue }, onDone) {
  const rounds = challenge.rounds;
  let index = 0;
  let firstTry = 0;
  const byFocus = {};

  const ask = (round, options, isFirstAttempt) => {
    dialogue.choose(
      {
        speaker: `Kit (${round.focus})`,
        prompt: round.prompt,
        options: options.map((option) => ({ label: option.text, value: option }))
      },
      (picked) => {
        dialogue.show([{ speaker: QUILL, text: picked.feedback }], () => {
          if (picked.correct) {
            if (isFirstAttempt) firstTry += 1;
            byFocus[round.focus] = isFirstAttempt;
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
      onDone({ accuracy: Math.round((firstTry / rounds.length) * 100), byFocus });
      return;
    }
    const round = rounds[index];
    dialogue.show([{ speaker: 'Young Will', text: round.willLine }], () => ask(round, shuffled(round.options), true));
  };
  next();
}
