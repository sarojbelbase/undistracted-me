/**
 * SiteDialog: block sites, or change how one is blocked.
 *
 * Adding asks which sites and then how long. Editing (`site`) only has the second
 * question. The words are in copy/blockedSites.js.
 */
import { useState } from 'react';
import { ShieldLockFill } from '../../../icons';
import { BUTTONS } from '../../../constants/copy';
import { Button } from '../../ui/Button';
import { FaviconIcon } from '../../ui/FaviconIcon';
import { Input } from '../../ui/Input';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { SegmentedDateTime } from '../../ui/SegmentedDateTime';
import { SettingsField } from '../../ui/SettingsSection';
import { StepDialog } from '../../ui/StepDialog';
import { blockedSites } from '../copy/blockedSites';
import { applyRule, endOf, fmtDuration, fmtWhen, newRule, readSites, ruleOf } from './rule';

const { text } = blockedSites;
const { add, rule: words } = text;
const POPULAR = Object.keys(add.popular);
const icon = <ShieldLockFill size={15} color="var(--w-accent-fg)" />;

/** One tap picks a site, another lets it go. Sites that were typed come first. */
function SitePicker({ typed, onTyped, picked, onPicked, blocked, wrong }) {
  const own = picked.filter((site) => !POPULAR.includes(site));
  const offered = [...own, ...POPULAR.filter((site) => !blocked.includes(site))];
  const flip = (site) => onPicked(picked.includes(site) ? picked.filter((s) => s !== site) : [...picked, site]);
  return (
    <>
      <SettingsField label={add.address}>
        <Input
          pill
          autoFocus
          type="text"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          value={typed}
          placeholder={add.placeholder}
          aria-label={add.address}
          aria-invalid={!!wrong}
          aria-describedby={wrong ? 'site-wrong' : undefined}
          onChange={(e) => onTyped(e.target.value)}
        />
        {wrong && <span id="site-wrong" role="alert" className="settings-row__error">{add.wrong(wrong)}</span>}
      </SettingsField>
      <SettingsField label={add.pick}>
        <div role="group" aria-label={add.pick} className="site-picks">
          {offered.map((site) => (
            <Button
              key={site}
              variant="bare"
              className="site-pick"
              aria-pressed={picked.includes(site)}
              onClick={() => flip(site)}
            >
              <FaviconIcon url={`https://${site}`} size={16} inTile />
              <span>{add.popular[site] ?? site}</span>
            </Button>
          ))}
        </div>
      </SettingsField>
    </>
  );
}

/** Presets, plus the value an entry already has when that is another one. */
const withOwn = (presets, value) => (
  presets.some((p) => p.value === value)
    ? presets
    : [...presets, { value, label: fmtDuration(value * 60_000) }].sort((a, b) => a.value - b.value)
);
const asOptions = (presets) => presets.map((p) => ({ value: String(p.value), label: p.label }));

function RulePicker({ rule, onChange, end, past, limitUnder }) {
  const pick = (patch) => onChange({ ...rule, ...patch });
  let says = words.foreverFact;
  if (rule.kind === 'daily') says = words.dailyFact;
  else if (end !== null) says = past ? words.past : words.until(fmtWhen(end));
  return (
    <>
      <SegmentedControl
        options={words.kinds}
        value={rule.kind}
        onChange={(kind) => pick({ kind })}
        size="md"
        ariaLabel={words.aria}
      />
      <div className="site-rule">
        {rule.kind === 'timed' && (
          <SegmentedControl
            options={asOptions(words.timed)}
            value={String(rule.minutes)}
            onChange={(minutes) => pick({ minutes: Number(minutes) })}
            size="md"
            ariaLabel={words.timedAria}
          />
        )}
        {rule.kind === 'until' && (
          <SegmentedDateTime
            mode="datetime"
            date={rule.date}
            time={rule.time}
            onDateChange={(date) => pick({ date })}
            onTimeChange={(time) => pick({ time })}
            ariaLabel={words.untilAria}
          />
        )}
        {rule.kind === 'daily' && (
          <SegmentedControl
            options={asOptions(withOwn(words.daily, rule.limit))}
            value={String(rule.limit)}
            onChange={(limit) => pick({ limit: Number(limit) })}
            size="md"
            ariaLabel={words.dailyAria}
          />
        )}
        <p className={past ? 'settings-row__error' : 'settings-intro'} aria-live="polite">
          {says}
          {limitUnder && !past && end !== null && `. ${words.thenLimit(fmtDuration(limitUnder * 60_000))}`}
        </p>
      </div>
    </>
  );
}

/**
 * @param {object} props
 *   site     the entry to change, or null to add
 *   blocked  the addresses that are on the list
 *   onDone   (refused: string[]) => void; saved. `refused` are the sites that a
 *            locked list kept as they were
 */
export function SiteDialog({ site = null, blocked = [], onDone, onClose }) {
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState([]);
  const [wrong, setWrong] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [first] = useState(() => (site ? ruleOf(site, now) : newRule(now)));
  const [rule, setRule] = useState(first);
  const [busy, setBusy] = useState(false);

  const read = readSites(typed);
  const chosen = site ? [site.domain] : [...new Set([...picked, ...read.sites])];
  const end = endOf(rule, now);
  const past = end !== null && !(end > now);
  const changed = JSON.stringify(rule) !== JSON.stringify(first);

  const change = (next) => {
    setRule(next);
    setNow(Date.now());
  };
  const type = (value) => {
    // A space or a comma ends an address, so it can join the picked ones.
    const done = /[\s,]$/.test(value) ? readSites(value) : null;
    setWrong(done?.wrong ?? null);
    if (!done?.sites.length || done.wrong) return setTyped(value);
    setPicked([...new Set([...picked, ...done.sites])]);
    return setTyped('');
  };
  const save = async () => {
    // Saving a limit again would start its 24 hours over.
    if (site && !changed) return onClose();
    const at = Date.now();
    setNow(at);
    if (end !== null && end <= at && rule.kind === 'until') return undefined;
    setBusy(true);
    const refused = [];
    for (const domain of chosen) {
      if (!(await applyRule(domain, rule, at))) refused.push(domain);
    }
    return onDone(refused);
  };

  const howLong = {
    id: 'rule',
    label: words.label,
    hint: site ? undefined : add.chosen(chosen[0], chosen.length - 1),
    valid: !past,
    content: (
      <RulePicker rule={rule} onChange={change} end={end} past={past} limitUnder={site?.dailyLimitMinutes} />
    ),
  };
  const which = {
    id: 'sites',
    label: add.label,
    hint: add.hint,
    valid: chosen.length > 0 && !read.wrong,
    content: (
      <SitePicker
        typed={typed}
        onTyped={type}
        picked={picked}
        onPicked={setPicked}
        blocked={blocked}
        wrong={wrong}
      />
    ),
  };

  return (
    <StepDialog
      icon={icon}
      title={site ? site.domain : add.title}
      subtitle={site ? words.editHint : undefined}
      ariaLabel={site ? text.edit.aria(site.domain) : add.title}
      steps={site ? [howLong] : [which, howLong]}
      submit={site ? BUTTONS.save : words.save[rule.kind]}
      onSubmit={save}
      dirty={changed || typed.trim() !== '' || picked.length > 0}
      busy={busy}
      onClose={onClose}
    />
  );
}
