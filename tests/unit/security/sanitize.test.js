/**
 * Unit tests for the pure URL sanitizer (`app/utilities/sanitize.js`) used to
 * harden the Routines `embedUrl` / `fetchJson` / `openTab` / `openTabGroup`
 * actions against untrusted, sync-sourced URLs.
 *
 * The sanitizer is dependency-free (no DOM, no storage), so it runs in plain
 * node/jsdom with no mocks beyond the global `URL`.
 */
import { describe, it, expect } from 'vitest';
import { sanitizeUrl, sanitizeUrlList } from '../../../app/utilities/sanitize.js';

describe('sanitizeUrl: accepted protocols', () => {
  it('accepts https and normalizes the trailing slash', () => {
    expect(sanitizeUrl('https://example.com')).toBe('https://example.com/');
  });

  it('accepts http and preserves path/query/fragment', () => {
    expect(sanitizeUrl('http://example.com')).toBe('http://example.com/');
    expect(sanitizeUrl('https://example.com/path?q=1#frag')).toBe(
      'https://example.com/path?q=1#frag',
    );
  });

  it('normalizes scheme and host case', () => {
    expect(sanitizeUrl('HTTPS://EXAMPLE.COM')).toBe('https://example.com/');
  });

  it('trims surrounding whitespace', () => {
    expect(sanitizeUrl('  https://example.com  ')).toBe('https://example.com/');
  });
});

describe('sanitizeUrl: https fallback for protocol-less input', () => {
  it('normalizes a bare host via the https fallback', () => {
    expect(sanitizeUrl('example.com')).toBe('https://example.com/');
  });

  it('normalizes a www-prefixed bare host', () => {
    expect(sanitizeUrl('www.example.com')).toBe('https://www.example.com/');
  });

  it('normalizes a bare host with a path', () => {
    expect(sanitizeUrl('example.com/path')).toBe('https://example.com/path');
  });
});

describe('sanitizeUrl: rejected schemes', () => {
  const rejected = [
    'javascript:alert(1)',
    'javascript:void(0)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'chrome://settings',
    'chrome-extension://abcdefghijklmnop/index.html',
    'about:blank',
    'blob:https://example.com/uuid',
    'ftp://example.com/file',
    'ftps://example.com/file',
    'ws://example.com',
    'wss://example.com',
    'edge://settings',
    'moz-extension://abcdef/index.html',
  ];

  for (const url of rejected) {
    it(`rejects ${JSON.stringify(url)}`, () => {
      expect(sanitizeUrl(url)).toBeNull();
    });
  }
});

describe('sanitizeUrl: malformed and non-string input', () => {
  it('rejects empty and whitespace-only strings', () => {
    expect(sanitizeUrl('')).toBeNull();
    expect(sanitizeUrl('   ')).toBeNull();
  });

  it('rejects null, undefined and non-string values', () => {
    expect(sanitizeUrl(null)).toBeNull();
    expect(sanitizeUrl(undefined)).toBeNull();
    expect(sanitizeUrl(42)).toBeNull();
    expect(sanitizeUrl({})).toBeNull();
    expect(sanitizeUrl(['https://example.com'])).toBeNull();
  });

  it('rejects strings that cannot be parsed even with a protocol prefix', () => {
    expect(sanitizeUrl('https://')).toBeNull();
    expect(sanitizeUrl('not a url with spaces')).toBeNull();
    expect(sanitizeUrl('::')).toBeNull();
  });
});

describe('sanitizeUrl: uppercase schemes', () => {
  it('rejects uppercase blocked schemes', () => {
    expect(sanitizeUrl('JAVASCRIPT:alert(1)')).toBeNull();
    expect(sanitizeUrl('DATA:TEXT/HTML,X')).toBeNull();
    expect(sanitizeUrl('FTP://EXAMPLE.COM')).toBeNull();
    expect(sanitizeUrl('CHROME://SETTINGS')).toBeNull();
  });

  it('accepts and normalizes uppercase http(s) schemes', () => {
    expect(sanitizeUrl('HTTP://EXAMPLE.COM')).toBe('http://example.com/');
    expect(sanitizeUrl('HTTPS://EXAMPLE.COM/PATH')).toBe('https://example.com/PATH');
  });
});

describe('sanitizeUrl: credentials and userinfo', () => {
  it('preserves userinfo in a normalized http(s) URL', () => {
    expect(sanitizeUrl('https://user:pass@example.com')).toBe('https://user:pass@example.com/');
    expect(sanitizeUrl('https://user@example.com')).toBe('https://user@example.com/');
  });
});

describe('sanitizeUrl: IP hosts', () => {
  it('accepts IPv4 hosts, with port and path preserved', () => {
    expect(sanitizeUrl('http://192.168.1.1')).toBe('http://192.168.1.1/');
    expect(sanitizeUrl('http://192.168.1.1:8080/path')).toBe('http://192.168.1.1:8080/path');
  });

  it('accepts an IPv6 host', () => {
    expect(sanitizeUrl('https://[::1]')).toBe('https://[::1]/');
  });
});

describe('sanitizeUrl: trailing slash normalization', () => {
  it('adds a trailing slash to a bare origin', () => {
    expect(sanitizeUrl('https://example.com')).toBe('https://example.com/');
    expect(sanitizeUrl('example.com')).toBe('https://example.com/');
  });

  it('keeps an existing trailing slash and non-root paths as-is', () => {
    expect(sanitizeUrl('https://example.com/')).toBe('https://example.com/');
    expect(sanitizeUrl('example.com/')).toBe('https://example.com/');
    expect(sanitizeUrl('https://example.com/path/')).toBe('https://example.com/path/');
  });
});

describe('sanitizeUrlList', () => {
  it('keeps safe entries and drops unsafe ones, in order', () => {
    expect(
      sanitizeUrlList([
        'https://a.com',
        'javascript:alert(1)',
        'file:///etc/passwd',
        'example.com',
        'chrome://settings',
      ]),
    ).toEqual(['https://a.com/', 'https://example.com/']);
  });

  it('drops non-string entries', () => {
    expect(sanitizeUrlList(['https://a.com', 42, null, 'ftp://x', 'b.com'])).toEqual([
      'https://a.com/',
      'https://b.com/',
    ]);
  });

  it('returns an empty array for non-array input', () => {
    expect(sanitizeUrlList(null)).toEqual([]);
    expect(sanitizeUrlList(undefined)).toEqual([]);
    expect(sanitizeUrlList('https://a.com')).toEqual([]);
    expect(sanitizeUrlList({})).toEqual([]);
  });

  it('returns an empty array when nothing survives', () => {
    expect(sanitizeUrlList(['javascript:alert(1)', 'data:text/html,x'])).toEqual([]);
  });

  it('returns an empty array for an empty list', () => {
    expect(sanitizeUrlList([])).toEqual([]);
  });
});
