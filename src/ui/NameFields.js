import { el } from './dom.js';
import { validateFullName } from '../core/Profile.js';

/** First, middle and last name inputs with a "no middle name" tick. Returns the nodes and a validator. */
export function createNameFields(initial = {}) {
  const wrap = el('div', 'name-fields');
  const make = (id, label, autocomplete, value) => {
    const lab = el('label', 'field-label', label);
    lab.setAttribute('for', id);
    const input = el('input', 'overlay-input');
    input.id = id;
    input.type = 'text';
    input.maxLength = 40;
    input.autocomplete = autocomplete;
    input.value = value || '';
    const err = el('p', 'field-error');
    err.setAttribute('role', 'alert');
    input.addEventListener('input', () => (err.textContent = ''));
    wrap.append(lab, input, err);
    return { input, err };
  };
  const first = make('name-first', 'First name', 'given-name', initial.firstName);
  const middle = make('name-middle', 'Middle name', 'additional-name', initial.middleName);
  const last = make('name-last', 'Last name', 'family-name', initial.lastName);

  const tickRow = el('label', 'check-row');
  const tick = el('input');
  tick.type = 'checkbox';
  tick.id = 'name-none';
  tick.checked = initial.noMiddleName === true;
  tickRow.append(tick, el('span', '', ' I have no middle name'));
  wrap.append(tickRow);
  const sync = () => {
    middle.input.disabled = tick.checked;
    if (tick.checked) {
      middle.input.value = '';
      middle.err.textContent = '';
    }
  };
  tick.addEventListener('change', sync);
  sync();
  wrap.append(el('p', 'overlay-note', 'Your teacher sees your full name. In the game, other players only see your first name.'));

  return {
    node: wrap,
    /** Returns { ok, parts }; shows field errors when invalid. */
    validate() {
      const check = validateFullName({ firstName: first.input.value, middleName: middle.input.value, lastName: last.input.value, noMiddleName: tick.checked });
      first.err.textContent = check.errors.firstName || '';
      middle.err.textContent = check.errors.middleName || '';
      last.err.textContent = check.errors.lastName || '';
      if (!check.ok) (check.errors.firstName ? first : check.errors.middleName ? middle : last).input.focus();
      return check;
    }
  };
}
