/**
 * ActionParams: the per-type parameter editors for one routine action.
 *
 * Moved out of RoutineEditor's old ActionEditor (5.1.0 R-05). The action card
 * chrome (tile, label, reorder, remove) lives in ActionList.jsx; this renders
 * only the expanded parameter fields. It also owns `defaultActionParams`, the
 * shared factory for a freshly added action.
 *
 * @since 5.1.0
 */

import { Select } from '../../ui/Select';
import { Input } from '../../ui/Input';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { TintedChip } from '../../ui/TintedChip';
import { ROUTINE_FOCUS_KEYS } from '../../../profiles/routines';
import { ACCENT_COLORS } from '../../../theme';
import { CARD_STYLES } from '../../../theme/profiles';
import { WIDGET_REGISTRY } from '../../../widgets';
import { FOCUS_KEY_LABELS } from './labels';
import { RunFlowParams } from '../flows/RunFlowParams';
import { Textarea } from '../../ui/Textarea';

const MODE_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Auto' },
];

/** Sensible empty params for a freshly-added action of the given type. */
export function defaultActionParams(type, profiles) {
  const firstProfileId = profiles?.[0]?.id ?? '';
  switch (type) {
    case 'activateProfile':
      return { profileId: firstProfileId };
    case 'setWidgetVisibility':
      return { instanceIds: [], show: true };
    case 'applyLayout':
      return { fromProfileId: firstProfileId };
    case 'setTheme':
      return { accent: '', mode: '', cardStyle: '' };
    case 'notify':
      return { title: '', body: '' };
    case 'toggleFocusSetting':
      return { key: 'searchBar', value: true };
    case 'fetchJson':
    case 'embedUrl':
      return { url: '' };
    case 'openTab':
      return { url: '' };
    case 'openTabGroup':
      return { urls: [], title: '' };
    case 'runFlow':
      return { flowId: '' };
    default:
      return {};
  }
}

