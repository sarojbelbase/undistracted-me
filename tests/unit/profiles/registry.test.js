/** How a stored list of profiles is read. */
import { describe, expect, it } from 'vitest';
import { suggestLook } from '../../../app/profiles/account';
import { HOME_NAME, cleanRegistry, homeProfile } from '../../../app/profiles/registry';

const read = (...items) => cleanRegistry({ items }).items;
const home = (name) => ({ id: 'home', name, icon: 'lotus' });

describe('the first profile', () => {
  it('is called Personal', () => {
    expect(HOME_NAME).toBe('Personal');
    expect(homeProfile()).toMatchObject({ name: 'Personal', icon: 'lotus' });
  });

  it('follows when it was still called Lotus', () => {
    expect(read(home('Lotus'))[0].name).toBe('Personal');
  });

  it('is called Home when another one is Personal already', () => {
    for (const taken of ['Personal', 'PERSONAL']) {
      const [first, second] = read(home('Lotus'), { id: 'g1', name: taken });
      expect([first.name, second.name]).toEqual(['Home', taken]);
    }
  });

  it('keeps any other name', () => {
    expect(read(home('Ghar'))[0].name).toBe('Ghar');
    expect(read(home('Lotus'), { id: 'g1', name: 'Lotus' })[1].name).toBe('Lotus');
  });

  it('leaves the first name for a second gmail account', () => {
    const look = suggestLook({ email: 'asha@gmail.com', name: 'Asha Rai' }, [homeProfile()]);
    expect(look.name).toBe('Asha');
  });
});

describe('the Google picture as an icon', () => {
  it('is kept before the account is known', () => {
    expect(read(home('Personal'), { id: 'g1', icon: 'picture' })[1]).toMatchObject({ icon: 'picture', account: null });
  });
});
