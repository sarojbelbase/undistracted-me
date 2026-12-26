import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useWidgetSettings } from "../widgets/useWidgetSettings";
import { WIDGET_SETTINGS_DEFAULTS } from "../constants/defaults.js";
import { STORAGE_KEYS } from "../constants/storageKeys";
import { useWidgetInstancesStore } from "../store/useWidgetInstancesStore";
import { countWords, splitNote, mergeNote, migrateNotes, makeNoteId } from "../utilities/noteText";

// ─── Migrate old string[] notes → { id, text, updatedAt }[] ─────────────────
// (splitNote / mergeNote / migrateNotes / makeNoteId come from noteText.js)
function resolveSettings(raw) {
  const { notes, idx } = readSettings(raw);
  // Another tab or sync may have removed notes since `idx` was saved.
  const last = Math.max(notes.length - 1, 0);
  return { notes, idx: Math.min(Math.max(Math.trunc(Number(idx)) || 0, 0), last) };
}

function readSettings(raw) {
  // `useWidgetSettings` merges the default `{ notes: [""], idx: 0 }` over the
  // stored value, so a legacy `{ text: "…" }` note arrives here as
  // `{ notes: [""], text: "…" }`. Prefer the legacy `text` string when the
  // notes array is empty/default, otherwise the user's note silently vanishes.
  const hasContent =
    Array.isArray(raw.notes) &&
    raw.notes.some((n) => (typeof n === "string" ? n : n?.text ?? "").trim() !== "");
  if (Array.isArray(raw.notes) && hasContent) {
    return { notes: migrateNotes(raw.notes), idx: raw.idx ?? 0 };
  }
  if (typeof raw.text === "string" && raw.text.trim() !== "") {
    return { notes: migrateNotes([raw.text]), idx: 0 };
  }
  return {
    notes: migrateNotes(Array.isArray(raw.notes) ? raw.notes : [""]),
    idx: raw.idx ?? 0,
  };
}

/** The notes of one widget as stored now, read straight from localStorage. */
function readStoredNotes(widgetId) {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.WIDGET_INSTANCES) || "null");
    const entry = raw?.state?.widgetSettings?.[widgetId];
    if (!entry || !Array.isArray(entry.notes)) return null;
    return resolveSettings(entry);
  } catch {
    return null;
  }
}

/**
 * Put typing that is not saved yet onto a list that changed meanwhile, by note.
 *
 * @param {Object[]} stored the list as it is stored now
 * @param {Object[]} typed the list on screen, with the unsaved typing
 * @param {Object[]} before the list the typing started from
 */
export function mergeTyping(stored, typed, before) {
  const byId = (list) => new Map(list.map((n) => [n.id, n]));
  const was = byId(before);
  const now = byId(stored);
  const mine = byId(typed.filter((n) => n.text !== was.get(n.id)?.text));
  const merged = stored.map((n) => mine.get(n.id) ?? n);
  for (const note of mine.values()) {
    const other = now.get(note.id);
    if (!other) merged.push(note); // removed elsewhere while you wrote in it
    else if (other.text !== was.get(note.id)?.text && other.text !== note.text) {
      merged.push({ ...other, id: makeNoteId() }); // both changed: keep both
    }
  }
  return merged;
}

/**
 * Shared notes state + handlers: single source of truth for both the Notes
 * widget and Note Mode. Both read/write the same per-widget settings slot
 * (`widgetId`), so a note edited in one surface appears in the other and syncs
 * identically.
 *
 * Note Mode passes the canonical `"notes"` id (the seeded default widget), so
 * it shares data with the default Notes widget and the notes sync engine.
 */
