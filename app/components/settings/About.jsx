/**
 * About & privacy: what this is, where to get help and what it can see.
 */
import {
  Globe2,
  Github,
  EnvelopeFill,
  QuestionCircleFill,
  HeartFill,
  JournalText,
  ArrowUpRight,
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
import { about } from "./copy/about";
import { rowProps } from "./copy/read";
import { Memory } from "./Memory";
import { Privacy } from "./Privacy";

const { rows, text } = about;

// Help and feedback first: they are why most people come here.
const LINKS = [
  { id: "help", icon: <QuestionCircleFill size={13} />, href: SUPPORT_URL },
  { id: "feedback", icon: <EnvelopeFill size={13} />, href: FEEDBACK_FORM_URL },
  { id: "changelog", icon: <JournalText size={13} />, href: CHANGELOG_URL },
  { id: "website", icon: <Globe2 size={13} />, href: LANDING_URL },
  { id: "github", icon: <Github size={13} />, href: GITHUB_URL },
  { id: "donate", icon: <HeartFill size={13} />, href: MOMO_URL },
];

const LinkList = () => (
  <nav aria-label={text.links.aria} className="settings-links">
    {LINKS.map(({ id, icon, href }) => (
      <div key={id} data-setting={`link-${id}`}>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="um-row-link"
        >
          <IconTile size="md" tone="accent">{icon}</IconTile>
          <span className="settings-links__text">
            <span className="settings-row__label">{rows[`link-${id}`].label}</span>
            <span className="settings-row__desc">{rows[`link-${id}`].hint}</span>
          </span>
          <span className="sr-only">{text.newTabNote}</span>
          <ArrowUpRight size={12} color="var(--w-ink-5)" aria-hidden="true" />
        </a>
      </div>
    ))}
  </nav>
);

export const About = () => (
  <div className="settings-stack">
    <p className="settings-intro">{text.intro}</p>

    <div>
      <LinkList />
      <SettingsRow {...rowProps(rows, "version")}>
        <span className="w-caption">{APP_VERSION}</span>
      </SettingsRow>
    </div>

    <Memory />
    <Privacy />
  </div>
);
