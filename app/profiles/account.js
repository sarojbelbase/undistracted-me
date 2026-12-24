/** The account side of a profile: whose it is, and what it is called. */
import { join } from '../sync/merge';
import { createDrive } from '../sync/drive';
import { PROFILE_COLORS, PROFILE_ICONS, MAX_NAME } from './registry';

/**
 * A stable id for a Google account that does not give the address away. The same
 * account gets the same id on every device, so a routine that switches to
 * "Work" finds it everywhere.
 */
export async function accountId(email) {
  const bytes = new TextEncoder().encode(`undistracted-me:${email.trim().toLowerCase()}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return `g${Array.from(hash.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

const PERSONAL_HOSTS = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com']);

/** A first guess at name, colour and icon: the user changes it or presses on. */
export function suggestLook(account, profiles) {
  const personal = PERSONAL_HOSTS.has(account.email.split('@')[1]?.toLowerCase());
  const taken = new Set(profiles.map((p) => p.name.toLowerCase()));
  const first = account.name?.split(' ')[0];
  const names = [personal ? 'Personal' : 'Work', first, account.email.split('@')[0]];
  const name = names.find((n) => n && !taken.has(n.toLowerCase())) ?? '';
  const used = new Set(profiles.map((p) => p.color));
  return {
    name: name.slice(0, MAX_NAME),
    color: PROFILE_COLORS.find((color) => !used.has(color)) ?? PROFILE_COLORS[0],
    icon: personal ? 'person' : 'briefcase',
  };
}

const LOOK_WAIT_MS = 5_000;

/**
 * The name, colour and icon this account already has on another device.
 * An empty object when it has none or Drive does not answer in time.
 */
export async function lookFromDrive(tokens) {
  const read = async () => {
    const drive = createDrive(async () => ({ token: tokens.access_token }));
    const files = (await drive.list()).filter((f) => /^um5\.[a-z0-9]+\.setup\.json$/.test(f.name));
    const texts = await Promise.all(files.map((file) => drive.read(file.id)));
    const regs = texts.reduce((all, text) => {
      const own = Object.entries(JSON.parse(text ?? '{}').regs ?? {}).filter(([path]) => path.startsWith('p/'));
      return join(all, Object.fromEntries(own));
    }, {});
    const look = {};
    if (typeof regs['p/name']?.[1] === 'string') look.name = regs['p/name'][1].slice(0, MAX_NAME);
    if (PROFILE_COLORS.includes(regs['p/color']?.[1])) look.color = regs['p/color'][1];
    if (PROFILE_ICONS.includes(regs['p/icon']?.[1])) look.icon = regs['p/icon'][1];
    return look;
  };
  const tooLong = new Promise((resolve) => setTimeout(() => resolve({}), LOOK_WAIT_MS));
  return Promise.race([read().catch(() => ({})), tooLong]);
}
