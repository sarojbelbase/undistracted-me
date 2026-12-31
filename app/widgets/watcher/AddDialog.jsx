import { useState } from "react";
import { WatcherIcon } from '../../assets/svg/WatcherIcon';
import { CashStack, Check2, CursorFill, ExclamationTriangleFill, FileEarmarkText, Globe2, Quote } from '../../icons';
import { Button } from "../../components/ui/Button";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { Input } from "../../components/ui/Input";
import { OptionalField } from "../../components/ui/OptionalField";
import { Select } from "../../components/ui/Select";
import { SettingsRow, SettingsRows } from "../../components/ui/SettingsRow";
import { StepDialog } from "../../components/ui/StepDialog";
import { INTERVALS, DEFAULT_INTERVAL } from "./constants";
import { WATCHER_COPY } from "./copy";
import { checkNow, inExtension, tellWorker } from "./checkNow";
import { tidy } from "./describe";
import { applyReading, kindOf } from "./reading";
import { useOpenTabs } from "./useOpenTabs";
import { tryRead, usePagePreview } from "./usePagePreview";
import { addWatch, updateWatch, flush } from "./watcherStore";
import { hostFromUrl } from "./utils";
import { WatchRow } from "./WatchRow";

const COPY = WATCHER_COPY.dialog;
const EVERY = INTERVALS.map((value) => ({ value, label: WATCHER_COPY.interval[value] }));
const KINDS = [
  { id: "price", Icon: CashStack },
  { id: "word", Icon: Quote },
  { id: "page", Icon: FileEarmarkText },
  { id: "part", Icon: CursorFill },
];
/** Nothing that was read before says anything about another page or part. */
const UNREAD = {
  signature: null, there: undefined, value: null, text: undefined, seen: undefined, prevValue: null, history: [],
  newChange: false, lastCheckedAt: null, lastChangedAt: null, status: "idle", error: null,
};

/** The full address of what was typed ("example.com/item"), "" when it is none. */
export function pageAddress(raw) {
  const typed = (raw || "").trim();
  const value = /^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && /[^.]\.[^.]|^localhost$/.test(url.hostname) ? value : "";
  } catch {
    return "";
  }
}

/** Returns an error message when a regex or CSS selector would never work. */
export function patternErrors(selector, regex) {
  const errors = { selector: "", regex: "" };
  if (selector.trim()) {
    try {
      document.createDocumentFragment().querySelector(selector.trim());
    } catch {
      errors.selector = COPY.part.wrongCode;
    }
  }
  if (regex.trim()) {
    try {
      new RegExp(regex.trim());
    } catch {
      errors.regex = COPY.part.wrongPattern;
    }
  }
  return errors;
}

/** A tab's own icon, or a globe when it has none that loads. */
function TabIcon({ src }) {
  const [broken, setBroken] = useState(false);
  return src && !broken
    ? <img src={src} alt="" width="16" height="16" onError={() => setBroken(true)} />
    : <Globe2 size={16} aria-hidden="true" />;
}

/** Can the page be read, and what is it called. */
function PageCard({ url, page, typed }) {
  const wrong = typed && !url;
  const words = {
    idle: wrong ? COPY.url.wrong : COPY.look.idle,
    busy: COPY.look.busy,
    ok: COPY.look.ok,
    failed: COPY.look.failed,
  }[page.status];
  return (
    <div className="wt-page" role="status" data-status={wrong ? "wrong" : page.status}>
      <span className="wt-page__icon" aria-hidden="true">
        {page.status === "ok" ? <FaviconIcon url={url} size={16} inTile />
          : page.status === "failed" ? <ExclamationTriangleFill size={13} /> : <Globe2 size={14} />}
      </span>
      <span className="wt-page__text">
        {page.status === "ok" ? <span className="w-row-title">{page.title || hostFromUrl(url)}</span> : null}
        {page.status === "failed" ? <span className="w-row-title">{page.problem}</span> : null}
        <span className="w-row-meta">{words}</span>
      </span>
      {page.status === "failed" ? <Button size="sm" variant="soft" onClick={page.retry}>{COPY.look.retry}</Button> : null}
    </div>
  );
}

/**
 * AddDialog: "Watch a page" in three steps: the page, what matters on it and how
 * often to look. The page is opened as soon as it is known, so every choice says
 * what it would see right now, and that is also what later checks compare with.
 *
 * Props:
 *   initialDraft - { url, title, kind, selector, part, snippet } from the context
 *                  menu or from picking a part
 *   editing      - an existing watch; edits it in place
 */
