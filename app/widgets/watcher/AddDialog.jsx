import { useState } from "react";
import { WatcherIcon } from '../../assets/svg/WatcherIcon';
import { Modal } from "../../components/ui/Modal";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { OptionalField } from "../../components/ui/OptionalField";
import { AddDialogHeader } from "../../components/ui/AddDialogHeader";
import { INTERVAL_OPTIONS, DEFAULT_INTERVAL } from "./constants";
import { hostFromUrl } from "./utils";
import { addWatch, updateWatch, flush } from "./watcherStore";
import { checkPartWatches } from "../../utilities/watcherPage";

/** Adds a scheme when the user typed a bare host like "example.com/item". */
function normalizeUrl(raw) {
  const value = (raw || "").trim();
  if (!value) return "";
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value) ? value : `https://${value}`;
}

/** Returns an error message when a regex or CSS selector would never work. */
export function patternErrors(selector, regex) {
  const errors = { selector: "", regex: "" };
  if (selector.trim()) {
    try {
      document.createDocumentFragment().querySelector(selector.trim());
    } catch {
      errors.selector = "That isn't a valid CSS selector.";
    }
  }
  if (regex.trim()) {
    try {
      new RegExp(regex.trim());
    } catch {
      errors.regex = "That isn't a valid regular expression.";
    }
  }
  return errors;
}

/**
 * AddDialog: the "Watch a page" dialog. Saves the watch, persists it before the
 * service worker can read it, then best-effort asks for an immediate check so
 * the first snippet appears without waiting for the next interval. With
 * `editing` (an existing watch) it edits that watch in place instead.
 */
export const AddDialog = ({ onClose, initialDraft = null, editing = null }) => {
  const seed = editing || initialDraft;
  const [url, setUrl] = useState(seed?.url || "");
  const [title, setTitle] = useState(seed?.title || "");
  const [selector, setSelector] = useState(seed?.selector || "");
  const [regex, setRegex] = useState(editing?.regex || "");
  const [interval, setIntervalValue] = useState(editing?.interval || DEFAULT_INTERVAL);
  const [saving, setSaving] = useState(false);

  const errors = patternErrors(selector, regex);
  const canSave = url.trim().length > 0 && !saving && !errors.selector && !errors.regex;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const fields = {
      url: normalizeUrl(url),
      selector: selector.trim(),
      regex: regex.trim(),
      interval,
    };
    let watch;
    if (editing) {
      const target = fields.url !== editing.url || fields.selector !== (editing.selector || "") || fields.regex !== (editing.regex || "");
      const patch = { ...fields, title: title.trim() || hostFromUrl(fields.url) };
      // A new target makes the old reading meaningless: start it over.
      if (target) Object.assign(patch, { signature: null, value: null, prevValue: null, newChange: false, lastCheckedAt: null, lastChangedAt: null, status: "idle", error: null });
      updateWatch(editing.id, patch);
      watch = editing;
    } else {
      watch = addWatch({ ...fields, title: title.trim() || undefined });
    }
    await flush();

    if (typeof chrome !== "undefined" && chrome.runtime?.id) {
      try {
        const pending = chrome.runtime.sendMessage({ type: "WATCHER_CHECK_NOW", id: watch.id });
        if (pending && typeof pending.catch === "function") pending.catch(() => {});
      } catch {
        // No receiver (e.g. the web preview): the interval check will catch up.
      }
      if (fields.selector) checkPartWatches(watch.id).catch(() => {});
    }

    onClose();
  };

  const onKeyDown = (e) => {
    const inInput = e.target?.tagName === "INPUT";
    if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229 && (e.metaKey || e.ctrlKey || inInput)) {
      e.preventDefault();
      save();
    }
  };

  return (
    <Modal onClose={onClose} className="watcher-add-modal" ariaLabel="Watch a page">
      <AddDialogHeader
        icon={<WatcherIcon size={15} color="var(--w-accent-fg)" />}
        title={editing ? "Edit watch" : "Watch a page"}
        subtitle={editing ? "Change what is watched" : "Get notified when this page changes"}
        onClose={onClose}
      />

      <div className="watcher-add__body" onKeyDown={onKeyDown}>
        <div className="flex flex-col gap-1.5">
          <span className="w-label" style={{ color: "var(--w-ink-3)" }}>Page URL</span>
          <Input
            pill
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/item"
            aria-label="Page URL"
            inputMode="url"
          />
        </div>

        <OptionalField label="Add name" hasValue={!!title}>
          <div className="flex flex-col gap-1.5">
            <span className="w-label" style={{ color: "var(--w-ink-3)" }}>Name</span>
            <Input
              pill
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Leave blank to use the page title"
              aria-label="Name"
            />
          </div>
        </OptionalField>

        <OptionalField label="Add CSS selector" hasValue={!!selector || !!initialDraft?.snippet}>
          <div className="flex flex-col gap-1.5">
            <span className="w-label" style={{ color: "var(--w-ink-3)" }}>CSS selector</span>
            <Input
              pill
              value={selector}
              onChange={(e) => setSelector(e.target.value)}
              placeholder=".price"
              aria-label="CSS selector"
              aria-invalid={!!errors.selector}
              spellCheck={false}
            />
            {errors.selector ? (
              <span className="w-caption" role="alert" style={{ color: "var(--w-danger)" }}>{errors.selector}</span>
            ) : null}
            <span className="w-caption" style={{ color: "var(--w-ink-5)" }}>
              Target one element to watch just that part.
            </span>
            {initialDraft?.snippet ? (
              <span className="w-caption" style={{ color: "var(--w-ink-4)" }}>
                Captured: {initialDraft.snippet.length > 120 ? `${initialDraft.snippet.slice(0, 120)}…` : initialDraft.snippet}
              </span>
            ) : null}
          </div>
        </OptionalField>

        <OptionalField label="Add regex" hasValue={!!regex}>
          <div className="flex flex-col gap-1.5">
            <span className="w-label" style={{ color: "var(--w-ink-3)" }}>Regex</span>
            <Input
              pill
              value={regex}
              onChange={(e) => setRegex(e.target.value)}
              placeholder="\$[\d,]+\.\d{2}"
              aria-label="Regex"
              aria-invalid={!!errors.regex}
              spellCheck={false}
            />
            {errors.regex ? (
              <span className="w-caption" role="alert" style={{ color: "var(--w-danger)" }}>{errors.regex}</span>
            ) : null}
            <span className="w-caption" style={{ color: "var(--w-ink-5)" }}>
              Extract just the value to watch, like a price. Only its changes alert you.
            </span>
          </div>
        </OptionalField>

        <div className="flex flex-col gap-1.5">
          <span className="w-label" style={{ color: "var(--w-ink-3)" }}>Check every</span>
          <Select
            value={interval}
            onChange={setIntervalValue}
            ariaLabel="Check every"
            options={INTERVAL_OPTIONS}
          />
        </div>
      </div>

      <div className="watcher-add__footer">
        <Button variant="ghost" size="md" onClick={onClose} className="flex-1">
          Cancel
        </Button>
        <Button variant="primary" size="md" className="flex-1" disabled={!canSave} onClick={save}>
          Save
        </Button>
      </div>
    </Modal>
  );
};
