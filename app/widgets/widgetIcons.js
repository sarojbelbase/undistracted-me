/**
 * Widget icon registry.
 *
 * `config.js` files store the icon as a STRING name (not a React component) so
 * the eager WIDGET_REGISTRY (app/widgets/index.js) never imports
 * `react-bootstrap-icons`. Only the lazy catalog resolves the name → component.
 * Keep the map exhaustive over every widget config's `icon` value; unknown names
 * fall back to `App`.
 *
 * Extracted from `app/widgets/WidgetCatalog.jsx` so the Quick Tour (T6) can
 * resolve widget icons without pulling in the whole catalog bundle.
 */
import {
  BookmarkStarFill, Calendar3, ClockFill, HourglassSplit, ChatLeftQuoteFill,
  CalendarDateFill, CalendarEventFill, WalletFill, MusicNoteBeamed, StickyFill,
  BalloonFill, StopwatchFill, BarChartFill, Grid3x3GapFill, Rss, GraphUpArrow,
  CloudSunFill, App, CheckCircleFill, Clipboard2DataFill, CreditCard2FrontFill,
} from 'react-bootstrap-icons';
import { PocketIcon } from '../assets/svg/PocketIcon';

export const WIDGET_ICONS = {
  BookmarkStarFill,
  Calendar3,
  ClockFill,
  HourglassSplit,
  ChatLeftQuoteFill,
  CalendarDateFill,
  CalendarEventFill,
  WalletFill,
  MusicNoteBeamed,
  StickyFill,
  BalloonFill,
  StopwatchFill,
  BarChartFill,
  Grid3x3GapFill,
  Rss,
  GraphUpArrow,
  CloudSunFill,
  PocketIcon,
  CheckCircleFill,
  Clipboard2DataFill,
  CreditCard2FrontFill,
};

export const resolveWidgetIcon = (name) => WIDGET_ICONS[name] ?? App;
