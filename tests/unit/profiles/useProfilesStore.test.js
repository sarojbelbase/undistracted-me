/** Adding, editing and removing profiles, and the sign-in of the one in use. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const google = vi.hoisted(() => ({
  signInToGoogle: vi.fn(), storeGoogleTokens: vi.fn(), getGoogleTokenState: vi.fn(), signOutGoogle: vi.fn(),
}));
const work = vi.hoisted(() => ({ switchWorkspace: vi.fn(), parkNew: vi.fn(), dropParked: vi.fn() }));
const engine = vi.hoisted(() => ({
  startSync: vi.fn(), stopSync: vi.fn(), edited: vi.fn(), hasUnsent: vi.fn(() => false), syncNow: vi.fn(),
}));

vi.mock('../../../app/utilities/googleAuth', async (original) => ({
  ...(await original()), ...google, isGoogleAuthAvailable: () => true, getGoogleUserProfile: vi.fn(),
}));
vi.mock('../../../app/profiles/workspace', async (original) => ({ ...(await original()), ...work }));
vi.mock('../../../app/sync/engine', () => engine);
vi.mock('../../../app/profiles/account', async (original) => ({ ...(await original()), lookFromDrive: vi.fn(async () => ({})) }));

import { accountId, lookFromDrive, suggestLook } from '../../../app/profiles/account';
import { MAX_PROFILES, homeProfile, readRegistry, readView, writeRegistry } from '../../../app/profiles/registry';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';

const profiles = () => useProfilesStore.getState();
const account = () => useGoogleAccountStore.getState();
const WORK = { email: 'sam@acme.test', name: 'Sam Rai' };
const HOME = { email: 'sam@gmail.com', name: 'Sam Rai' };
const signIn = (who) => ({ tokens: { access_token: 'a', refresh_token: 'r' }, account: who });

let disk;
beforeEach(async () => {
  vi.clearAllMocks();
  localStorage.clear();
  disk = {};
  globalThis.chrome = {
    identity: { launchWebAuthFlow: () => {} },
    storage: {
      local: {
        get: async (keys) => (keys == null ? { ...disk } : Object.fromEntries([keys].flat().filter((k) => k in disk).map((k) => [k, disk[k]]))),
        set: async (values) => { Object.assign(disk, structuredClone(values)); },
        remove: async (keys) => { [keys].flat().forEach((k) => delete disk[k]); },
      },
      onChanged: { addListener: () => {} },
    },
  };
  work.switchWorkspace.mockResolvedValue(true);
  await writeRegistry({ items: [homeProfile()], activeId: 'home' });
  await profiles().load();
  useProfilesStore.setState({ switchingTo: null, error: null });
  useGoogleAccountStore.setState({ connected: false, profile: null, other: null, error: null, expired: false, initialized: false });
});

/** Add an account the way the dialog does. */
async function add(who, look) {
  google.signInToGoogle.mockResolvedValueOnce(signIn(who));
  const { draft } = await profiles().signInToAdd();
  await profiles().add({ ...draft, ...look });
  useProfilesStore.setState({ switchingTo: null });
  return draft;
}

describe('adding', () => {
  it('parks the sign-in under an id that does not show the address, then switches', async () => {
    const draft = await add(WORK, { name: 'Acme' });
    const id = await accountId(WORK.email);
    expect(draft.name).toBe('Work');
    expect(id).toMatch(/^g[0-9a-f]{16}$/);
    expect(work.parkNew).toHaveBeenCalledWith(id, { cl: { google_tokens: signIn(WORK).tokens } });
    expect(work.switchWorkspace).toHaveBeenCalledWith(id, { forget: false });
    expect((await readRegistry()).items.map((p) => p.name)).toEqual(['Personal', 'Acme']);
  });

  it('never writes an address to localStorage', async () => {
    await add(WORK);
    expect(readView().items).toHaveLength(2);
    expect(JSON.stringify(readView())).not.toContain(WORK.email);
  });

  it('knows an account that is already here, whatever its case', async () => {
    await add(WORK);
    google.signInToGoogle.mockResolvedValueOnce(signIn({ ...WORK, email: 'SAM@Acme.test' }));
    expect((await profiles().signInToAdd()).existing.name).toBe('Work');
  });

  it('does not touch a profile that was given to another account', async () => {
    await add(WORK, { name: 'Office' });
    const id = await accountId(WORK.email);
    const registry = await readRegistry();
    await writeRegistry({ ...registry, items: registry.items.map((p) => (p.id === id ? { ...p, account: HOME } : p)) });
    await profiles().load();
    await add(WORK, { name: 'Again' });
    expect(work.parkNew).toHaveBeenLastCalledWith(`${id}-2`, expect.anything());
    expect((await readRegistry()).items.map((p) => [p.name, p.account?.email])).toEqual([
      ['Personal', undefined], ['Office', HOME.email], ['Again', WORK.email],
    ]);
  });

  it('remembers which name was only our guess', async () => {
    const last = async () => (await readRegistry()).items.at(-1);
    await add(WORK);
    expect((await last()).guessed).toBe(true);
    await profiles().edit((await last()).id, { name: 'Office' });
    expect((await last()).guessed).toBe(false);
    await add(HOME, { name: 'Mine' });
    expect((await last()).guessed).toBe(false);
  });

  it('keeps no address on the web page, which has only localStorage', async () => {
    delete globalThis.chrome;
    await profiles().setAccount(HOME);
    expect(profiles().profiles[0].account.email).toBe(HOME.email);
    expect(JSON.stringify({ ...localStorage })).not.toContain(HOME.email);
  });

  it('takes the look the account has on another device', async () => {
    lookFromDrive.mockResolvedValueOnce({ name: 'Day job', color: 'Mint' });
    expect(await add(WORK)).toMatchObject({ name: 'Day job', color: 'Mint', icon: 'briefcase' });
  });

  it('stops at the limit and passes on a cancelled sign-in', async () => {
    google.signInToGoogle.mockRejectedValueOnce(new Error('Sign-in cancelled'));
    expect(await profiles().signInToAdd()).toEqual({ error: expect.any(String) });
    useProfilesStore.setState({ profiles: Array.from({ length: MAX_PROFILES }, (_, i) => ({ id: `p${i}`, name: `${i}` })) });
    expect(await profiles().signInToAdd()).toEqual({ error: 'limit' });
  });

  it('suggests a name and a colour that are not taken', () => {
    const taken = [{ name: 'personal', color: suggestLook(HOME, []).color }];
    const look = suggestLook(HOME, taken);
    expect(look.name).toBe('Sam');
    expect(look.color).not.toBe(taken[0].color);
  });
});

