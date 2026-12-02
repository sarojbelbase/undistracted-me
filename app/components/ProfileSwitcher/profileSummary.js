/**
 * Pure helpers that turn a ProfileDef into one human line.
 *
 * The switcher used to list profiles by name only, so "Work" and "Study" looked
 * identical until you switched and found out (recognition over recall). These
 * read the real profile data, so the copy can never drift from what the profile
 * actually does. No React, no DOM, no storage: unit-test them directly.
 *
 * Voice: sentence case, plain words, commas rather than middle dots.
 */

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

/**
 * One line of what a profile does, at most two facts so it fits a switcher row.
 * @param {object} profile  a normalised ProfileDef
 * @returns {string}
 */
export function summarizeProfile(profile) {
  if (profile?.isDefault) return 'Your usual setup';

  const bits = [];
  const sites = profile?.blocking?.sites?.length ?? 0;
  if (sites > 0) bits.push(`${plural(sites, 'site', 'sites')} blocked`);
  if (profile?.focus?.panels?.pomodoro) bits.push('pomodoro on');
  if (profile?.lookAway?.mode === 'on') bits.push('look away on');
  if (profile?.quiet) bits.push('quiet');

  if (bits.length === 0) {
    const hidden = Object.values(profile?.focus?.panels ?? {}).filter((v) => v === false).length;
    if (hidden > 0) return `Hides ${plural(hidden, 'panel', 'panels')}`;
    return 'Nothing blocked';
  }
  return capitalise(bits.slice(0, 2).join(', '));
}

/**
 * The status line for the switcher header: strict and scheduled states win over
 * the summary because they change what the person can do right now.
 * @param {object} profile
 * @returns {string}
 */
export function describeStatus(profile) {
  if (profile?.strict?.enabled) return 'Strict mode is on. Switching is locked.';
  const schedule = profile?.schedule;
  if (schedule?.enabled && schedule.start && schedule.end) {
    return `Scheduled ${schedule.start} to ${schedule.end}`;
  }
  return summarizeProfile(profile);
}
