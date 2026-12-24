/**
 * Step 3, Widgets: what the canvas starts with. Committed on Finish.
 *
 * One question, asked the way Look and Date ask theirs: a preview, one control,
 * one line that says what you get. This step used to list every widget as a chip
 * (25 buttons), which made it the one step that outgrew the dialog, and it asked
 * people to judge widgets they had never seen by name alone. That belongs in the
 * Widgets dialog, so the subtitle says where to find it.
 *
 * Names, shapes and platform support come from WIDGET_REGISTRY, never from copy.
 */
import { WIDGET_PLACE } from '../../../constants/copy';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { WidgetPreview } from '../../../widgets/catalog/WidgetPreview';
import { CURRENT_SET, WIDGET_SETS, widgetsFor } from '../tourModel';
import { StepHeader } from '../StepHeader';

const SETS = WIDGET_SETS.map((s) => ({ label: s.label, value: s.id }));
const SETS_AND_YOURS = [{ label: 'Yours', value: CURRENT_SET }, ...SETS];

/** No set has more than this, so only a canvas somebody built shows "+3". */
const MAX_TILES = 6;

const inWords = (names) => [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' and ');

/**
 * Your canvas, drawn small, with the sketches the catalog uses. All tiles share
 * one scale, so a small set looks as calm here as it will on the new tab.
 */
const MiniCanvas = ({ set, widgets }) => (
  <div className="qt2-canvas" aria-hidden="true">
    <div key={set} className="qt2-canvas__row qt2-swap">
      {widgets.slice(0, MAX_TILES).map(({ type, w, h }, i) => (
        <div key={i} className="qt2-canvas__tile" style={{ '--w': w }}>
          <WidgetPreview type={type} w={w} h={h} />
        </div>
      ))}
      {widgets.length > MAX_TILES && <span className="qt2-canvas__more">+{widgets.length - MAX_TILES}</span>}
    </div>
  </div>
);

export function WidgetsStep({ selection, dispatch }) {
  const { startSet, widgetSet } = selection;
  const widgets = widgetsFor(selection);

  return (
    <div className="qt2-step qt2-step--fill">
      <StepHeader
        title="Choose your widgets"
        subtitle={`Start small. The rest wait in the ${WIDGET_PLACE}, top right.`}
      />

      <MiniCanvas set={widgetSet} widgets={widgets} />

      <div className="qt2-field">
        <SegmentedControl
          ariaLabel="Starter set"
          options={startSet === CURRENT_SET ? SETS_AND_YOURS : SETS}
          value={widgetSet}
          onChange={(set) => dispatch({ type: 'pickSet', set })}
          size="md"
        />
        <p className="qt2-sub" aria-live="polite">
          {widgetSet === CURRENT_SET ? 'Keeps your widgets as they are' : inWords(widgets.map((w) => w.title))}
        </p>
      </div>
    </div>
  );
}
