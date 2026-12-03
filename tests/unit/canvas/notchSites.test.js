/**
 * Unit tests for app/utilities/notchSites.js
 *
 * Covers the pure `filterNotchSites` site rules (`.docs/5.1.0.md` 4.6):
 * http/https only, current-host drop, host dedupe (www stripped), blocked-host
 * drop and the 4-item cap.
 */

import { describe, it, expect } from 'vitest';
import { filterNotchSites } from '../../../app/utilities/notchSites';

const site = (url, title = url) => ({ url, title });

describe('filterNotchSites', () => {
  it('returns an empty list for empty input', () => {
    expect(filterNotchSites([])).toEqual([]);
  });

  it('returns an empty list for non-array input', () => {
    expect(filterNotchSites(null)).toEqual([]);
    expect(filterNotchSites(undefined)).toEqual([]);
    expect(filterNotchSites('nope')).toEqual([]);
  });

  it('adds a normalized host to each item', () => {
    const out = filterNotchSites([site('https://example.com/')]);
    expect(out).toEqual([{ url: 'https://example.com/', title: 'https://example.com/', host: 'example.com' }]);
  });

  it('keeps only http and https sites', () => {
    const out = filterNotchSites([
      site('https://keep.com'),
      site('http://also-keep.com'),
      site('ftp://drop.com'),
      site('chrome://drop-too'),
      site('javascript:alert(1)'),
    ]);
    expect(out.map((s) => s.host)).toEqual(['keep.com', 'also-keep.com']);
  });

  it('drops the current tab host', () => {
    const out = filterNotchSites(
      [site('https://current.example/path'), site('https://other.example')],
      { currentHost: 'https://current.example/page' },
    );
    expect(out.map((s) => s.host)).toEqual(['other.example']);
  });

  it('accepts a bare host as the current host', () => {
    const out = filterNotchSites(
      [site('https://current.example'), site('https://other.example')],
      { currentHost: 'current.example' },
    );
    expect(out.map((s) => s.host)).toEqual(['other.example']);
  });

  it('dedupes by host after stripping www', () => {
    const out = filterNotchSites([
      site('https://www.example.com'),
      site('https://example.com/other'),
      site('https://next.com'),
    ]);
    expect(out.map((s) => s.host)).toEqual(['example.com', 'next.com']);
  });

  it('drops hosts present in the blocked set', () => {
    const out = filterNotchSites(
      [site('https://youtube.com'), site('https://docs.example.com')],
      { blockedHosts: new Set(['youtube.com']) },
    );
    expect(out.map((s) => s.host)).toEqual(['docs.example.com']);
  });

  it('caps the result at 4 sites', () => {
    const out = filterNotchSites([
      site('https://one.com'),
      site('https://two.com'),
      site('https://three.com'),
      site('https://four.com'),
      site('https://five.com'),
    ]);
    expect(out.map((s) => s.host)).toEqual(['one.com', 'two.com', 'three.com', 'four.com']);
  });

  it('applies blocking before the cap so no blocked site leaks in', () => {
    const out = filterNotchSites(
      [
        site('https://blocked.com'),
        site('https://one.com'),
        site('https://two.com'),
        site('https://three.com'),
        site('https://four.com'),
      ],
      { blockedHosts: new Set(['blocked.com']) },
    );
    expect(out.map((s) => s.host)).toEqual(['one.com', 'two.com', 'three.com', 'four.com']);
  });

  it('tolerates a missing blocked set and missing current host', () => {
    const out = filterNotchSites([site('https://example.com')]);
    expect(out).toHaveLength(1);
    expect(out[0].host).toBe('example.com');
  });
});
