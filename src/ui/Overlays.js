import { el, button } from './dom.js';
import { trackModal } from './modalState.js';

function openPanel() {
  const root = el('div', 'overlay');
  const panel = el('div', 'overlay-panel');
  root.append(panel);
  document.body.append(root);
  const release = trackModal();
  const close = () => {
    root.remove();
    release();
  };
  return { panel, close };
}

export function showLesson({ title, videoUrl, slides, onDone }) {
  const { panel, close } = openPanel();
  const finish = () => {
    close();
    if (onDone) onDone();
  };
  panel.append(el('h2', '', "The Muse's Scroll"), el('p', 'overlay-sub', title));

  if (videoUrl) {
    const video = el('video');
    video.src = videoUrl;
    video.controls = true;
    video.playsInline = true;
    const status = el('p', 'overlay-note', 'Finish the lesson video to continue.');
    const next = button('Continue', finish, 'overlay-button overlay-primary');
    next.disabled = true;
    const unlock = () => {
      next.disabled = false;
      status.textContent = 'Lesson complete.';
    };
    video.addEventListener('ended', unlock);
    video.addEventListener('error', () => {
      unlock();
      status.textContent = 'The video could not be loaded. You may continue.';
    });
    panel.append(video, status, next);
    return;
  }

  let index = 0;
  const heading = el('h3');
  const body = el('p', 'overlay-body');
  const counter = el('p', 'overlay-note');
  const nav = el('div', 'overlay-nav');
  const back = button('Back', () => {
    index -= 1;
    render();
  }, 'overlay-button');
  const next = button('Next', () => {
    if (index === slides.length - 1) finish();
    else {
      index += 1;
      render();
    }
  }, 'overlay-button overlay-primary');
  const render = () => {
    const slide = slides[index];
    heading.textContent = slide.heading;
    body.textContent = slide.body;
    counter.textContent = `Slide ${index + 1} of ${slides.length}`;
    back.disabled = index === 0;
    next.textContent = index === slides.length - 1 ? 'Finish Lesson' : 'Next';
  };
  nav.append(back, next);
  panel.append(
    heading,
    body,
    counter,
    nav,
    el('p', 'overlay-note', 'Placeholder: this slide lesson stands in for the 2 to 3 minute video until a video link is added.')
  );
  render();
}

export function showReflection({ title, prompt, minWords, initial, cancelLabel, onSubmit }) {
  const { panel, close } = openPanel();
  const area = el('textarea', 'overlay-textarea');
  area.rows = 6;
  area.value = initial || '';
  area.placeholder = 'Write your reflection here...';
  const count = el('p', 'overlay-note');
  const nav = el('div', 'overlay-nav');
  const submit = button('Save Reflection', () => {
    const text = area.value.trim();
    close();
    onSubmit(text);
  }, 'overlay-button overlay-primary');
  const later = button(cancelLabel || 'Later', close, 'overlay-button');
  const update = () => {
    const words = area.value.trim().split(/\s+/).filter(Boolean).length;
    count.textContent = `${words} / ${minWords} words minimum`;
    submit.disabled = words < minWords;
  };
  area.addEventListener('input', update);
  nav.append(later, submit);
  panel.append(el('h2', '', title), el('p', 'overlay-body', prompt), area, count, nav);
  update();
  area.focus();
}
