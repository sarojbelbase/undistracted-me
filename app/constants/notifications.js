/**
 * Notification type registry.
 *
 * Each entry describes a category of extension notification the user can
 * enable or disable independently. The `id` field is the key used in
 * `notificationTypes` in the settings store and in `chrome.storage.local`.
 *
 * bg.js reads `notif_enabled` (master) and `notif_types` (per-type object)
 * from chrome.storage.local before firing any notification.
 *
 * buildNotification(type, data): single function to construct the full
 * chrome.notifications payload from structured data. Centralises all copy,
 * formatting rules and priorities in one place so bg.js stays clean.
 */

// Notification type registry + default enabled state now live in
// constants/defaults.js (single source of truth). Re-exported here so existing
// import paths keep working.
export {
  NOTIFICATION_TYPES,
  DEFAULT_NOTIFICATION_TYPES,
} from "./defaults";

// ─── Notification content builder ────────────────────────────────────────────

export const ICON = 'favicon/lotus128.png';

/**
 * Builds a chrome.notifications payload for a given type.
 *
 * Every notification follows three principles:
 *   • No emoji: let the words carry the weight
 *   • Contextual: the user knows immediately what this is about
 *   • Human: sounds like a thoughtful assistant, not a robot reading a spec
 *
 * @param {'events'|'occasion'|'countdown'|'pomodoro'|'lookaway'|'watcher'|'subscriptions'} type
 * @param {object} data: type-specific fields (see below)
 *
 * events:    { title, diffMs, endTime? }
 * occasion:  { name, occType }   occType: 'birthday' | 'anniversary' | 'special'
 * countdown: { title? }
 * pomodoro:  { preset? }         preset: e.g. '25 min'
 * lookaway:  {}
 * watcher:   { title?, message? }
 * subscriptions: { name, amount? }
 *
 * @returns {{ type, iconUrl, title, message, priority }}
 */
export function buildNotification(type, data = {}) {
  switch (type) {

    case 'events': {
      const mins = Math.ceil((data.diffMs ?? 0) / 60_000);
      const timing = mins <= 1 ? 'Starting now' : `In ${mins} min`;
      const detail = data.endTime ? ` until ${data.endTime}` : '';
      return {
        type: 'basic',
        iconUrl: ICON,
        title: data.title,
        message: `${timing}${detail}`,
        priority: 1,
      };
    }

    case 'occasion': {
      const name = data.name ?? 'Someone';
      if (data.occType === 'anniversary') {
        return {
          type: 'basic',
          iconUrl: ICON,
          title: `${name}'s anniversary`,
          message: `They said yes, they showed up, they stayed. Today marks another year of that.`,
          priority: 1,
        };
      }
      if (data.occType === 'special') {
        return {
          type: 'basic',
          iconUrl: ICON,
          title: `A day for ${name}`,
          message: `Whatever makes today special, it matters. Do not let it slip by unnoticed.`,
          priority: 1,
        };
      }
      // birthday
      return {
        type: 'basic',
        iconUrl: ICON,
        title: `${name} turns a year older today`,
        message: `A warm wish costs nothing and lands deeper than you think. Reach out while the day is still here.`,
        priority: 1,
      };
    }

    case 'countdown': {
      const label = data.title?.trim();
      const body = data.body?.trim();
      // The widget always sends an explicit `body` ("…is starting" for calendar
      // events, "Countdown complete" for custom countdowns), so render it
      // verbatim whenever present. Only fall back to the generic copy when no
      // body was provided.
      return {
        type: 'basic',
        iconUrl: ICON,
        title: label || 'Countdown finished',
        message: body
          || (label
            ? `Your countdown for "${label}" just ended.`
            : 'The timer you set has reached zero. Time to move.'),
        priority: 2,
      };
    }

    case 'pomodoro': {
      const duration = data.preset || 'Focus';
      return {
        type: 'basic',
        iconUrl: ICON,
        title: `${duration} session complete`,
        message: `Step away for a few minutes. Stretch your legs, refill your water, let your eyes rest on something distant. You earned the pause.`,
        priority: 2,
      };
    }

    case 'lookaway':
      return {
        type: 'basic',
        iconUrl: ICON,
        title: 'Time for a break',
        message: 'Complete the challenge on your screen, if you can.',
        priority: 1,
      };

    case 'watcher': {
      const name = data.title || 'A watched page';
      return {
        type: 'basic',
        iconUrl: ICON,
        title: `${name} changed`,
        message: data.message || 'A page you are watching changed since your last check.',
        priority: 1,
      };
    }

    case 'subscriptions': {
      const name = data.name || 'A subscription';
      return {
        type: 'basic',
        iconUrl: ICON,
        title: `${name} renews today`,
        message: data.amount ? `${name} bills ${data.amount} today.` : `${name} is due for renewal today.`,
        priority: 1,
      };
    }

    default:
      return { type: 'basic', iconUrl: ICON, title: 'Undistracted Me', message: '', priority: 0 };
  }
}