export function AddDialog({ onClose, initialDraft = null, editing = null }) {
  const [seed] = useState(() => ({
    url: "", title: "", word: "", part: "", selector: "", regex: "", interval: DEFAULT_INTERVAL,
    ...(editing ? { ...editing, kind: kindOf(editing) } : null),
    ...initialDraft,
    ...(editing ? { title: editing.title } : null),
  }));
  const [url, setUrl] = useState(seed.url);
  const [title, setTitle] = useState(editing ? seed.title : "");
  const [picked, setPicked] = useState(seed.kind ?? null);
  const [word, setWord] = useState(seed.word ?? "");
  const [selector, setSelector] = useState(seed.selector);
  const [regex, setRegex] = useState(seed.regex);
  const [interval, setIntervalValue] = useState(seed.interval);
  const [saving, setSaving] = useState(false);

  const address = pageAddress(url);
  const tabs = useOpenTabs(!editing && !initialDraft);
  // What is typed narrows the list. A picked address leaves it whole.
  const typed = url.trim().toLowerCase();
  const offered = tabs.some((tab) => tab.url === url)
    ? tabs
    : tabs.filter((tab) => `${tab.title} ${tab.url}`.toLowerCase().includes(typed));
  const page = usePagePreview(address);
  const errors = patternErrors(selector, regex);

  const target = { url: address, word: word.trim(), selector: selector.trim(), regex: regex.trim() };
  const read = (kind) => tryRead(page.html, {
    ...target,
    kind,
    // A price can be read off one part too, when that is how it was set up.
    selector: kind === "part" || (kind === "price" && seed.kind === "price") ? target.selector : "",
    regex: kind === "part" ? target.regex : "",
  });
  const price = read("price");
  const kind = picked ?? (price?.there ? "price" : "page");
  const reading = kind === "price" ? price : read(kind);

  const partKnown = Boolean(target.selector || target.regex) && !errors.selector && !errors.regex;
  const whatKnown = (kind !== "word" || target.word) && (kind !== "part" || partKnown);
  const fields = {
    url: address,
    title: title.trim() || page.title || seed.title || hostFromUrl(address),
    kind,
    word: kind === "word" ? target.word : "",
    part: kind === "part" ? seed.part : "",
    selector: kind === "part" || (kind === "price" && seed.kind === "price") ? target.selector : "",
    regex: kind === "part" ? target.regex : "",
    interval,
  };

  const save = async () => {
    setSaving(true);
    const moved = !editing || ["url", "kind", "word", "selector", "regex"].some((key) => fields[key] !== (editing[key] ?? ""));
    const baseline = moved && reading ? applyReading({ ...fields, ...UNREAD }, reading, Date.now()) : null;
    const watch = editing ?? addWatch(fields);
    updateWatch(watch.id, { ...fields, ...(moved ? UNREAD : null), ...baseline, title: fields.title });
    await flush();
    if (moved && !baseline) checkNow({ ...fields, id: watch.id });
    onClose();
  };

  /** What a choice would see right now. */
  const seen = (id) => {
    const words = COPY.kinds[id];
    if (page.status !== "ok" || id === "page") return words.about;
    const now = id === "price" ? price : id === "word" && target.word ? read("word") : id === "part" && partKnown ? read("part") : null;
    if (!now) return words.about;
    return now.there ? (id === "word" ? words.now : words.now(tidy(now.value))) : words.none;
  };

  const pick = (leave) => leave(() => {
    tellWorker({ type: "WATCHER_PICK", url: address, editing: editing?.id });
    onClose();
  });

  const partField = (leave) => (
    <div className="wt-kind__more">
      {inExtension() ? (
        <Button size="sm" variant="secondary" onClick={() => pick(leave)}>
          <CursorFill size={11} aria-hidden="true" />
          {target.selector ? COPY.part.again : COPY.part.pick}
        </Button>
      ) : null}
      {seed.snippet && page.status === "ok" && !read("part")?.there ? (
        <p className="w-row-meta wt-kind__warn" role="status">{COPY.part.late}</p>
      ) : null}
      <OptionalField label={COPY.part.codeAdd} hasValue={!inExtension() || Boolean(errors.selector || editing?.selector)}>
        <Input
          pill
          value={selector}
          onChange={(e) => setSelector(e.target.value)}
          placeholder={COPY.part.codePlaceholder}
          aria-label={COPY.part.code}
          aria-invalid={Boolean(errors.selector)}
          spellCheck={false}
        />
      </OptionalField>
      {editing?.regex ? (
        <Input pill value={regex} onChange={(e) => setRegex(e.target.value)} aria-label={COPY.part.pattern} spellCheck={false} />
      ) : null}
      {errors.selector || errors.regex ? (
        <p className="w-row-meta wt-kind__error" role="alert">{errors.selector || errors.regex}</p>
      ) : null}
    </div>
  );

  const steps = [
    {
      id: "page",
      ...COPY.steps.page,
      valid: Boolean(address),
      content: (
        <>
          <label className="step-field">
            <span className="w-label">{COPY.url.label}</span>
            <Input pill value={url} onChange={(e) => setUrl(e.target.value)} placeholder={COPY.url.placeholder} inputMode="url" spellCheck={false} />
          </label>
          <PageCard url={address} page={page} typed={url.trim().length > 3} />
          {offered.length ? (
            <div className="step-field">
              <span className="w-label">{COPY.tabs.label}</span>
              <div className="wt-tabs" role="radiogroup" aria-label={COPY.tabs.label}>
                {offered.map((tab) => (
                  <button key={tab.url} type="button" role="radio" aria-checked={tab.url === url} className="wt-tab" onClick={() => setUrl(tab.url)}>
                    <TabIcon src={tab.icon} />
                    <span className="wt-kind__text">
                      <span className="w-row-title">{tab.title}</span>
                      <span className="w-row-meta">{hostFromUrl(tab.url)}</span>
                    </span>
                    {tab.url === url ? <Check2 size={14} className="wt-kind__check" aria-hidden="true" /> : null}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      ),
    },
    {
      id: "what",
      ...COPY.steps.what,
      valid: Boolean(whatKnown),
      content: (leave) => (
        <div className="wt-kinds" role="radiogroup" aria-label={COPY.kinds.label}>
          {KINDS.map(({ id, Icon }) => (
            <div key={id} className="wt-kind" data-on={kind === id || undefined}>
              <button type="button" role="radio" aria-checked={kind === id} className="wt-kind__pick" onClick={() => setPicked(id)}>
                <span className="wt-kind__icon" aria-hidden="true"><Icon size={14} /></span>
                <span className="wt-kind__text">
                  <span className="w-row-title">{COPY.kinds[id].label}</span>
                  <span className="w-row-meta">{seen(id)}</span>
                </span>
                {kind === id ? <Check2 size={14} className="wt-kind__check" aria-hidden="true" /> : null}
              </button>
              {kind === "word" && id === "word" ? (
                <div className="wt-kind__more step-field">
                  <Input pill autoFocus value={word} onChange={(e) => setWord(e.target.value)} placeholder={COPY.word.placeholder} aria-label={COPY.word.label} />
                </div>
              ) : null}
              {kind === "part" && id === "part" ? partField(leave) : null}
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "check",
      ...(reading ? COPY.steps.check : COPY.steps.blind),
      content: (
        <>
          <ul className="wt-preview">
            <WatchRow size="lg" watch={{ enabled: true, ...fields, ...UNREAD, ...(reading ? applyReading({ ...fields, ...UNREAD }, reading, Date.now()) : null), title: fields.title }} />
          </ul>
          <label className="step-field">
            <span className="w-label">{COPY.name.label}</span>
            <Input pill value={title} onChange={(e) => setTitle(e.target.value)} placeholder={page.title || seed.title || COPY.name.placeholder} />
          </label>
          <SettingsRows>
            <SettingsRow label={COPY.every.label} description={COPY.every.description}>
              <Select value={interval} onChange={setIntervalValue} ariaLabel={COPY.every.label} options={EVERY} />
            </SettingsRow>
          </SettingsRows>
        </>
      ),
    },
  ];
  const words = editing ? COPY.edit : COPY.add;

  return (
    <StepDialog
      icon={<WatcherIcon size={15} />}
      title={words.title}
      subtitle={words.subtitle}
      steps={steps}
      submit={editing ? COPY.save : COPY.submit}
      onSubmit={save}
      anytime={Boolean(editing || initialDraft)}
      dirty={url !== seed.url || word !== (seed.word ?? "") || selector !== seed.selector || regex !== seed.regex || interval !== seed.interval || title !== (editing ? seed.title : "")}
      busy={saving}
      busyLabel={COPY.busy}
      onClose={onClose}
    />
  );
}
