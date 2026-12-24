/**
 * Step 6, More: the rest of what the extension does, one line each.
 *
 * Each row with a settings tab has an "Open" action. Opening finishes the tour
 * (so the person's choices are saved) and lands them on the right Settings tab,
 * which turns "I heard about this" into "I am looking at it" in one tap.
 *
 * Variants:
 *   full      every row, for a first run
 *   whatsnew  only rows marked `since5`, for upgraders: they already know the
 *             basics, so the tour shows only what 5.0 added.
 *
 * Settings tab ids come from app/components/Settings.jsx: general, accounts, data, ai, notch.
 * A row marked `extensionOnly` stays away on the website and on phones, where one
 * box at the end names what the extension has on top.
 *
 * Copy rule: say what the thing does for the person, in one sentence, without
 * naming the machinery (no "MCP", no "WebSocket", no "shard").
 */
import { CloudArrowUpFill, EyeFill, PersonCircle, Robot } from '../../../icons';
import { ProfilesIcon } from '../../../assets/svg/ProfilesIcon';
import { isExtension } from '../../../utilities/isExtension';
import { Button } from '../../ui/Button';
import { NeedsExtension } from '../../ui/NeedsExtension';
import { StepHeader } from '../StepHeader';

const MORE = [
  {
    id: 'notch',
    demo: true,
    title: 'The notch',
    text: 'A slim bar at the edge of every site. Hover for timer, tasks and quick saves.',
    tab: 'notch',
    since5: true,
    extensionOnly: true,
  },
  {
    id: 'lookaway',
    Icon: EyeFill,
    title: 'Look Away',
    text: 'A one-minute break for your eyes, in whichever tab you are using.',
    elsewhere: 'A one-minute break for your eyes, while this page is open.',
    tab: 'lookAway', // lands on the Look Away row in General
    since5: false,
  },
  {
    id: 'accounts',
    Icon: PersonCircle,
    title: 'Google and Spotify',
    text: 'Connect Google for events, birthdays and tasks, and Spotify for music.',
    tab: 'accounts',
    since5: false,
  },
  {
    id: 'profiles',
    Icon: ProfilesIcon,
    title: 'Profiles',
    text: 'A separate new tab for each Google account, like work and personal.',
    tab: 'profiles',
    since5: true,
    extensionOnly: true,
  },
  {
    id: 'sync',
    Icon: CloudArrowUpFill,
    title: 'Sync with Google Drive',
    text: 'The same widgets, notes and settings on every device.',
    tab: 'data',
    since5: true,
    extensionOnly: true,
  },
  {
    id: 'ai',
    Icon: Robot,
    title: 'AI access',
    text: 'Let Claude or Cursor see your setup. Beta, and only on this device.',
    tab: 'ai',
    since5: true,
    extensionOnly: true,
  },
];

/** The notch, drawn small: a quiet bar that opens into a wide strip on hover. */
const NotchDemo = () => (
  <span className="qt2-notch" aria-hidden="true">
    <span className="qt2-notch__bar" />
  </span>
);

export function MoreStep({ variant, onOpenSettings }) {
  const rows = MORE.filter(
    (r) => (variant !== 'whatsnew' || r.since5)
      && (!r.extensionOnly || isExtension()),
  );

  return (
    <div className="qt2-step">
      <StepHeader
        title={variant === 'whatsnew' ? 'Also new in 5.0' : 'And a few more things'}
        subtitle="Everything here is optional. Nothing runs until you turn it on."
      />

      <ul className="qt2-list qt2-list--plain">
        {rows.map(({ id, Icon, demo, title, text, elsewhere, tab }) => (
          <li key={id} className="qt2-move">
            {demo ? (
              <NotchDemo />
            ) : (
              <span className="qt2-move__icon" aria-hidden="true">
                <Icon size={15} />
              </span>
            )}
            <span className="qt2-row__text">
              <span className="qt2-row__name">{title}</span>
              <span className="qt2-row__sub">{(!isExtension() && elsewhere) || text}</span>
            </span>
            {tab ? (
              <Button variant="ghost" size="sm" onClick={() => onOpenSettings(tab)}>
                Open
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      <NeedsExtension title="There is more in the extension" text="The notch, sync, profiles, blocked sites and AI access." />
    </div>
  );
}
