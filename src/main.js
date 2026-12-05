import './styles/main.css';
import { App } from './app/App.js';
import { voice } from './audio/Voice.js';
import { audio } from './audio/AudioEngine.js';

const hint = document.getElementById('rotate-hint');
document.getElementById('rotate-dismiss').addEventListener('click', () => hint.classList.add('dismissed'));

const unlockVoice = () => {
  voice.unlock();
  window.removeEventListener('pointerdown', unlockVoice);
  window.removeEventListener('keydown', unlockVoice);
};
window.addEventListener('pointerdown', unlockVoice);
window.addEventListener('keydown', unlockVoice);

document.addEventListener(
  'click',
  (event) => {
    if (event.target.closest && event.target.closest('button, .touch-action, .touch-rotate')) audio.sfx('click');
  },
  true
);
document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('dblclick', (event) => event.preventDefault());

new App(document.getElementById('app')).start();
