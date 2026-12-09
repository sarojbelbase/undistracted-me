/**
 * Secret-field detection for the flow recorder.
 *
 * The recorder must never read a password, card number or one-time code. A
 * matching field becomes a `handoff` step: the run pauses, the user types the
 * value themselves and taps Continue. Detection is conservative: a false
 * positive only costs a handoff, a false negative leaks a secret.
 *
 * Pure except for reading DOM attributes off the element it is given.
 *
 * @since 5.4.0
 */

/** Autocomplete tokens that always mark a secret field. */
const SECRET_AUTOCOMPLETE = [
  'current-password',
  'new-password',
  'one-time-code',
  'cc-number',
  'cc-csc',
  'cc-exp',
  'cc-name',
];

/**
 * Name/id/label/placeholder matches. `pin\b` avoids "spinner"; the negative
 * guard list avoids "passenger", "passport", "bypass" and "compass".
 */
const SECRET_TEXT_RE = /pass(word)?|pwd|otp|one[-\s]?time[-\s]?code|cvv|cvc|card.?num|ssn|pin\b|token|secret/i;
const NOT_SECRET_RE = /passenger|passport|bypass|compass/i;

/** Read an attribute case-insensitively without throwing on exotic elements. */
function attr(el, name) {
  try {
    return el?.getAttribute?.(name) ?? '';
  } catch {
    return '';
  }
}

function textFields(el) {
  return [
    el?.getAttribute?.('name'),
    el?.id,
    attr(el, 'aria-label'),
    attr(el, 'placeholder'),
    attr(el, 'autocomplete'),
  ]
    .filter((v) => typeof v === 'string' && v)
    .join(' ');
}

/**
 * Classify a field as secret.
 *
 * @param {Element|null|undefined} el Candidate form control.
 * @returns {'password'|'card'|'code'|'secret'|null}
 */
export function secretKind(el) {
  if (!el || typeof el !== 'object') return null;

  const type = (attr(el, 'type') || el.type || '').toLowerCase();
  if (type === 'password') return 'password';

  const autocomplete = attr(el, 'autocomplete').toLowerCase();
  if (autocomplete) {
    const tokens = autocomplete.split(/\s+/);
    if (tokens.some((t) => SECRET_AUTOCOMPLETE.includes(t))) {
      if (tokens.some((t) => t.startsWith('cc-'))) return 'card';
      if (tokens.includes('one-time-code')) return 'code';
      return 'password';
    }
  }

  const haystack = textFields(el);
  if (!haystack) return null;
  if (NOT_SECRET_RE.test(haystack)) return null;

  const match = SECRET_TEXT_RE.exec(haystack);
  if (!match) return null;
  const token = match[0].toLowerCase();
  if (token.startsWith('cc') || token.includes('card')) return 'card';
  if (token === 'otp' || token === 'cvv' || token === 'cvc' || token.startsWith('one') || token.startsWith('one-time')) return 'code';
  if (token.startsWith('pass') || token === 'pwd') return 'password';
  return 'secret';
}

/** True when the field must never be read. */
export function isSecretField(el) {
  return secretKind(el) !== null;
}

/**
 * Human handoff label for a secret kind. Copy matches DESIGN.md.
 *
 * @param {ReturnType<typeof secretKind>} kind
 * @returns {string}
 */
export function handoffLabel(kind) {
  switch (kind) {
    case 'password':
      return 'Enter your password';
    case 'code':
      return 'Enter the code';
    case 'card':
      return 'Enter the card details';
    default:
      return 'Your turn';
  }
}
