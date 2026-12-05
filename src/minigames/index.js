import { runRounds } from './rounds.js';
import { runDuel } from './duel.js';
import { runSort } from './sort.js';
import { runCourtroom } from './courtroom.js';
import { runTimeline } from './timeline.js';
import { runMousetrap } from './mousetrap.js';
import { runBoss } from './boss.js';
import { showBriefing } from '../ui/Briefing.js';
import competencyData from '../data/content/competencies.json';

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

export const CHALLENGE_INFO = {
  rounds: {
    name: 'Writing Rounds',
    steps: ["Young Will shares a flat line of writing.", "Choose the replacement that uses a concrete sensory detail that fits the mood.", "Wrong choices give feedback and are removed, so you can try again."],
    scoring: 'Accuracy is the share of rounds you answered correctly on the first try.'
  },
  duel: {
    name: 'Dialogue Duel',
    steps: ["Read Juliet's line, then choose Romeo's reply.", 'Rich, quiet imagery raises Devotion. Loud or blunt speech raises Danger.', 'Reach the Devotion goal before Danger fills up.'],
    scoring: 'Accuracy is the share of your replies that were the best choice, across all attempts.'
  },
  sort: {
    name: 'Character Analysis',
    steps: ['Read each line spoken by Macbeth or Banquo.', 'Tap the category it belongs to.', 'Finish by naming Macbeth\'s tragic flaw.'],
    scoring: 'Accuracy counts lines placed correctly on the first try, plus the final question.'
  },
  courtroom: {
    name: 'The Trial',
    steps: ['Part A: identify the rhetorical technique in three speeches.', 'Part B: choose the four arguments that give the Duke a fair, balanced picture.'],
    scoring: 'Accuracy combines first-try answers in Part A and fair arguments chosen in Part B.'
  },
  timeline: {
    name: 'Narrative Timeline',
    steps: ['Tap an event, then tap the plot stage where it belongs.', 'Check your order. Wrong events return to the pile.', 'Finish by spotting the moment of dramatic irony.'],
    scoring: 'Accuracy counts events correct on the first check, plus the irony question.'
  },
  mousetrap: {
    name: 'The Mousetrap',
    steps: ['Choose stage actions, props, and lines that mirror the crime.', "Watch Claudius's suspicion meter rise.", 'Reach the goal to make Claudius break.'],
    scoring: 'Accuracy is the share of your choices that were the best choice, across all attempts.'
  },
  boss: {
    name: 'The Final Curtain',
    steps: ['Phase 1: name which narrative element the Censor has distorted. Correct answers raise Audience Resonance.', "Phase 2: use the Folio Editor to compose the final four lines from setting, conflict, and tone."],
    scoring: 'Accuracy averages Phase 1 first-try answers and how well your Phase 2 choices work together.'
  }
};

export function startChallenge(challenge, context, onDone) {
  const info = CHALLENGE_INFO[challenge.type];
  const competency = competencyData.competencies.find((c) => c.realmId === context.realmId);
  const sections = [];
  if (competency) sections.push({ heading: 'Learning objective', text: `${competency.name}: ${competency.description}` });
  sections.push({ heading: 'Scoring', text: info.scoring });
  showBriefing({
    title: `Before you begin: ${info.name}`,
    sections,
    steps: info.steps,
    startLabel: 'Start',
    cancelLabel: 'Not yet',
    onStart: () => RUNNERS[challenge.type](challenge, context, onDone)
  });
}
