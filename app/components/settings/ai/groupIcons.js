/**
 * One icon per access group, shared by AccessCard and ActivityList so a group
 * looks the same in "what AI can do" and in "what AI just did".
 *
 * @since 5.1.0
 */
import {
  ShieldSlashFill,
  BookmarkStarFill,
  CalendarEvent,
  PeopleFill,
  CreditCard2FrontFill,
  Plug,
} from '../../../icons';

export const GROUP_ICONS = {
  blocking: ShieldSlashFill,
  pocket: BookmarkStarFill,
  events: CalendarEvent,
  profiles: PeopleFill,
  subscriptions: CreditCard2FrontFill,
};

/** Fallback for a tool that belongs to no known group. */
export const FALLBACK_GROUP_ICON = Plug;
