import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { Economy } from '../core/Economy.js';
import { Connectivity } from '../online/Connectivity.js';
import { DuelClient } from '../online/DuelClient.js';
import { publicApi } from '../online/Api.js';
import { isConfigured } from '../online/config.js';
import { allQuestions, pickQuestions } from '../edu/QuestionBank.js';
import { runActivity } from '../edu/ActivityRunner.js';
import { audio } from '../audio/AudioEngine.js';
import { showToast } from '../ui/Toast.js';
import scoring from '../data/content/scoring.json';

export function createDuelScreen(app) {
  const save = SaveSystem.load();
  const root = el('div', 'screen panel-screen scroll-screen');
  const column = el('div', 'menu-column wide-column');
  root.append(column);
  app.root.append(root);
  const client = new DuelClient();
  let view = 'lobby';
  let tick = null;
  let rewarded = 0;
  let answeredIndex = -1;
  const name = save ? save.profile.name : 'Player';

  const stopTick = () => {
    if (tick) clearInterval(tick);
    tick = null;
  };

  function practiceSolo() {
    runActivity({
      title: 'Practice Against the Clock',
      objective: 'Solo practice with the same question types used in duels. This is not a multiplayer match.',
      instructions: ['Each question has a time limit.', 'Your score is saved in your practice history.'],
      questions: pickQuestions(allQuestions(), { mode: 'timed', count: scoring.duel.questions }),
      timed: true,
      onDone: (result) => {
        if (SaveSystem.hasSave()) {
          Economy.recordActivity('practice:duel-solo', result);
          Economy.rewardForPercent('practice:duel-solo', result.percent, 'practice', 'Practice');
        }
      }
    });
  }

  function lobby() {
    view = 'lobby';
    stopTick();
    column.replaceChildren(el('h2', 'screen-title', 'Knowledge Duel'));
    column.append(el('p', 'creator-note', 'Challenge another player. You both answer the same questions at the same time. Correct answers score points, and faster answers score a time bonus.'));
    const status = el('p', 'status-badge');
    status.textContent = Connectivity.label();
    status.dataset.state = Connectivity.status;
    column.append(status);

    if (!save) {
      column.append(el('p', 'overlay-body', 'Create a profile first (New Game) so your duels and rewards are saved.'));
    } else if (!isConfigured()) {
      column.append(el('p', 'overlay-body', 'Multiplayer needs the online server, which has not been set up for this copy of the game. Ask the game administrator, or see docs/MULTIPLAYER_AND_CLOUD.md. Everything else in the game works without it.'));
    } else if (!Connectivity.online) {
      column.append(el('p', 'overlay-body', 'The server cannot be reached right now. Check your connection and try again.'), button('Try again', async () => {
        await Connectivity.check();
        lobby();
      }, 'btn'));
    } else {
      column.append(
        button('Quick Match', quickMatch, 'btn btn-primary'),
        button('Create a Private Room', createRoom, 'btn')
      );
      const codeInput = el('input', 'overlay-input');
      codeInput.placeholder = 'Enter a 5-letter room code';
      codeInput.maxLength = 5;
      codeInput.setAttribute('aria-label', 'Room code');
      column.append(codeInput, button('Join Room', () => joinRoom(codeInput.value), 'btn'), button('Show Leaderboard', showLeaderboard, 'btn'));
    }
    column.append(button('Practice Against the Clock (solo)', practiceSolo, 'btn'), button('Back', () => app.show('menu'), 'btn'));
  }

  async function showLeaderboard() {
    try {
      const result = await publicApi('/api/leaderboard');
      column.replaceChildren(el('h2', 'screen-title', 'Leaderboard'));
      if (!result.leaderboard.length) column.append(el('p', 'overlay-body', 'No duels have been played yet.'));
      result.leaderboard.forEach((row, i) => column.append(el('p', 'journal-note', `${i + 1}. ${row.name}: ${row.wins} wins, ${row.played} played, ${row.points} points`)));
      column.append(button('Back', lobby, 'btn'));
    } catch {
      showToast('Could not load the leaderboard.', 2600);
    }
  }

  async function quickMatch() {
    column.replaceChildren(el('h2', 'screen-title', 'Finding an opponent...'), el('p', 'overlay-body', 'Waiting for another player to start Quick Match. This can take a while if nobody else is online.'));
    column.append(button('Cancel', async () => {
      await client.cancelQuickMatch();
      lobby();
    }, 'btn'));
    try {
      await client.quickMatch(name);
      enterRoom();
    } catch (error) {
      if (view !== 'lobby') {
        showToast(error.code === 'match-expired' ? 'No opponent found. Try again.' : 'Matchmaking failed.', 3000);
        lobby();
      }
    }
  }

  async function createRoom() {
    try {
      await client.createRoom(name);
      enterRoom();
    } catch {
      showToast('Could not create a room.', 2600);
    }
  }

  async function joinRoom(code) {
    if (!/^[A-Za-z0-9]{5}$/.test(code.trim())) {
      showToast('Room codes have 5 letters or numbers.', 2600);
      return;
    }
    try {
      await client.join(code, name);
      enterRoom();
    } catch (error) {
      showToast(error.code === 'room-full' ? 'That room is full.' : error.code === 'no-room' ? 'No room with that code.' : 'Could not join the room.', 3000);
    }
  }

  function enterRoom() {
    view = 'room';
    answeredIndex = -1;
    client.onChange((event) => {
      if (event === 'connection') {
        showToast('Connection interrupted. Reconnecting...', 2000);
        return;
      }
      render();
    });
  }

  function scoreboard(state) {
    const box = el('div', 'scoreboard');
    state.players.forEach((p) => box.append(el('p', 'journal-note', `${p.id === state.you ? 'You' : p.name}: ${p.score} points${p.connected ? '' : ' (disconnected)'}${state.phase === 'question' && p.answered ? ' \u2713 answered' : ''}`)));
    return box;
  }

  function render() {
    const state = client.state;
    if (!state || view !== 'room') return;
    stopTick();
    column.replaceChildren(el('h2', 'screen-title', `Room ${state.code}`));

    if (state.phase === 'lobby') {
      column.append(el('p', 'overlay-body', `Share this code with a friend: ${state.code}`), el('p', 'overlay-note', 'Waiting for your opponent to join...'));
      column.append(button('Leave', leave, 'btn'));
      return;
    }
    column.append(scoreboard(state));

    if (state.phase === 'countdown') {
      const text = el('p', 'result-score', '');
      column.append(el('p', 'overlay-body', `${state.players.map((p) => p.name).join(' vs ')} - get ready!`), text);
      const update = () => (text.textContent = String(Math.max(1, Math.ceil(client.secondsLeft()))));
      update();
      tick = setInterval(update, 200);
      return;
    }

    if (state.phase === 'question' || state.phase === 'reveal') {
      const q = state.question;
      column.append(el('p', 'overlay-note', `Question ${state.index + 1} of ${state.total}`), el('p', 'overlay-body', q.prompt));
      if (state.phase === 'question') {
        const timer = el('p', 'timer-text');
        timer.setAttribute('role', 'timer');
        const done = answeredIndex === state.index;
        const options = el('div', 'game-options');
        const send = async (choice) => {
          if (answeredIndex === state.index) return;
          answeredIndex = state.index;
          try {
            await client.answer(choice);
            audio.sfx('interact');
          } catch {
            showToast('Could not send your answer.', 2000);
          }
          render();
        };
        if (q.type === 'mcq') q.options.forEach((text, i) => {
          const node = button(text, () => send(i), 'game-option');
          node.disabled = done;
          options.append(node);
        });
        else if (q.type === 'tf') [[true, 'True'], [false, 'False']].forEach(([value, text]) => {
          const node = button(text, () => send(value), 'game-option');
          node.disabled = done;
          options.append(node);
        });
        else {
          const input = el('input', 'overlay-input');
          input.setAttribute('aria-label', 'Your answer');
          input.disabled = done;
          const submit = button('Submit', () => input.value.trim() && send(input.value), 'btn btn-primary');
          submit.disabled = done;
          input.addEventListener('keydown', (event) => event.key === 'Enter' && input.value.trim() && send(input.value));
          options.append(input, submit);
        }
        column.append(timer, options);
        if (done) column.append(el('p', 'overlay-note', 'Answer locked in. Waiting for your opponent...'));
        const update = () => (timer.textContent = `Time left: ${Math.ceil(client.secondsLeft())} seconds`);
        update();
        tick = setInterval(update, 250);
      } else {
        const mine = state.reveal.results.find((r) => r.id === state.you);
        column.append(el('p', 'game-feedback-title', mine && mine.correct ? `\u2713 Correct! +${mine.points} points` : mine && mine.answered ? '\u2717 Not quite.' : "\u23F1 Time's up."), el('p', 'overlay-body', `Correct answer: ${state.reveal.correct}`));
        state.reveal.results.filter((r) => r.id !== state.you).forEach((r) => {
          const who = state.players.find((p) => p.id === r.id);
          column.append(el('p', 'journal-note', `${who.name}: ${r.correct ? `\u2713 +${r.points}` : r.answered ? '\u2717' : 'no answer'}`));
        });
      }
      return;
    }

    if (state.phase === 'finished') finished(state);
  }

  function finished(state) {
    const result = state.result;
    const won = result.winnerId === state.you;
    const draw = result.winnerId === null;
    const key = `duel:${state.code}:${state.result.ranking.map((r) => r.score).join('-')}:${rewarded}`;
    if (!column.dataset.rewarded || column.dataset.rewarded !== key) {
      column.dataset.rewarded = key;
      rewarded += 1;
      Economy.recordDuel({ won });
      Economy.grantOnce(`${key}`, {
        xp: scoring.xp.duelParticipation + (won ? scoring.xp.duelWin : 0),
        coins: scoring.coins.duelParticipation + (won ? scoring.coins.duelWin : 0)
      }, 'Knowledge Duel');
      audio.sfx(won ? 'success' : 'defeat');
    }
    column.replaceChildren(el('h2', 'screen-title', draw ? 'It is a draw!' : won ? 'You win!' : 'You lost this round'));
    result.ranking.forEach((row, i) => column.append(el('p', 'overlay-body', `${i + 1}. ${row.id === state.you ? 'You' : row.name}: ${row.score} points, ${row.correct} of ${result.total} correct`)));
    column.append(el('p', 'overlay-note', 'Rewards: participation XP and coins, plus a bonus for winning.'));
    const voted = state.rematch.includes(state.you);
    const rematch = button(voted ? 'Waiting for opponent...' : 'Rematch', async () => {
      await client.rematch();
    }, 'btn btn-primary');
    rematch.disabled = voted;
    column.append(rematch, button('Leave', leave, 'btn'));
  }

  async function leave() {
    stopTick();
    await client.leave();
    view = 'lobby';
    lobby();
  }

  lobby();
  const off = Connectivity.onChange(() => view === 'lobby' && lobby());
  return {
    destroy() {
      off();
      stopTick();
      client.cancelQuickMatch(false);
      client.leave();
      root.remove();
    }
  };
}
