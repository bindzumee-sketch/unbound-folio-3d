export const MAX_NAME_LENGTH = 24;

export function cleanName(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH);
}

export function validateName(value) {
  const name = cleanName(value);
  if (name.length < 2) return { ok: false, name, error: 'Please enter at least 2 characters.' };
  return { ok: true, name, error: '' };
}

export const PRONOUN_CHOICES = ['', 'she/her', 'he/him', 'they/them', 'she/they', 'he/they', 'any pronouns'];

export function cleanPronouns(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, 24);
}

// ---- Student registration (first, middle, last name) ----
export const MAX_PART_LENGTH = 40;

export function cleanPart(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PART_LENGTH);
}

const NAME_PATTERN = /^[\p{L}][\p{L}\p{M}'\u2019. -]*$/u;

/**
 * Validates the three name fields. First and last name are required.
 * Middle name is required unless the student confirms they have none.
 */
export function validateFullName({ firstName, middleName, lastName, noMiddleName = false }) {
  const first = cleanPart(firstName);
  const middle = noMiddleName ? '' : cleanPart(middleName);
  const last = cleanPart(lastName);
  const errors = {};
  if (first.length < 2) errors.firstName = 'Please enter your first name.';
  else if (!NAME_PATTERN.test(first)) errors.firstName = 'Use letters only in your first name.';
  if (!noMiddleName) {
    if (middle.length < 1) errors.middleName = 'Please enter your middle name, or tick "I have no middle name".';
    else if (!NAME_PATTERN.test(middle)) errors.middleName = 'Use letters only in your middle name.';
  }
  if (last.length < 2) errors.lastName = 'Please enter your last name.';
  else if (!NAME_PATTERN.test(last)) errors.lastName = 'Use letters only in your last name.';
  return { ok: Object.keys(errors).length === 0, errors, parts: { firstName: first, middleName: middle, lastName: last, noMiddleName: Boolean(noMiddleName) } };
}

export const fullNameOf = ({ firstName = '', middleName = '', lastName = '' }) => [firstName, middleName, lastName].filter(Boolean).join(' ');

/** In-game name: first name only, so nobody's full name appears on screen or in public lists. */
export const displayNameOf = ({ firstName = '' }) => cleanName(firstName) || 'Kit Arden';

export const normalizeFullName = (parts) =>
  fullNameOf(parts)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
