import { el, button } from '../ui/dom.js';
import { openGame } from '../minigames/shell.js';
import { Economy } from '../core/Economy.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { runActivity } from './ActivityRunner.js';
import { pickQuestions, questionsForLesson } from './QuestionBank.js';
import * as offline from './offlineVideo.js';
import lessonData from '../data/content/lessons.json';

export const lessonMeta = (realmId) => lessonData.lessons.find((lesson) => lesson.realmId === realmId) || null;

const isSameOrigin = (src) => {
  try {
    return new URL(src, location.href).origin === location.origin;
  } catch {
    return false;
  }
};

export function openLesson({ realmId, realmLesson, onDone }) {
  const meta = lessonMeta(realmId) || { id: `realm${realmId}-lesson`, title: realmLesson.title, required: true, video: null, resources: [], check: null };
  const slides = realmLesson.slides || [];
  const saved = (SaveSystem.load()?.lessons || {})[meta.id] || { position: 0, completed: false };
  const { panel, close } = openGame(meta.title || realmLesson.title);
  panel.append(el('p', 'overlay-sub', meta.description || ''));
  if (meta.objective) panel.append(el('p', 'overlay-body', meta.objective));

  const needs = { video: false, slides: slides.length > 0 };
  let videoDone = !meta.video || saved.completed;
  let slidesDone = slides.length === 0;
  const finishRow = el('div', 'overlay-nav');
  const finish = button('Finish Lesson', () => complete(), 'overlay-button overlay-primary');
  const status = el('p', 'overlay-note');

  const refresh = () => {
    const missing = [];
    if (!videoDone) missing.push('finish the video');
    if (!slidesDone) missing.push('read all lesson notes');
    finish.disabled = meta.required && missing.length > 0;
    status.textContent = missing.length ? `To finish: ${missing.join(' and ')}.` : 'Ready to finish.';
  };

  if (meta.video) {
    const video = meta.video;
    if (video.kind === 'embed') {
      const frame = el('iframe', 'lesson-frame');
      frame.src = video.src;
      frame.title = meta.title;
      frame.allowFullscreen = true;
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
      panel.append(frame, button('I finished watching', () => {
        videoDone = true;
        Economy.recordLesson(meta.id, { videoDone: true });
        refresh();
      }, 'overlay-button'));
    } else {
      const player = el('video');
      player.controls = true;
      player.playsInline = true;
      player.preload = 'metadata';
      if (video.poster) player.poster = video.poster;
      player.src = video.src;
      (video.captions || []).forEach((caption) => {
        const track = el('track');
        track.kind = 'captions';
        track.label = caption.label;
        track.srclang = caption.lang;
        track.src = caption.src;
        player.append(track);
      });
      let lastSaved = 0;
      player.addEventListener('loadedmetadata', () => {
        if (saved.position > 3 && saved.position < player.duration - 5) player.currentTime = saved.position;
      });
      player.addEventListener('timeupdate', () => {
        const now = Date.now();
        if (now - lastSaved > 4000) {
          lastSaved = now;
          Economy.recordLesson(meta.id, { position: Math.floor(player.currentTime) });
        }
        if (player.duration && player.currentTime / player.duration >= 0.9 && !videoDone) {
          videoDone = true;
          Economy.recordLesson(meta.id, { videoDone: true, position: Math.floor(player.currentTime) });
          refresh();
        }
      });
      player.addEventListener('ended', () => {
        videoDone = true;
        Economy.recordLesson(meta.id, { videoDone: true, position: 0 });
        refresh();
      });
      player.addEventListener('error', () => {
        videoDone = true;
        status.textContent = 'The video could not be loaded. You can continue with the lesson notes.';
        refresh();
      });
      panel.append(player);
      if (saved.position > 3 && !saved.completed) panel.append(el('p', 'overlay-note', `Resuming from ${Math.floor(saved.position / 60)}:${String(saved.position % 60).padStart(2, '0')}.`));
      if (offline.supported() && isSameOrigin(video.src)) {
        const cacheStatus = el('p', 'overlay-note');
        const toggle = button('Save video for offline use', async () => {
          toggle.disabled = true;
          try {
            if (await offline.isCached(video.src)) {
              await offline.removeOffline(video.src);
              cacheStatus.textContent = 'Offline copy removed.';
              toggle.textContent = 'Save video for offline use';
            } else {
              const bytes = await offline.saveForOffline(video.src);
              cacheStatus.textContent = `Saved for offline use${bytes ? ` (${(bytes / 1048576).toFixed(1)} MB)` : ''}.`;
              toggle.textContent = 'Remove offline copy';
            }
          } catch (error) {
            cacheStatus.textContent = error.message || 'Could not save the video.';
          }
          toggle.disabled = false;
        }, 'overlay-button');
        offline.isCached(video.src).then((cached) => {
          if (cached) {
            toggle.textContent = 'Remove offline copy';
            cacheStatus.textContent = 'This video is saved for offline use.';
          }
        });
        panel.append(toggle, cacheStatus);
      }
    }
  } else {
    panel.append(el('p', 'placeholder-box', 'Video not yet supplied. The lesson notes below cover the same learning objective. A video can be added in src/data/content/lessons.json.'));
  }

  if (slides.length) {
    let index = 0;
    const heading = el('h3');
    const text = el('p', 'overlay-body');
    const counter = el('p', 'overlay-note');
    const nav = el('div', 'overlay-nav');
    const back = button('Back', () => {
      index -= 1;
      render();
    }, 'overlay-button');
    const next = button('Next', () => {
      index += 1;
      render();
    }, 'overlay-button');
    const render = () => {
      heading.textContent = slides[index].heading;
      text.textContent = slides[index].body;
      counter.textContent = `Lesson note ${index + 1} of ${slides.length}`;
      back.disabled = index === 0;
      next.disabled = index === slides.length - 1;
      if (index === slides.length - 1) {
        slidesDone = true;
        refresh();
      }
    };
    nav.append(back, next);
    panel.append(heading, text, counter, nav);
    render();
  }

  if ((meta.resources || []).length) {
    panel.append(el('h3', '', 'Materials'));
    meta.resources.forEach((resource) => {
      const link = el('a', 'resource-link', `${resource.title} (${resource.type})`);
      link.href = resource.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      panel.append(link);
    });
  }

  finishRow.append(finish);
  panel.append(status, finishRow);
  refresh();

  function complete() {
    close();
    Economy.recordLesson(meta.id, { completed: true, completedAt: Date.now() });
    Economy.grantOnce(`lesson:${meta.id}`, { xp: Economy.scoring.xp.lesson, coins: Economy.scoring.coins.lesson }, 'Lesson');
    const pool = questionsForLesson(realmId, meta.check?.tag || 'lessonCheck');
    if (!pool.length) {
      if (onDone) onDone({ checked: false });
      return;
    }
    runActivity({
      title: 'Lesson Check',
      objective: meta.objective || 'Check what you learned in this lesson.',
      instructions: ['Answer each question about the lesson you just completed.', 'You may retry if you do not pass.'],
      questions: pickQuestions(pool, { mode: 'standard', count: 4 }),
      passPercent: meta.check?.passPercent ?? 60,
      onDone: (result) => {
        Economy.recordActivity(`realm${realmId}:lessonCheck`, result);
        Economy.rewardForPercent(`lessonCheck:realm${realmId}`, result.percent, 'lessonCheck', 'Lesson check');
        if (onDone) onDone({ checked: true, percent: result.percent });
      },
      onCancel: () => onDone && onDone({ checked: false })
    });
  }
}