export function ActionParams({ action, profiles, instances, trigger, onParamChange, onRecordOne }) {
  const params = action.params ?? {};
  const profileOptions = profiles.map((p) => ({ value: p.id, label: p.name }));

  return (
    <div className="rt-action__params">
      {action.type === 'runFlow' && (
        <RunFlowParams
          action={action}
          trigger={trigger}
          onParamChange={onParamChange}
          onRecordOne={onRecordOne}
        />
      )}

      {action.type === 'activateProfile' && (
        <Select
          ariaLabel="Profile to activate"
          placeholder="Choose a profile"
          options={profileOptions}
          value={params.profileId}
          onChange={(v) => onParamChange('profileId', v)}
        />
      )}

      {action.type === 'applyLayout' && (
        <Select
          ariaLabel="Profile layout source"
          placeholder="Choose a profile"
          options={profileOptions}
          value={params.fromProfileId}
          onChange={(v) => onParamChange('fromProfileId', v)}
        />
      )}

      {action.type === 'setWidgetVisibility' && (
        <>
          <SegmentedControl
            ariaLabel="Show or hide"
            inline
            options={[
              { label: 'Show', value: 'show' },
              { label: 'Hide', value: 'hide' },
            ]}
            value={params.show !== false ? 'show' : 'hide'}
            onChange={(v) => onParamChange('show', v === 'show')}
          />
          {instances.length === 0 ? (
            <span className="rt-ap__hint">No widgets added yet.</span>
          ) : (
            <div className="rt-ap__chips">
              {instances.map((inst) => {
                const selected = (params.instanceIds ?? []).includes(inst.id);
                const title =
                  WIDGET_REGISTRY.find((c) => c.type === inst.type)?.title ?? inst.type;
                return (
                  <TintedChip
                    key={inst.id}
                    size="sm"
                    className="rt-chip"
                    aria-pressed={selected}
                    onClick={() => {
                      const ids = params.instanceIds ?? [];
                      onParamChange(
                        'instanceIds',
                        selected ? ids.filter((id) => id !== inst.id) : [...ids, inst.id],
                      );
                    }}
                    style={
                      selected
                        ? undefined
                        : { background: 'color-mix(in srgb, var(--w-ink-6) 55%, transparent)', color: 'var(--w-ink-3)' }
                    }
                  >
                    {title}
                  </TintedChip>
                );
              })}
            </div>
          )}
        </>
      )}

      {action.type === 'setTheme' && (
        <div className="rt-ap__stack">
          <Select
            ariaLabel="Accent"
            placeholder="Accent (unchanged)"
            options={[
              { value: '', label: 'Accent: unchanged' },
              ...ACCENT_COLORS.map((c) => ({ value: c.name, label: c.name })),
            ]}
            value={params.accent ?? ''}
            onChange={(v) => onParamChange('accent', v)}
          />
          <Select
            ariaLabel="Mode"
            placeholder="Mode (unchanged)"
            options={[
              { value: '', label: 'Mode: unchanged' },
              ...MODE_OPTIONS,
            ]}
            value={params.mode ?? ''}
            onChange={(v) => onParamChange('mode', v)}
          />
          <Select
            ariaLabel="Card style"
            placeholder="Card style (unchanged)"
            options={[
              { value: '', label: 'Card style: unchanged' },
              ...CARD_STYLES.map((c) => ({ value: c.id, label: c.label })),
            ]}
            value={params.cardStyle ?? ''}
            onChange={(v) => onParamChange('cardStyle', v)}
          />
        </div>
      )}

      {action.type === 'notify' && (
        <div className="rt-ap__stack">
          <Input
            pill
            value={params.title ?? ''}
            placeholder="Notification title"
            aria-label="Notification title"
            onChange={(e) => onParamChange('title', e.target.value)}
          />
          <Input
            pill
            value={params.body ?? ''}
            placeholder="Notification body"
            aria-label="Notification body"
            onChange={(e) => onParamChange('body', e.target.value)}
          />
        </div>
      )}

      {action.type === 'toggleFocusSetting' && (
        <div className="rt-ap__row">
          <div className="rt-ap__grow">
            <Select
              ariaLabel="Focus setting"
              options={ROUTINE_FOCUS_KEYS.map((k) => ({ value: k, label: FOCUS_KEY_LABELS[k] }))}
              value={params.key}
              onChange={(v) => onParamChange('key', v)}
            />
          </div>
          <SegmentedControl
            ariaLabel="On or off"
            inline
            options={[
              { label: 'On', value: 'on' },
              { label: 'Off', value: 'off' },
            ]}
            value={params.value ? 'on' : 'off'}
            onChange={(v) => onParamChange('value', v === 'on')}
          />
        </div>
      )}

      {(action.type === 'fetchJson' || action.type === 'embedUrl') && (
        <Input
          pill
          value={params.url ?? ''}
          placeholder={action.type === 'fetchJson' ? 'https://…/data.json' : 'https://…'}
          aria-label="URL"
          onChange={(e) => onParamChange('url', e.target.value)}
        />
      )}

      {action.type === 'openTab' && (
        <Input
          pill
          value={params.url ?? ''}
          placeholder="https://…"
          aria-label="URL"
          onChange={(e) => onParamChange('url', e.target.value)}
        />
      )}

      {action.type === 'openTabGroup' && (
        <div className="rt-ap__stack">
          <Textarea
            className="rt-ap__textarea"
            value={(params.urls ?? []).join('\n')}
            placeholder={'One URL per line\ne.g. https://…'}
            aria-label="URLs"
            rows={4}
            onChange={(e) =>
              onParamChange(
                'urls',
                e.target.value
                  .split('\n')
                  .map((line) => line.trim())
                  .filter(Boolean),
              )
            }
          />
          <Input
            pill
            value={params.title ?? ''}
            placeholder="Group title (optional)"
            aria-label="Group title"
            onChange={(e) => onParamChange('title', e.target.value)}
          />
        </div>
      )}
    </div>
  );
}
