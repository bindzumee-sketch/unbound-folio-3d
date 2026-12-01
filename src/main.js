import './styles/main.css';
import { App } from './app/App.js';
import { voice } from './audio/Voice.js';

const hint = document.getElementById('rotate-hint');
document.getElementById('rotate-dismiss').addEventListener('click', () => hint.classList.add('dismissed'));

const unlock = () => {
  voice.unlock();
  window.removeEventListener('pointerdown', unlock);
  window.removeEventListener('keydown', unlock);
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('dblclick', (event) => event.preventDefault());

new App(document.getElementById('app')).show('menu');
