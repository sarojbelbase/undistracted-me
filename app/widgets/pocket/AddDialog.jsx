import { useState } from "react";
import { PocketIcon } from "../../assets/svg/PocketIcon";
import { Select } from "../../components/ui/Select";
import { StepDialog } from "../../components/ui/StepDialog";
import { Textarea } from '../../components/ui/Textarea';
import { CHAR_COUNTER_THRESHOLD, MAX_TEXT_LENGTH } from "./constants";
import { POCKET_COPY } from "./copy";
import { saveText } from "./save";
import { folderOptions, liveFolders } from "./selectors";
import { usePocket } from "./usePocket";
import { classifyKind } from "./utils";

const COPY = POCKET_COPY.dialog;

/**
 * AddDialog: "Save to Pocket", from the add button or a paste. Pocket sees by
 * itself if it is a link, a text or code; the menu of a save changes that. The
 * folder is only asked when there are folders.
 */
export function AddDialog({ initialText = "", onClose }) {
  const { folders, meta } = usePocket();
  const prefs = meta?.prefs || {};
  const [text, setText] = useState(initialText);
  const [folderId, setFolderId] = useState(prefs.defaultFolderId || "");
  const ready = text.trim() !== "";
  const hasFolders = liveFolders(folders).length > 0;

  const save = () => {
    saveText(text, { folderId: folderId || null, skipDuplicates: prefs.skipDuplicates !== false });
    onClose();
  };

  return (
    <StepDialog
      icon={<PocketIcon size={15} color="var(--w-accent-fg)" />}
      title={COPY.title}
      subtitle={initialText.trim() ? COPY.pasted : COPY.subtitle}
      submit={COPY.submit}
      onSubmit={save}
      valid={ready}
      dirty={text !== initialText}
      onClose={onClose}
    >
      <label className="step-field">
        <span className="step-field__top">
          <span className="w-label">{COPY.text.label}</span>
          <span className="w-row-meta">
            {text.length > CHAR_COUNTER_THRESHOLD ? COPY.counter(text.length, MAX_TEXT_LENGTH) : ready ? COPY.kind[classifyKind(text, {})] : ""}
          </span>
        </span>
        <Textarea
          autoFocus
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && ready) {
              e.preventDefault();
              save();
            }
          }}
          placeholder={COPY.text.placeholder}
          aria-label={COPY.text.label}
          className="step-field__area"
        />
      </label>
      {hasFolders ? (
        <div className="step-field">
          <span className="w-label">{COPY.folder.label}</span>
          <Select value={folderId} onChange={setFolderId} ariaLabel={COPY.folder.label} options={folderOptions(folders, COPY.folder.none)} />
        </div>
      ) : null}
    </StepDialog>
  );
}
