import { api, credentials, ApiError } from './Api.js';
import { getServerUrl } from './config.js';

export class DuelClient {
  constructor() {
    this.source = null;
    this.code = null;
    this.state = null;
    this.skew = 0;
    this.listeners = new Set();
    this.poll = null;
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event) {
    this.listeners.forEach((listener) => listener(event, this.state));
  }

  async createRoom(name) {
    const result = await api('/api/duels', { method: 'POST', body: { name } });
    this.connect(result.code);
    return result.code;
  }

  async join(code, name) {
    const clean = String(code).trim().toUpperCase();
    await api(`/api/duels/${clean}/join`, { method: 'POST', body: { name } });
    this.connect(clean);
    return clean;
  }

  async quickMatch(name, onWaiting) {
    const first = await api('/api/matchmaking', { method: 'POST', body: { name } });
    if (first.status === 'matched') {
      this.connect(first.code);
      return first.code;
    }
    return new Promise((resolve, reject) => {
      this.poll = setInterval(async () => {
        try {
          const result = await api('/api/matchmaking');
          if (onWaiting) onWaiting(result.status);
          if (result.status === 'matched') {
            this.cancelQuickMatch(false);
            this.connect(result.code);
            resolve(result.code);
          } else if (result.status === 'idle') {
            this.cancelQuickMatch(false);
            reject(new ApiError('match-expired'));
          }
        } catch (error) {
          this.cancelQuickMatch(false);
          reject(error);
        }
      }, 1500);
    });
  }

  async cancelQuickMatch(notify = true) {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
    if (notify) {
      try {
        await api('/api/matchmaking', { method: 'DELETE' });
      } catch {
        return;
      }
    }
  }

  connect(code) {
    this.close();
    this.code = code;
    const who = credentials();
    const url = `${getServerUrl()}/api/duels/${code}/events?playerId=${encodeURIComponent(who.id)}&token=${encodeURIComponent(who.token)}`;
    this.source = new EventSource(url);
    this.source.addEventListener('state', (event) => {
      this.state = JSON.parse(event.data);
      this.skew = this.state.serverNow - Date.now();
      this.emit('state');
    });
    this.source.onerror = () => this.emit('connection');
  }

  secondsLeft() {
    if (!this.state) return 0;
    return Math.max(0, (this.state.deadline - (Date.now() + this.skew)) / 1000);
  }

  answer(choice) {
    return api(`/api/duels/${this.code}/answer`, { method: 'POST', body: { qIndex: this.state.index, choice } });
  }

  rematch() {
    return api(`/api/duels/${this.code}/rematch`, { method: 'POST' });
  }

  async leave() {
    const code = this.code;
    this.close();
    if (code) {
      try {
        await api(`/api/duels/${code}/leave`, { method: 'POST' });
      } catch {
        return;
      }
    }
  }

  close() {
    if (this.source) this.source.close();
    this.source = null;
    this.state = null;
  }
}
