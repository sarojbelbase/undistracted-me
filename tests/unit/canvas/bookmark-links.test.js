import { describe, it, expect } from 'vitest';
import {
  getLinks,
  addLink,
  removeLink,
  updateFirstLink,
  legacyFields,
  MAX_LINKS,
} from '../../../app/widgets/bookmark/links.js';

const a = { url: 'https://a.com', name: 'A', iconMode: 'favicon' };
const b = { url: 'https://b.com', name: 'B', iconMode: 'letter' };

describe('getLinks', () => {
  it('reads the legacy single url/name as the first link', () => {
    expect(getLinks({ url: 'https://a.com', name: 'A', iconMode: 'letter' })).toEqual([
      { url: 'https://a.com', name: 'A', iconMode: 'letter' },
    ]);
  });
  it('is empty for an unset bookmark', () => {
    expect(getLinks({ url: '', name: '' })).toEqual([]);
    expect(getLinks({ url: 'https://', name: '' })).toEqual([]);
    expect(getLinks({})).toEqual([]);
  });
  it('prefers the links array when present', () => {
    expect(getLinks({ url: 'https://old.com', links: [a, b] })).toEqual([a, b]);
  });
});

describe('addLink', () => {
  it('appends a link and ignores duplicate urls', () => {
    expect(addLink([a], b)).toEqual([a, b]);
    expect(addLink([a], a)).toEqual([a]);
  });
  it('stops at the maximum', () => {
    const many = Array.from({ length: MAX_LINKS }, (_, i) => ({ url: `https://${i}.com`, name: `${i}` }));
    expect(addLink(many, b)).toHaveLength(MAX_LINKS);
  });
});

describe('removeLink', () => {
  it('removes by url', () => {
    expect(removeLink([a, b], 'https://a.com')).toEqual([b]);
  });
});

describe('updateFirstLink', () => {
  it('replaces the first link and keeps the rest', () => {
    const next = { url: 'https://c.com', name: 'C', iconMode: 'favicon' };
    expect(updateFirstLink([a, b], next)).toEqual([next, b]);
    expect(updateFirstLink([], next)).toEqual([next]);
  });
});

describe('legacyFields', () => {
  it('mirrors the first link into url/name/iconMode so older readers keep working', () => {
    expect(legacyFields([a, b])).toEqual({ url: 'https://a.com', name: 'A', iconMode: 'favicon' });
    expect(legacyFields([])).toEqual({ url: '', name: '', iconMode: 'favicon' });
  });
});
