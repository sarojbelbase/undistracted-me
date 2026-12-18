/**
 * About: app description, version and external links.
 */
import {
  Globe2,
  Github,
  EnvelopeFill,
  QuestionCircleFill,
  HeartFill,
  JournalText,
  ChevronRight,
} from '../../icons';
import {
  LANDING_URL,
  GITHUB_URL,
  FEEDBACK_FORM_URL,
  SUPPORT_URL,
  MOMO_URL,
  CHANGELOG_URL,
} from "../../constants/urls";
import { APP_VERSION } from "../../constants/version";
import { IconTile } from "../ui/IconTile";
import { SettingsRow } from "../ui/SettingsRow";

const LINKS = [
  { icon: <Globe2 size={13} />, label: "Website", href: LANDING_URL },
  { icon: <Github size={13} />, label: "GitHub", href: GITHUB_URL },
  { icon: <JournalText size={13} />, label: "Changelog", href: CHANGELOG_URL },
  { icon: <EnvelopeFill size={13} />, label: "Feedback", href: FEEDBACK_FORM_URL },
  { icon: <QuestionCircleFill size={13} />, label: "Support", href: SUPPORT_URL },
  { icon: <HeartFill size={13} />, label: "Support the project", href: MOMO_URL },
];

const LinkList = () => (
  <nav aria-label="Links" className="settings-links">
    {LINKS.map(({ icon, label, href }) => (
      <a
        key={label}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="um-row-link"
      >
        <IconTile size="md" tone="accent">{icon}</IconTile>
        <span className="settings-links__label">{label}</span>
        <span className="sr-only">(opens in a new tab)</span>
        <ChevronRight size={14} color="var(--w-ink-5)" aria-hidden="true" />
      </a>
    ))}
  </nav>
);

export const About = () => (
  <div className="settings-stack">
    <p className="settings-intro">
      A new tab for Chrome and Firefox with widgets and Focus Mode. Free and open source. No account needed.
    </p>

    <LinkList />

    <div className="settings-rows">
      <SettingsRow label="Version">
        <span className="w-caption">{APP_VERSION}</span>
      </SettingsRow>
    </div>
  </div>
);