describe('changing', () => {
  it('edits the look, and syncs it only for the profile in use', async () => {
    await add(WORK);
    await profiles().edit(await accountId(WORK.email), { name: 'Office' });
    expect(engine.edited).not.toHaveBeenCalled();
    await profiles().edit('home', { name: '  ' });
    expect(profiles().profiles.map((p) => p.name)).toEqual(['Personal', 'Office']);
    expect(engine.edited).toHaveBeenCalledTimes(1);
  });

  it('removes one that is not in use with its parked data, never the first', async () => {
    await add(WORK);
    const id = await accountId(WORK.email);
    expect(await profiles().remove('home')).toBe(false);
    expect(await profiles().remove(id)).toBe(true);
    expect(work.dropParked).toHaveBeenCalledWith(id);
    expect((await readRegistry()).items).toHaveLength(1);
  });

  it('goes home first to remove the one in use', async () => {
    await add(WORK);
    const id = await accountId(WORK.email);
    useProfilesStore.setState({ activeId: id });
    await profiles().remove(id);
    expect(work.switchWorkspace).toHaveBeenLastCalledWith('home', { forget: true });
  });

  it('says so when a switch fails, and can try again', async () => {
    await add(WORK);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    work.switchWorkspace.mockRejectedValueOnce(new Error('not_parked'));
    expect(await profiles().switchTo(await accountId(WORK.email))).toBe(false);
    expect(profiles()).toMatchObject({ switchingTo: null, error: 'switch' });
  });

  it('sends unsent edits first, but does not wait for ever', async () => {
    await add(WORK);
    engine.hasUnsent.mockReturnValueOnce(true);
    engine.syncNow.mockReturnValueOnce(new Promise(() => {}));
    vi.useFakeTimers();
    const done = profiles().switchTo(await accountId(WORK.email).catch(() => {}));
    await vi.advanceTimersByTimeAsync(3_000);
    vi.useRealTimers();
    expect(await done).toBe(true);
  });
});

describe('the sign-in of the profile in use', () => {
  it('belongs to it from then on, and sync starts', async () => {
    google.signInToGoogle.mockResolvedValueOnce(signIn(HOME));
    await account().connect();
    expect(account()).toMatchObject({ connected: true, other: null });
    expect(profiles().profiles[0].account.email).toBe(HOME.email);
    expect(engine.startSync).toHaveBeenCalledWith(await accountId(HOME.email));
  });

  it('stores nothing for another account until the user decides', async () => {
    await profiles().setAccount(HOME);
    google.signInToGoogle.mockResolvedValueOnce(signIn(WORK));
    await account().connect();
    expect(google.signInToGoogle).toHaveBeenCalledWith({ email: HOME.email });
    expect(account().other).toMatchObject({ account: WORK, existing: null });
    expect(google.storeGoogleTokens).not.toHaveBeenCalled();
    expect(engine.startSync).not.toHaveBeenCalled();

    await account().useOther();
    expect(profiles().profiles[0].account.email).toBe(WORK.email);
  });

  it('can not take an account that has its own profile', async () => {
    await add(WORK);
    google.signInToGoogle.mockResolvedValueOnce(signIn(WORK));
    await account().connect();
    expect(account().other.existing.name).toBe('Work');
    await account().useOther();
    expect(google.storeGoogleTokens).not.toHaveBeenCalled();
  });

  it('tells a sign-in that ended from being offline', async () => {
    await profiles().setAccount(HOME);
    google.getGoogleTokenState.mockResolvedValueOnce({ token: null, reason: 'signed_out' });
    await account().init();
    expect(account()).toMatchObject({ connected: false, expired: true });
    expect(engine.stopSync).toHaveBeenCalledWith('signed_out');

    useGoogleAccountStore.setState({ initialized: false, expired: false });
    google.getGoogleTokenState.mockResolvedValueOnce({ token: null, reason: 'offline' });
    await account().init();
    expect(account()).toMatchObject({ connected: true, expired: false });
  });

  it('stays signed out after signing out by hand', async () => {
    await profiles().setAccount(HOME);
    await account().disconnect();
    await account().init();
    expect(google.getGoogleTokenState).not.toHaveBeenCalled();
    expect(engine.startSync).not.toHaveBeenCalled();
    expect(profiles().profiles[0].account.email).toBe(HOME.email); // asked for again next time
  });
});
