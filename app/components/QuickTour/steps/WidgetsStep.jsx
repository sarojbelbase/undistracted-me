/**
 * Step 3, Widgets: choose what goes on the canvas. Committed on Finish.
 *
 * The old tour said "17 Widgets" (the registry has 18) and listed none of them.
 * This step is built from WIDGET_REGISTRY itself, so the count, the names, the
 * icons and the categories can never drift from the product again, and it hides
 * what cannot run on the current platform exactly like the widget catalog does.
 *
 * Hick's law: 18 choices is a lot, so there are two ways in.
 *   - Starter sets (Minimal, Student, Builder, Daily): one tap, sensible default.
 *   - The full grid, grouped into the catalog's own four categories (Miller).
 * Selections start from what is already on the canvas, never from empty.
 *
 * A soft nudge appears past ten widgets. It informs; it never blocks.
 *
 * Requires PillButton to forward rest props (aria-pressed, title).
 */
import { useMemo } from 'react';
import { PillButton } from '../../ui/PillButton';
import { resolveWidgetIcon } from '../../../widgets/widgetIcons';
import { WidgetPreview } from '../../../widgets/catalog/WidgetPreview';
import { WIDGET_CATEGORIES, WIDGET_PACKS, getTourWidgets } from '../tourModel';
import { StepHeader } from '../StepHeader';
import { Button } from '../../ui/Button';

const SOFT_LIMIT = 10;
const CANVAS_TILES = 4;

/**
 * Your canvas, drawn small: the widgets you have picked, at their real shape (the
 * same sketches the catalog uses). A tile pops in when you pick a widget, so the
 * choice has a visible result. Past four it says how many more.
 */
function MiniCanvas({ widgets, selected }) {
  const chosen = widgets.filter((w) => selected.has(w.type));
  const shown = chosen.slice(0, CANVAS_TILES);
  const extra = chosen.length - shown.length;
  return (
    <div className="qt2-canvas" aria-hidden="true">
      {chosen.length === 0 ? (
        <span className="qt2-canvas__empty">Pick a widget to see it here</span>
      ) : (
        shown.map((w) => (
          <div key={w.type} className="qt2-canvas__tile" style={{ '--r': w.w / w.h }}>
            <WidgetPreview type={w.type} w={w.w} h={w.h} />
          </div>
        ))
      )}
      {extra > 0 && <span className="qt2-canvas__more">+{extra}</span>}
    </div>
  );
}

export function WidgetsStep({ selected, dispatch }) {
  const widgets = useMemo(getTourWidgets, []);
  const available = useMemo(() => new Set(widgets.map((w) => w.type)), [widgets]);

  const packTypes = (pack) => pack.types.filter((t) => available.has(t));
  const isPack = (pack) => {
    const types = packTypes(pack);
    return types.length === selected.size && types.every((t) => selected.has(t));
  };

  return (
    <div className="qt2-step">
      <StepHeader
        title="Choose your widgets"
        subtitle="Start small. You can add, remove and rearrange them any time."
      />

      <MiniCanvas widgets={widgets} selected={selected} />

      <div className="qt2-packs" role="group" aria-label="Starter sets">
        {WIDGET_PACKS.map((pack) => (
          <PillButton
            key={pack.id}
            active={isPack(pack)}
            aria-pressed={isPack(pack)}
            onClick={() => dispatch({ type: 'applyPack', types: packTypes(pack) })}
          >
            {pack.label}
          </PillButton>
        ))}
        <Button variant="bare" type="button" className="qt2-link" onClick={() => dispatch({ type: 'clearWidgets' })}>
          Clear
        </Button>
        <span className="qt2-count" aria-live="polite">
          {selected.size} selected
        </span>
      </div>

      {WIDGET_CATEGORIES.map((category) => {
        const items = widgets.filter((w) => w.category === category.id);
        if (items.length === 0) return null;
        return (
          <section key={category.id} className="qt2-group" aria-label={category.label}>
            <h3 className="qt2-group__label">{category.label}</h3>
            <div className="qt2-chips">
              {items.map((w) => {
                const Icon = resolveWidgetIcon(w.icon);
                const on = selected.has(w.type);
                return (
                  <PillButton
                    key={w.type}
                    variant="chip"
                    active={on}
                    aria-pressed={on}
                    title={w.description}
                    className="qt2-chip"
                    onClick={() => dispatch({ type: 'toggleWidget', widget: w.type })}
                  >
                    <Icon size={13} aria-hidden="true" />
                    <span>{w.title}</span>
                  </PillButton>
                );
              })}
            </div>
          </section>
        );
      })}

      {selected.size > SOFT_LIMIT && (
        <p className="qt2-nudge" role="status">
          That is a lot for one screen. You can always trim later.
        </p>
      )}
    </div>
  );
}
