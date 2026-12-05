import { Economy } from '../core/Economy.js';
import { audio } from '../audio/AudioEngine.js';
import { showToast } from './Toast.js';

export function installRewardFeedback() {
  return Economy.on((event) => {
    if (event.type === 'reward') {
      const parts = [];
      if (event.xp) parts.push(`+${event.xp} XP`);
      if (event.coins) parts.push(`+${event.coins} coins`);
      showToast(`${parts.join('  ')}${event.label ? ` (${event.label})` : ''}`, 2600, 'toast-reward');
      audio.sfx('reward');
    } else if (event.type === 'levelup') {
      showToast(`Level up! You reached level ${event.level}.`, 3600, 'toast-reward');
      audio.sfx('levelup');
    } else if (event.type === 'achievement') {
      showToast(`Achievement unlocked: ${event.achievement.name}. ${event.achievement.description}`, 4200, 'toast-achievement');
      audio.sfx('achievement');
    }
  });
}
