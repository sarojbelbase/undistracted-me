/**
 * TriggerPicker: the six routine trigger types as a 3-by-2 tile grid.
 *
 * Each tile shows the trigger glyph (14px), its label (11px/600) and a one-line
 * hint (10px). The selected tile carries `aria-pressed`; switching type keeps
 * the existing reset behavior handled by the caller's `onChange`.
 *
 * @since 5.1.0
 */

import { ROUTINE_TRIGGER_TYPES } from '../../../profiles/routines';
import { TRIGGER_META } from './labels';
import { Button } from '../../ui/Button';

export function TriggerPicker({ value, onChange }) {
  return (
    <div className="rt-trigger-grid" role="group" aria-label="Trigger">
      {ROUTINE_TRIGGER_TYPES.map((type) => {
        const meta = TRIGGER_META[type];
        const Glyph = meta.Icon;
        const selected = value === type;
        return (
          <Button variant="bare"
            key={type}
            type="button"
            className={`rt-trigger${selected ? ' rt-trigger--selected' : ''}`}
            aria-pressed={selected}
            onClick={() => onChange(type)}
          >
            <span className="rt-trigger__icon" aria-hidden="true">
              <Glyph size={14} />
            </span>
            <span className="rt-trigger__label">{meta.label}</span>
            <span className="rt-trigger__hint">{meta.hint}</span>
          </Button>
        );
      })}
    </div>
  );
}
