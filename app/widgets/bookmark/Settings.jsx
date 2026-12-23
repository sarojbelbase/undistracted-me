import { useState } from "react";
import { Input } from "../../components/ui/Input";
import { TooltipBtn } from "../../components/ui/TooltipBtn";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { RefreshIcon } from "../../assets/svg/RefreshIcon";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { faviconCache, getHostname } from "../../utilities/favicon";
import { shorthandFromUrl } from "../../utilities/index";
import { normalizeUrl } from "./utils";
import { Button } from '../../components/ui/Button';
import { BOOKMARK_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

export const ICON_MODE_OPTIONS = copy.icon.options;

export const BookmarkSettings = ({
  url,
  name,
  iconMode: initialIconMode = "favicon",
  onSave,
  submitLabel,
}) => {
  const stripProtocol = (u) => (u || "").replace(/^https?:\/\//, "");
  const isEditing = Boolean(url && url !== "https://");

  const [path, setPath] = useState(() => stripProtocol(url));
  const [localName, setLocalName] = useState(name || "");
  const [iconMode, setIconMode] = useState(initialIconMode);
  const [previewKey, setPreviewKey] = useState(0);

  const fullUrl = path.trim() ? `https://${path.trim()}` : "";
  const derivedName = path.trim() ? shorthandFromUrl(fullUrl) : "";
  const previewHostname = fullUrl ? getHostname(fullUrl) : "";

  const handleBlur = () => {
    if (!localName.trim() && path.trim()) {
      try {
        setLocalName(shorthandFromUrl(fullUrl));
      } catch { }
    }
  };

  const handleRefresh = () => {
    if (previewHostname) faviconCache.delete(previewHostname);
    setPreviewKey((k) => k + 1);
  };

  const canSave = Boolean(path.trim());

  const handleSave = () => {
    if (!canSave) return;
    const u = normalizeUrl(fullUrl);
    const n = localName.trim() || shorthandFromUrl(u);
    onSave(u, n, iconMode);
  };

  return (
    <DialogBody>
      {/* Live icon preview */}
      {fullUrl && (
        <div className="bm-settings-preview">
          <div className="bm-settings-preview__icon">
            <FaviconIcon
              key={`preview-${fullUrl}-${iconMode}-${previewKey}`}
              url={fullUrl}
              size={36}
              iconMode={iconMode}
            />
          </div>
          <div className="bm-settings-preview__info">
            <div className="bm-settings-preview__name">
              {localName || derivedName || previewHostname}
            </div>
            <div className="bm-settings-preview__hostname">
              {previewHostname}
            </div>
          </div>
          <TooltipBtn
            type="button"
            onClick={handleRefresh}
            className="bm-refresh-btn"
            tooltip={copy.icon.refresh}
          >
            <RefreshIcon />
          </TooltipBtn>
        </div>
      )}

      {/* Icon style */}
      <SegmentedControl
        label={copy.icon.label}
        options={ICON_MODE_OPTIONS}
        value={iconMode}
        onChange={setIconMode}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="bm-url" className="w-label">
          {copy.link.label}
        </label>
        <Input pill
          id="bm-url"
          name="bm-url"
          autoFocus
          prefix="https://"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
          placeholder={copy.link.placeholder}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="bm-name" className="w-label">
          {copy.name.label}
        </label>
        <Input pill
          id="bm-name"
          name="bm-name"
          placeholder={derivedName || copy.name.placeholder}
          value={localName}
          onChange={(e) => setLocalName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
        />
      </div>

      <Button variant="bare"
        onClick={handleSave}
        disabled={!canSave}
        className="bm-save-btn"
      >
        {submitLabel ?? (isEditing ? copy.save.edit : copy.save.add)}
      </Button>
    </DialogBody>
  );
};
