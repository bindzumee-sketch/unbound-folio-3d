import { el, button } from './dom.js';
import { openGame } from '../minigames/shell.js';
import { runActivity } from '../edu/ActivityRunner.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { Economy } from '../core/Economy.js';
import { tasksForRealm, isSideTaskDone, completeSideTask, recordSideTaskAttempt, sideTaskSummary, SIDE_PASS_PERCENT } from '../core/SideTasks.js';
import { record } from '../online/Records.js';
import { showToast } from './Toast.js';

/** The side-task board for one realm: optional challenges that unlock wardrobe items. */
export function showSideTasks(realmId, { onChange } = {}) {
  const { panel, close } = openGame('Side Tasks');
  const body = el('div');
  panel.append(body);

  function draw() {
    const save = SaveSystem.load();
    const list = tasksForRealm(realmId);
    const summary = sideTaskSummary(save, realmId);
    body.replaceChildren(
      el('p', 'overlay-body', 'Optional challenges from this realm. Each one earns coins and XP the first time you pass, and finishing them all unlocks a wardrobe reward.'),
      el('p', 'overlay-sub', `${summary.done} of ${summary.total} complete`)
    );
    if (!list.length) body.append(el('p', 'overlay-note', 'This realm has no side tasks yet.'));
    list.forEach((task) => {
      const done = isSideTaskDone(save, task.id);
      const best = save.progress.flags.sideTasks?.[task.id]?.best;
      const row = el('div', 'sidetask-row');
      row.append(
        el('h3', '', `${done ? '✓ ' : ''}${task.title}`),
        el('p', 'overlay-body', task.intro),
        el('p', 'overlay-note', `${task.questions.length} questions. Pass with ${SIDE_PASS_PERCENT}% or more.${best !== undefined ? ` Best: ${best}%.` : ''}`)
      );
      row.append(button(done ? 'Play Again' : 'Start', () => start(task), 'overlay-button overlay-primary'));
      body.append(row);
    });
    const nav = el('div', 'overlay-nav');
    nav.append(button('Close', close, 'overlay-button'));
    body.append(nav);
  }

  function start(task) {
    close();
    runActivity({
      title: task.title,
      objective: task.intro,
      instructions: ['Answer each question about this realm.'],
      questions: task.questions,
      passPercent: SIDE_PASS_PERCENT,
      onDone: (result) => {
        const activityId = task.id.replace(':', ':sidetask:');
        Economy.recordActivity(activityId, result);
        const updated = SaveSystem.update((save) => {
          if (result.passed) completeSideTask(save, task.id, result.percent);
          else recordSideTaskAttempt(save, task.id, result.percent);
        });
        record('sidetask', { realmId: task.realmId, activityId: task.id, percent: result.percent, completed: Boolean(result.passed) });
        if (result.passed) {
          const first = Economy.grantOnce(`sidetask:${task.id}`, { xp: Economy.scoring.xp.sideTask, coins: Economy.scoring.coins.sideTask }, 'Side task');
          const left = updated ? sideTaskSummary(updated, realmId) : null;
          if (left && left.done === left.total) showToast('All side tasks here are complete. Check the Wardrobe for your reward!', 5000);
          else showToast(first.result && first.result.granted ? 'Side task complete! Reward earned.' : 'Side task complete.');
        } else {
          showToast('Not yet. Try the side task again.');
        }
        if (onChange) onChange();
        showSideTasks(realmId, { onChange });
      },
      onCancel: () => showSideTasks(realmId, { onChange })
    });
  }

  draw();
}
