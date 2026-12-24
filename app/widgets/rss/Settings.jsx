import { useState } from "react";
import { Trash3Fill } from '../../icons';
import { Button } from "../../components/ui/Button";
import { Checkbox } from "../../components/ui/Checkbox";
import { DataTransfer } from "../../components/ui/DataTransfer";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { IconButton } from "../../components/ui/IconButton";
import { Input } from "../../components/ui/Input";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { SettingsRow, SettingsRows } from "../../components/ui/SettingsRow";
import { snackbar } from "../../components/ui/Snackbar";
import { DialogPages } from '../../components/ui/StepDialog';
import { Toggle } from "../../components/ui/Toggle";
import { todayStr } from "../../utilities";
import { getDefaultName } from "../../utilities/favicon";
import { isOfflineError } from "../../utilities/online";
import { RSS_COPY } from "./copy";
import { downloadFile, generateOPML, generateSampleOPML, parseOPML } from "./opmlParser";
import { activeFeeds, addFeeds, feedAddresses } from "./sources";
import { fetchFeed, PRESET_CATEGORIES, PRESET_FEEDS } from "./utils";

const COPY = RSS_COPY.own;

/** Find the feed behind a link and what it is called. Null when there is none. */
async function findFeed(addresses) {
  for (const url of addresses) {
    try {
      const { items } = await fetchFeed(url, url);
      if (items.length) return { label: items[0].source || getDefaultName(url), url };
    } catch (err) {
      if (isOfflineError(err)) throw err;
    }
  }
  return null;
}

/** Paste a link, get its feed. */
function AddLink({ own, onAdd }) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const add = async () => {
    const addresses = feedAddresses(link);
    if (!addresses.length) return setError(COPY.wrong.link);
    if (own.some((f) => addresses.includes(f.url))) return setError(COPY.wrong.known);
    setBusy(true);
    setError("");
    try {
      const feed = await findFeed(addresses);
      if (feed) {
        onAdd(feed);
        setLink("");
      } else setError(COPY.wrong.none);
    } catch {
      setError(COPY.wrong.offline);
    }
    return setBusy(false);
  };

  return (
    <div className="step-field">
      <span className="w-label" id="rss-link">{COPY.link.label}</span>
      <span className="rss-add">
        <Input
          pill
          value={link}
          onChange={(e) => { setLink(e.target.value); setError(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={COPY.link.placeholder}
          aria-labelledby="rss-link"
          aria-invalid={Boolean(error)}
          inputMode="url"
          spellCheck={false}
        />
        <Button variant="secondary" onClick={add} disabled={busy || !link.trim()}>{busy ? COPY.link.busy : COPY.link.add}</Button>
      </span>
      {error ? <p className="w-row-meta rss-wrong" role="alert">{error}</p> : null}
    </div>
  );
}

/** Your feeds: a switch and a way out for each. */
const OwnFeeds = ({ own, onChange }) => {
  const remove = (feed) => {
    onChange(own.filter((f) => f !== feed));
    snackbar(COPY.removed(feed.label), { action: COPY.undo, onAction: () => onChange(own) });
  };
  if (!own.length) return <p className="w-row-meta rss-own__none">{COPY.empty}</p>;
  return (
    <ul className="rss-own" aria-label={COPY.list}>
      {own.map((feed) => (
        <li key={feed.url} title={feed.url}>
          <FaviconIcon url={feed.url} size={16} />
          <span className="w-row-title">{feed.label}</span>
          <Toggle
            checked={feed.active}
            onChange={(active) => onChange(own.map((f) => (f === feed ? { ...f, active } : f)))}
            ariaLabel={COPY.show(feed.label)}
          />
          <IconButton size="sm" label={COPY.remove(feed.label)} onClick={() => remove(feed)}><Trash3Fill size={12} /></IconButton>
        </li>
      ))}
    </ul>
  );
};

/**
 * News Feed's settings: the ready-made sources by topic with the layout under
 * them, then your own feeds.
 *
 * Props:
 *   sources  - { presets, own } from readSources
 *   onChange - (sources) => void
 *   viewMode, onChangeViewMode
 */
export const Settings = ({ sources, onChange, viewMode, onChangeViewMode }) => {
  const { presets, own } = sources;
  const [importError, setImportError] = useState("");

  const togglePreset = (id) =>
    onChange({ own, presets: presets.includes(id) ? presets.filter((x) => x !== id) : [...presets, id] });
  const setOwn = (next) => onChange({ presets, own: next });

  const importFile = async (file) => {
    let result;
    try {
      result = parseOPML(await file.text());
    } catch {
      result = { feeds: [], error: "read" };
    }
    if (result.error) return setImportError(RSS_COPY.error[result.error]);
    const next = addFeeds(own, result.feeds);
    if (!next.added) return setImportError(RSS_COPY.error.known);
    setImportError("");
    setOwn(next.own);
    return snackbar(COPY.imported(next.added, next.on), { action: COPY.undo, onAction: () => setOwn(own) });
  };

  const steps = [
    {
      id: "sources",
      label: RSS_COPY.steps.sources.label,
      hint: RSS_COPY.steps.sources.hint(activeFeeds(sources).length),
      content: (
        <>
          <div className="rss-topics">
            {PRESET_CATEGORIES.map((topic) => (
              <fieldset key={topic.id} className="rss-topic">
                <legend className="w-label">{topic.label}</legend>
                {PRESET_FEEDS.filter((f) => f.category === topic.id).map((feed) => (
                  <label key={feed.id} className="rss-topic__feed w-row-title">
                    <Checkbox size={14} checked={presets.includes(feed.id)} onChange={() => togglePreset(feed.id)} />
                    {feed.label}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          <SettingsRows>
            <SettingsRow label={RSS_COPY.layout.label} description={RSS_COPY.layout.description}>
              <SegmentedControl
                inline
                size="sm"
                ariaLabel={RSS_COPY.layout.label}
                options={RSS_COPY.layout.options}
                value={viewMode}
                onChange={onChangeViewMode}
              />
            </SettingsRow>
          </SettingsRows>
        </>
      ),
    },
    {
      id: "own",
      ...RSS_COPY.steps.own,
      content: (
        <>
          <AddLink own={own} onAdd={(feed) => { setOwn([...own, { ...feed, active: true }]); snackbar(COPY.added(feed.label)); }} />
          <OwnFeeds own={own} onChange={setOwn} />
          <DataTransfer
            importLabel={RSS_COPY.data.import}
            exportLabel={RSS_COPY.data.export}
            accept=".opml,.xml,text/xml,application/xml"
            onImport={importFile}
            onExport={() => downloadFile(generateOPML(activeFeeds(sources)), `rss_feeds_${todayStr()}.opml`)}
            importError={importError}
            sampleLabel={own.length ? undefined : RSS_COPY.data.example}
            onSample={() => downloadFile(generateSampleOPML(), "sample_feeds.opml")}
          />
        </>
      ),
    },
  ];

  return <DialogPages steps={steps} />;
};
