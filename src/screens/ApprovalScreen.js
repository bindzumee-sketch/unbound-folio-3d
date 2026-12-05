import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { createNameFields } from '../ui/NameFields.js';
import { gateForSave } from '../online/Access.js';
import { displayNameOf } from '../core/Profile.js';

const COPY = {
  pending: ['Waiting for your teacher', 'Your request has been sent. You can start playing as soon as your teacher approves it. This page checks automatically.'],
  rejected: ['Request not approved', 'Your teacher did not approve this request. Check that your full name is spelled correctly and ask your teacher for help.'],
  revoked: ['Access paused', 'Your teacher has paused your access. Please talk to your teacher.'],
  'blocked-offline': ['Connect to continue', 'This game needs to confirm your teacher\'s approval the first time. Connect to the internet and press Check Again.'],
  'need-names': ['Tell us your name', 'Your teacher needs your full name to approve you.']
};

export function createApprovalScreen(app, params = {}) {
  const root = el('div', 'screen approval-screen scroll-screen');
  const card = el('div', 'ending-card');
  root.append(card);
  app.root.append(root);
  let timer = null;
  let gone = false;

  async function check() {
    const save = SaveSystem.load();
    if (!save) return app.show('menu');
    card.replaceChildren(el('h2', '', 'Checking...'));
    const decision = await gateForSave(save);
    if (gone) return undefined;
    if (decision === 'play') return app.routeSave(save, { skipGate: true });
    draw(decision, save);
    return undefined;
  }

  function draw(decision, save) {
    const [title, body] = COPY[decision] || COPY.pending;
    card.replaceChildren(el('h2', '', title), el('p', 'overlay-body', body));
    if (decision === 'need-names') {
      const fields = createNameFields(save.profile);
      const submit = button('Send Request', () => {
        const result = fields.validate();
        if (!result.ok) return;
        SaveSystem.update((data) => {
          Object.assign(data.profile, result.parts, { name: displayNameOf(result.parts) });
        });
        check();
      }, 'btn btn-small btn-primary');
      card.append(fields.node, submit);
    } else {
      if (decision === 'pending') card.append(el('p', 'overlay-sub', `Signed up as ${save.profile.firstName ? [save.profile.firstName, save.profile.middleName, save.profile.lastName].filter(Boolean).join(' ') : save.profile.name}`));
      const actions = el('div', 'option-actions');
      actions.append(button('Check Again', check, 'btn btn-small btn-primary'), button('Main Menu', () => app.show('menu'), 'btn btn-small'));
      card.append(actions);
      if (decision === 'pending') timer = setTimeout(check, 15000);
    }
  }

  check();
  return {
    destroy() {
      gone = true;
      clearTimeout(timer);
      root.remove();
    }
  };
}