export function useNotesState(widgetId) {
  const [settings, updateSetting] = useWidgetSettings(widgetId, WIDGET_SETTINGS_DEFAULTS.notes);

  // Resolve + migrate exactly once (lazy initializer: runs once, not during
  // render) so makeNoteId() assigning stable ids to legacy string notes never
  // fires on a discarded render.
  const [init] = useState(() => resolveSettings(settings));
  const initNotes = init.notes;
  const initIdx = init.idx;
  const [localNotes, setLocalNotes] = useState(initNotes);
  const [localIdx, setLocalIdx] = useState(initIdx);
  const saveTimerRef = useRef(null);
  const pendingRef = useRef(null); // the typed list still waiting to be saved
  const savedRef = useRef(initNotes); // the list as last saved or received

  // Bumped on "Clear note" so the LexicalEditor (keyed by note id) remounts and
  // starts empty again: it reads its text only once, when it mounts.
  const [clearNonce, setClearNonce] = useState(0);

  /** Save the list now. Anything still waiting is older, so it is dropped. */
  const saveNotes = useCallback(
    (notes) => {
      clearTimeout(saveTimerRef.current);
      pendingRef.current = null;
      savedRef.current = notes;
      updateSetting("notes", notes);
    },
    [updateSetting],
  );

  // Persist the string→object migration once so localStorage holds stable ids.
  useEffect(() => {
    if (JSON.stringify(settings.notes) !== JSON.stringify(initNotes)) saveNotes(initNotes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Typing is saved after a pause. A closing tab, a removed widget or a sync
  // round that is about to run ('um:flush') cannot wait for it (a removed widget
  // keeps its settings, so Undo brings the text back).
  useEffect(() => {
    const flush = () => {
      if (pendingRef.current) saveNotes(pendingRef.current);
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("um:flush", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("um:flush", flush);
      flush();
    };
  }, [saveNotes]);

  const localNote = localNotes[localIdx] ?? { id: "", text: "", updatedAt: 0 };
  const localText = localNote.text;
  const total = localNotes.length;
  const { titleLine, bodyText } = splitNote(localText);
  const wordCount = useMemo(() => countWords(bodyText), [bodyText]);

  // ── Change handlers ──────────────────────────────────────────────────────────
  const persist = useCallback(
    (next) => {
      clearTimeout(saveTimerRef.current);
      pendingRef.current = next;
      saveTimerRef.current = setTimeout(() => saveNotes(pendingRef.current), 600);
    },
    [saveNotes],
  );

  // Latest-list mirror so the change handlers can read the current notes without
  // depending on `localNotes`: avoids recreating the LexicalEditor onChange
  // callbacks (and re-rendering the editor) on every keystroke.
  const localNotesRef = useRef(localNotes);
  const localIdxRef = useRef(localIdx);
  useEffect(() => {
    localNotesRef.current = localNotes;
    localIdxRef.current = localIdx;
  }, [localNotes, localIdx]);

  // Sync or another tab changed the notes in localStorage. Show them, keeping
  // the open note selected by its id. Nothing is saved again: the change is
  // already stored. Unsaved typing is kept on top and written on its schedule.
  useEffect(() => {
    const onNotesChanged = () => {
      const stored = readStoredNotes(widgetId);
      if (!stored?.notes.length) return;
      const notes = pendingRef.current
        ? mergeTyping(stored.notes, pendingRef.current, savedRef.current)
        : stored.notes;
      if (pendingRef.current) pendingRef.current = notes;
      savedRef.current = stored.notes;
      const shown = localNotesRef.current;
      if (JSON.stringify(shown) === JSON.stringify(notes)) return;

      const openIdx = localIdxRef.current;
      const openNote = shown[openIdx];
      let nextIdx = notes.findIndex((n) => n.id === openNote?.id);
      if (nextIdx === -1) nextIdx = Math.min(openIdx, notes.length - 1);
      const nextOpen = notes[nextIdx];
      // The editor is keyed by note id, so it only needs a remount when the
      // same note's text changed underneath it.
      const textChanged = openNote?.id === nextOpen.id && openNote.text !== nextOpen.text;

      localNotesRef.current = notes;
      localIdxRef.current = nextIdx;
      setLocalNotes(notes);
      setLocalIdx(nextIdx);
      if (textChanged) setClearNonce((n) => n + 1);
      // Refresh the settings store too, so a later write does not bring back
      // the older notes it still holds. Reading storage does not write it.
      useWidgetInstancesStore.persist.rehydrate();
    };
    window.addEventListener("um:notes_changed", onNotesChanged);
    return () => window.removeEventListener("um:notes_changed", onNotesChanged);
  }, [widgetId]);

  const handleTitleChange = useCallback(
    (e) => {
      const val = e.target.value.replace(/\s*\n\s*/g, " ");
      const notes = localNotesRef.current;
      const cur = notes[localIdx] ?? { id: "", text: "", updatedAt: 0 };
      const { bodyText: prevBody } = splitNote(cur.text);
      const newText = mergeNote(val, prevBody);
      const next = [...notes];
      next[localIdx] = { ...cur, text: newText, updatedAt: Date.now() };
      localNotesRef.current = next;
      setLocalNotes(next);
      persist(next);
    },
    [localIdx, persist],
  );

  // Called by LexicalEditor whenever the body markdown changes
  const handleBodyChange = useCallback(
    (md) => {
      const notes = localNotesRef.current;
      const cur = notes[localIdx] ?? { id: "", text: "", updatedAt: 0 };
      const { titleLine: prevTitle } = splitNote(cur.text);
      const newText = mergeNote(prevTitle, md);
      const next = [...notes];
      next[localIdx] = { ...cur, text: newText, updatedAt: Date.now() };
      localNotesRef.current = next;
      setLocalNotes(next);
      persist(next);
    },
    [localIdx, persist],
  );

  // Widget card textarea: preserves the title (first line), updates body only
  const handleWidgetTextChange = useCallback(
    (e) => {
      const val = e.target.value;
      const notes = localNotesRef.current;
      const cur = notes[localIdx] ?? { id: "", text: "", updatedAt: 0 };
      const { titleLine: prevTitle } = splitNote(cur.text);
      const newText = mergeNote(prevTitle, val);
      const next = [...notes];
      next[localIdx] = { ...cur, text: newText, updatedAt: Date.now() };
      localNotesRef.current = next;
      setLocalNotes(next);
      persist(next);
    },
    [localIdx, persist],
  );

  // ── Navigation ────────────────────────────────────────────────────────────────
  const jumpTo = useCallback(
    (n) => {
      setLocalIdx(n);
      updateSetting("idx", n);
    },
    [updateSetting],
  );

  const goPrev = useCallback(() => {
    if (localIdx > 0) jumpTo(localIdx - 1);
  }, [localIdx, jumpTo]);
  const goNext = useCallback(() => {
    if (localIdx < total - 1) jumpTo(localIdx + 1);
  }, [localIdx, total, jumpTo]);

  const addNote = useCallback(() => {
    const note = { id: makeNoteId(), text: "", updatedAt: Date.now() };
    const newNotes = [...localNotes, note];
    const newIdx = newNotes.length - 1;
    setLocalNotes(newNotes);
    setLocalIdx(newIdx);
    saveNotes(newNotes);
    updateSetting("idx", newIdx);
  }, [localNotes, saveNotes, updateSetting]);

  const deleteNote = useCallback(() => {
    const removed = localNotes[localIdx];
    if (total <= 1) {
      // "Clear note": empty the current note but keep its identity.
      const cleared = removed
        ? { ...removed, text: "", updatedAt: Date.now() }
        : { id: makeNoteId(), text: "", updatedAt: Date.now() };
      const next = [cleared];
      setLocalNotes(next);
      setLocalIdx(0);
      saveNotes(next);
      updateSetting("idx", 0);
      setClearNonce((n) => n + 1); // force editor remount so it re-syncs to empty
      return;
    }
    const newNotes = localNotes.filter((_, i) => i !== localIdx);
    const newIdx = Math.min(localIdx, newNotes.length - 1);
    setLocalNotes(newNotes);
    setLocalIdx(newIdx);
    saveNotes(newNotes);
    updateSetting("idx", newIdx);
  }, [localNotes, localIdx, total, saveNotes, updateSetting]);

  return {
    localNotes,
    localIdx,
    localNote,
    localText,
    total,
    titleLine,
    bodyText,
    wordCount,
    clearNonce,
    handleTitleChange,
    handleBodyChange,
    handleWidgetTextChange,
    jumpTo,
    goPrev,
    goNext,
    addNote,
    deleteNote,
    // Note Mode display settings (weather + clock + date): read from the same
    // per-widget settings slot so the Notes widget settings drive Note Mode.
    showClock: settings.showClock,
    showWeather: settings.showWeather,
    dateFormat: settings.dateFormat,
    updateSetting,
  };
}
