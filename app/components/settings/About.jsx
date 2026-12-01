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
} from "react-bootstrap-icons";
import {
  LANDING_URL,
  GITHUB_URL,
  FEEDBACK_FORM_URL,
  SUPPORT_URL,
  MOMO_URL,
  CHANGELOG_URL,
} from "../../constants/urls";
import { APP_VERSION } from "../../constants/version";

const iconTile = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: 26,
  height: 26,
  borderRadius: 8,
  background: "color-mix(in srgb, var(--w-accent) 12%, transparent)",
  color: "var(--w-accent)",
  flexShrink: 0,
};

const LINKS = [
  { icon: <Globe2 size={14} />, label: "Website", href: LANDING_URL },
  { icon: <Github size={14} />, label: "GitHub", href: GITHUB_URL },
  { icon: <JournalText size={14} />, label: "Changelog", href: CHANGELOG_URL },
  { icon: <EnvelopeFill size={14} />, label: "Feedback", href: FEEDBACK_FORM_URL },
  { icon: <QuestionCircleFill size={14} />, label: "Support", href: SUPPORT_URL },
];

const LinkList = () => (
  <div
    style={{
      background: "var(--panel-bg)",
      border: "1px solid var(--card-border)",
      borderRadius: 12,
      overflow: "hidden",
    }}
  >
    {LINKS.map(({ icon, label, href }, i) => (
      <a
        key={label}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 12px",
          textDecoration: "none",
          color: "var(--w-ink-1)",
          borderBottom:
            i < LINKS.length - 1 ? "1px solid var(--w-divider)" : "none",
          transition: "background 0.15s ease",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background =
            "color-mix(in srgb, var(--w-ink-1) 4%, transparent)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "transparent";
        }}
      >
        <span style={iconTile}>{icon}</span>
        <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600 }}>{label}</span>
        <ChevronRight size={14} color="var(--w-ink-5)" aria-hidden="true" />
      </a>
    ))}
  </div>
);

export const About = () => (
  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <p
      style={{
        fontSize: 12.5,
        lineHeight: 1.6,
        color: "var(--w-ink-2)",
        margin: 0,
      }}
    >
      Undistracted Me is a free, open-source new tab for Chrome and Firefox. It
      replaces the noisy default page with a calm dashboard of widgets and a
      cinematic Focus Mode with a Pomodoro timer, ambient sounds and Google
      Tasks. No account is required.
    </p>

    <LinkList />

    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        paddingTop: 10,
        borderTop: "1px solid var(--card-border)",
      }}
    >
      <span style={{ fontSize: 11, color: "var(--w-ink-4)" }}>
        Version {APP_VERSION}
      </span>
      <a
        href={MOMO_URL}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          fontSize: 11,
          fontWeight: 600,
          color: "var(--w-accent)",
          textDecoration: "none",
        }}
      >
        <HeartFill size={11} /> Support the project
      </a>
    </div>
  </div>
);
