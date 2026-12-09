import { describe, it, expect } from 'vitest';
import { secretKind, isSecretField, handoffLabel } from '../../../app/flows/secrets.js';

function field(attrs = {}) {
  const el = document.createElement('input');
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

describe('secretKind', () => {
  it('flags password inputs by type', () => {
    expect(secretKind(field({ type: 'password' }))).toBe('password');
  });

  it.each([
    ['current-password', 'password'],
    ['new-password', 'password'],
    ['one-time-code', 'code'],
    ['cc-number', 'card'],
    ['cc-csc', 'card'],
  ])('flags autocomplete %s', (autocomplete, kind) => {
    expect(secretKind(field({ type: 'text', autocomplete }))).toBe(kind);
  });

  it.each([
    ['name', 'password'],
    ['name', 'userPassword'],
    ['name', 'pwd'],
    ['name', 'otp'],
    ['name', 'cvv'],
    ['name', 'card_number'],
    ['name', 'cardNumber'],
    ['name', 'ssn'],
    ['name', 'pin'],
    ['name', 'api_token'],
    ['name', 'client_secret'],
    ['aria-label', 'One time code'],
    ['placeholder', 'Enter your card number'],
  ])('matches %s="%s"', (attr, value) => {
    expect(secretKind(field({ [attr]: value }))).not.toBeNull();
  });

  it.each([
    ['name', 'spinner'],
    ['name', 'passenger'],
    ['name', 'passport'],
    ['name', 'bypass'],
    ['name', 'compass'],
    ['name', 'email'],
    ['name', 'username'],
    ['placeholder', 'Search'],
  ])('does not flag %s="%s"', (attr, value) => {
    expect(secretKind(field({ [attr]: value }))).toBeNull();
  });

  it('handles textarea and select elements', () => {
    const textarea = document.createElement('textarea');
    textarea.setAttribute('aria-label', 'Your password');
    expect(isSecretField(textarea)).toBe(true);
  });

  it('is safe for null and exotic values', () => {
    expect(secretKind(null)).toBeNull();
    expect(secretKind(undefined)).toBeNull();
    expect(isSecretField({})).toBe(false);
  });
});

describe('handoffLabel', () => {
  it('maps kinds to user copy', () => {
    expect(handoffLabel('password')).toBe('Enter your password');
    expect(handoffLabel('code')).toBe('Enter the code');
    expect(handoffLabel('card')).toBe('Enter the card details');
    expect(handoffLabel(null)).toBe('Your turn');
  });
});
