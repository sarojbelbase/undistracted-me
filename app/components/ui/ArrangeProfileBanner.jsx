/**
 * ArrangeProfileBanner (P2-04): the arrange-mode notice shown while a
 * non-Default profile is active. Explains that layout edits apply to the
 * current profile only, and offers an "Apply to all profiles" action that
 * copies the current profile layout to every other profile via the shared
 * `ConfirmButton` primitive.
 *
 * Self-contained like `ProfileChip`: it reads the active profile and the
 * profiles store itself, so the caller only decides when to mount it.
 *
 * @since 4.10.0
 */
import { ConfirmButton } from "./ConfirmButton";
import { snackbar } from "./Snackbar";
import { useProfilesStore } from "../../profiles/useProfilesStore";
import { useActiveProfile } from "../../profiles/activeProfile";

export function ArrangeProfileBanner() {
  const profile = useActiveProfile();
  const applyLayoutToAllProfiles = useProfilesStore((s) => s.applyLayoutToAllProfiles);

  if (!profile || profile.isDefault) return null;

  const applyAll = () => {
    applyLayoutToAllProfiles(profile.widgets.layouts);
    snackbar("Layout applied to all profiles.");
  };

  return (
    <div className="absolute top-5 left-1/2 -translate-x-1/2 z-50">
      <div
        className="flex items-center gap-2 rounded-full pl-4 pr-2 py-2"
        style={{
          background: "var(--card-bg)",
          backdropFilter: "var(--card-blur)",
          WebkitBackdropFilter: "var(--card-blur)",
          border: "var(--card-border-width, 1px) solid var(--card-border)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <span
          className="whitespace-nowrap"
          style={{ fontSize: "0.8125rem", fontWeight: 500, color: "var(--w-ink-2)" }}
        >
          Arranging <strong style={{ fontWeight: 700, color: "var(--w-ink-1)" }}>{profile.name}</strong>
          .{" "}
          <span className="hidden sm:inline">Changes apply to this profile only.</span>
        </span>
        <span
          aria-hidden="true"
          className="hidden sm:inline-block w-px h-3.5 shrink-0"
          style={{ background: "var(--card-border)" }}
        />
        <ConfirmButton
          onConfirm={applyAll}
          label="Apply to all profiles"
          className="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"
          style={{
            color: "var(--w-accent)",
            background: "color-mix(in srgb, var(--w-accent) 12%, transparent)",
          }}
        >
          Apply to all profiles
        </ConfirmButton>
      </div>
    </div>
  );
}
