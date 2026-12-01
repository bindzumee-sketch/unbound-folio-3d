import { runRounds } from './rounds.js';
import { runDuel } from './duel.js';
import { runSort } from './sort.js';
import { runCourtroom } from './courtroom.js';
import { runTimeline } from './timeline.js';
import { runMousetrap } from './mousetrap.js';
import { runBoss } from './boss.js';

const RUNNERS = {
  rounds: runRounds,
  duel: runDuel,
  sort: runSort,
  courtroom: runCourtroom,
  timeline: runTimeline,
  mousetrap: runMousetrap,
  boss: runBoss
};

export const CHALLENGE_LABELS = {
  rounds: 'Help Young Will write his exercise',
  duel: 'Win the Dialogue Duel',
  sort: "Analyze Macbeth's asides",
  courtroom: 'Plead the case in court',
  timeline: 'Arrange the Narrative Timeline',
  mousetrap: 'Direct The Mousetrap',
  boss: 'Defeat the Censor'
};

export function startChallenge(challenge, context, onDone) {
  RUNNERS[challenge.type](challenge, context, onDone);
}
