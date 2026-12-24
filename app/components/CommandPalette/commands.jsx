/**
 * COMMANDS: the app actions surfaced in the CommandPalette.
 *
 * Each command:
 *   id          string             : stable identifier
 *   label       string             : static label (used for filtering + fallback display)
 *   getLabel    () => string       : optional dynamic display label (e.g. next theme mode)
 *   description string             : short helper text shown next to the label
 *   keywords    string[]           : extra terms matched by filterCommands
 *   icon        React component    : dooicons icon
 *   color       string             : optional profile accent name; renders a colour dot instead of `icon`
 *   run         () => void         : executes the action
 *
 * Commands are dispatched through the existing intent pattern in `useUIStore`
 * (App.jsx holds the actual UI state in React hooks and reacts via useEffect),
 * except theme + tour which write straight to `useSettingsStore`.
 */

import {
  GearFill,
  PlusSquare,
  Grid3x3GapFill,
  MoonFill,
  PlayFill,
  EnvelopeFill,
} from '../../icons';
import { ProfilesIcon } from '../../assets/svg/ProfilesIcon';
import { BullseyeFillIcon } from '../../assets/svg/BullseyeFillIcon';
import { NoteJournalIcon } from '../../assets/svg/NoteJournalIcon';
import { WIDGET_PLACE } from "../../constants/copy";
import { useUIStore } from "../../store/useUIStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import { useProfilesStore } from "../../profiles/useProfilesStore";
import { inboxUrl } from "../../mail/gmail";
import { openExternal } from "../ui/eventActions";
import { profiles as profileWords } from "../settings/copy/profiles";

const THEME_ORDER = ["light", "dark", "auto"];

const nextMode = () => {
  const mode = useSettingsStore.getState().mode;
  const idx = THEME_ORDER.indexOf(mode);
  return THEME_ORDER[(idx + 1) % THEME_ORDER.length];
};

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const COMMANDS = [
  {
    id: "settings",
    label: "Open Settings",
    description: "Look, widgets, sites and more",
    keywords: ["settings", "preferences", "options", "config", "general"],
    icon: GearFill,
    run: () => useUIStore.getState().openSettingsDialog("general"),
  },
  {
    id: "manage-profiles",
    label: "Profiles",
    description: "Add, name or remove a Google account",
    keywords: ["profiles", "manage", "edit", "profile", "account", "google"],
    icon: ProfilesIcon,
    run: () => useUIStore.getState().openSettingsDialog("profiles"),
  },
  // TODO(prof-3): add the "Open Studio" (P3-01) and "Pause schedules" (P3-02) commands here.
  {
    id: "add-widget",
    label: WIDGET_PLACE,
    description: "Add or remove widgets",
    keywords: ["add", "add widget", "remove", "widget", "catalog", "new", "widgets"],
    icon: PlusSquare,
    run: () => useUIStore.getState().requestOpenCatalog(),
  },
  {
    id: "arrange",
    label: "Arrange widgets",
    description: "Move and resize them",
    keywords: ["arrange", "reorder", "move", "layout", "drag", "widgets"],
    icon: Grid3x3GapFill,
    run: () => useUIStore.getState().requestArrangeToggle(),
  },
  {
    id: "focus-mode",
    label: "Focus Mode",
    description: "A big clock and little else",
    keywords: ["focus", "focus mode", "fullscreen", "distraction", "zen"],
    icon: BullseyeFillIcon,
    run: () => useUIStore.getState().requestFocusMode(),
  },
  {
    id: "note-mode",
    label: "Note Mode",
    description: "A page to write on",
    keywords: ["note", "notes", "notepad", "writing", "note mode"],
    icon: NoteJournalIcon,
    run: () => useUIStore.getState().requestNoteMode(),
  },
  {
    id: "theme",
    label: "Change theme",
    getLabel: () => `Theme: ${cap(nextMode())}`,
    description: "Light, auto or dark",
    keywords: ["theme", "toggle theme", "light", "dark", "auto", "appearance", "mode"],
    icon: MoonFill,
    run: () => useSettingsStore.getState().setMode(nextMode()),
  },
  {
    id: "replay-tour",
    label: "Show the tour again",
    description: "The first steps, once more",
    keywords: ["replay", "tour", "welcome", "onboarding", "intro", "help"],
    icon: PlayFill,
    run: () => useSettingsStore.getState().resetQuickTourSeen(),
  },
];

/**
 * One command per profile that is not in use. None while there is only one.
 *
 * @param {Array<object>} profiles
 * @param {string} activeId
 * @returns {Array<object>} commands in the same shape as `COMMANDS`
 */
export function buildProfileCommands(profiles, activeId) {
  return profiles
    .filter((profile) => profile.id !== activeId)
    .map((profile) => ({
      id: `switch-profile-${profile.id}`,
      label: `Switch to ${profile.name}`,
      description: profile.account?.email,
      keywords: [profile.name, "profile", "switch", "account"],
      color: profile.color,
      run: () => useProfilesStore.getState().switchTo(profile.id, { source: "palette" }),
    }));
}

/**
 * The inbox of the profile in use, while its unread mail is counted.
 *
 * @param {object} profile
 * @param {number|null} unread
 * @returns {Array<object>} one command or none
 */
export function buildMailCommands(profile, unread) {
  if (unread === null) return [];
  const { mail } = profileWords.text;
  return [{
    id: "open-gmail",
    label: mail.open,
    description: unread > 0 ? mail.unread(unread) : mail.none,
    keywords: ["gmail", "mail", "email", "inbox", "unread"],
    icon: EnvelopeFill,
    run: () => openExternal(inboxUrl(profile.account?.email)),
  }];
}

/**
 * Case-insensitive match against label + description + keywords. Empty → all.
 * Accepts an explicit command list (default `COMMANDS`) so the palette can
 * inject the dynamic profile commands before filtering.
 */
export function filterCommands(query, commands = COMMANDS) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return commands;
  return commands.filter((c) => {
    const haystack = [c.label, c.description, ...(c.keywords || [])]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}
