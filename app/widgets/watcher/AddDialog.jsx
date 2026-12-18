import { useState } from "react";
import { WatcherIcon } from '../../assets/svg/WatcherIcon';
import { Modal } from "../../components/ui/Modal";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { OptionalField } from "../../components/ui/OptionalField";
import { AddDialogHeader } from "../../components/ui/AddDialogHeader";
import { INTERVAL_OPTIONS, DEFAULT_INTERVAL } from "./constants";
import { addWatch, flush } from "./watcherStore";

/** Adds a scheme when the user typed a bare host like "example.com/item". */
function normalizeUrl(raw) {
  const value = (raw || "").trim();
  if (!value) return "";
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value) ? value : `https://${value}`;
}

/**
 * AddDialog: the "Watch a page" dialog. Saves the watch, persists it before the
 * service worker can read it, then best-effort asks for an immediate check so
 * the first snippet appears without waiting for the next interval.
 */
export const AddDialog = ({ onClose, initialDraft = null }) => {
  const [url, setUrl] = useState(initialDraft?.url || "");
  const [title, setTitle] = useState(initialDraft?.title || "");
  const [selector, setSelector] = useState(initialDraft?.selector || "");
  const [regex, setRegex] = useState("");
  const [interval, setIntervalValue] = useState(DEFAULT_INTERVAL);
  const [saving, setSaving] = useState(false);

  const canSave = url.trim().length > 0 && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const watch = addWatch({
      url: normalizeUrl(url),
      title: title.trim() || undefined,
      selector: selector.trim() || "",
      regex: regex.trim() || "",
      interval,
    });
    await flush();

    if (typeof chrome !== "undefined" && chrome.runtime?.id) {
      try {
        const pending = chrome.runtime.sendMessage({ type: "WATCHER_CHECK_NOW", id: watch.id });
        if (pending && typeof pending.catch === "function") pending.catch(() => {});
      } catch {
        // No receiver (e.g. the web preview): the interval check will catch up.
      }
    }

    onClose();
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      save();
    }
  };

  return (
    <Modal onClose={onClose} className="watcher-add-modal" ariaLabel="Watch a page">
      <AddDialogHeader
        icon={<WatcherIcon size={15} color="var(--w-accent-fg)" />}
        title="Watch a page"
        subtitle="Get notified when this page changes"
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
              spellCheck={false}
            />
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
              spellCheck={false}
            />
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
