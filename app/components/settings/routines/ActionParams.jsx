/**
 * ActionParams: the fields of one routine action.
 *
 * Used inside the add form and inside an open action, so a type always asks the
 * same questions in the same order. Also owns `defaultActionParams`, what a
 * freshly picked action starts with.
 *
 * @since 5.1.0
 */
import { useId, useState } from 'react';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Select } from '../../ui/Select';
import { SettingsField } from '../../ui/SettingsSection';
import { Textarea } from '../../ui/Textarea';
import { ROUTINE_FOCUS_KEYS } from '../../../profiles/routines';
import { ACCENT_COLORS } from '../../../theme';
import { CARD_STYLES } from '../../../theme/profiles';
import { sanitizeUrl } from '../../../utilities/sanitize.js';
import { WIDGET_REGISTRY } from '../../../widgets';
import { RunFlowParams } from '../flows/RunFlowParams';
import { ROUTINES_COPY } from './copy';
import { FieldNote } from './FieldNote';

const COPY = ROUTINES_COPY.params;

const MODES = ['light', 'auto', 'dark']; // the order of Appearance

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

/** One web address. It is checked when the field is left, never while typing. */
function UrlField({ value, onChange, note }) {
  const noteId = useId();
  const [checked, setChecked] = useState(false);
  const invalid = checked && value.trim() !== '' && !sanitizeUrl(value);

  return (
    <SettingsField label={COPY.url.label}>
      <Input
        pill
        type="url"
        value={value}
        placeholder={COPY.url.placeholder}
        aria-label={COPY.url.label}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid || note ? noteId : undefined}
        onChange={(e) => {
          setChecked(false);
          onChange(e.target.value);
        }}
        onBlur={() => setChecked(true)}
      />
      {invalid ? (
        <FieldNote id={noteId} tone="error">
          {COPY.url.invalid}
        </FieldNote>
      ) : note ? (
        <FieldNote id={noteId}>{note}</FieldNote>
      ) : null}
    </SettingsField>
  );
}

/** Several web addresses. Keeps the text as typed, so a new line can be started. */
function UrlListField({ value, onChange }) {
  const noteId = useId();
  const [text, setText] = useState(() => value.join('\n'));

  return (
    <SettingsField label={COPY.urls.label}>
      <div className="auto-textarea" data-grain>
        <Textarea
          className="auto-textarea__field"
          value={text}
          rows={3}
          placeholder={COPY.urls.placeholder}
          aria-label={COPY.urls.label}
          aria-describedby={noteId}
          onChange={(e) => {
            setText(e.target.value);
            onChange(
              e.target.value
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean),
            );
          }}
        />
      </div>
      <FieldNote id={noteId}>{COPY.urls.hint}</FieldNote>
    </SettingsField>
  );
}

export function ActionParams({ action, profiles, instances, trigger, onParamChange, onRecordOne }) {
  const params = action.params ?? {};
  const profileOptions = profiles.map((p) => ({ value: p.id, label: p.name }));

  switch (action.type) {
    case 'runFlow':
      return (
        <RunFlowParams
          action={action}
          trigger={trigger}
          onParamChange={onParamChange}
          onRecordOne={onRecordOne}
        />
      );

    case 'activateProfile':
    case 'applyLayout': {
      const key = action.type === 'applyLayout' ? 'fromProfileId' : 'profileId';
      return (
        <SettingsField label={COPY[key].label}>
          <Select
            ariaLabel={COPY[key].aria ?? COPY[key].label}
            placeholder={COPY[key].placeholder}
            options={profileOptions}
            value={params[key]}
            onChange={(v) => onParamChange(key, v)}
          />
        </SettingsField>
      );
    }

    case 'setWidgetVisibility': {
      const ids = params.instanceIds ?? [];
      return (
        <>
          <SettingsField label={COPY.show.label}>
            <SegmentedControl
              size="md"
              ariaLabel={COPY.show.label}
              options={[
                { value: 'show', label: COPY.show.on },
                { value: 'hide', label: COPY.show.off },
              ]}
              value={params.show !== false ? 'show' : 'hide'}
              onChange={(v) => onParamChange('show', v === 'show')}
            />
          </SettingsField>
          <SettingsField label={COPY.instanceIds.label}>
            {instances.length === 0 ? (
              <FieldNote>{COPY.instanceIds.none}</FieldNote>
            ) : (
              <div role="group" aria-label={COPY.instanceIds.label} className="flex flex-wrap gap-1.5">
                {instances.map((inst) => {
                  const on = ids.includes(inst.id);
                  return (
                    <Button
                      key={inst.id}
                      size="sm"
                      variant={on ? 'primary' : 'secondary'}
                      aria-pressed={on}
                      onClick={() =>
                        onParamChange('instanceIds', on ? ids.filter((id) => id !== inst.id) : [...ids, inst.id])
                      }
                    >
                      {WIDGET_REGISTRY.find((c) => c.type === inst.type)?.title ?? inst.type}
                    </Button>
                  );
                })}
              </div>
            )}
          </SettingsField>
        </>
      );
    }

    case 'setTheme': {
      const looks = {
        accent: ACCENT_COLORS.map((c) => ({ value: c.name, label: c.name })),
        mode: MODES.map((m) => ({ value: m, label: COPY.mode[m] })),
        cardStyle: CARD_STYLES.map((c) => ({ value: c.id, label: c.label })),
      };
      return (
        <div className="auto-columns auto-columns--3">
          {Object.entries(looks).map(([key, options]) => (
            <SettingsField key={key} label={COPY[key].label}>
              <Select
                ariaLabel={COPY[key].label}
                options={[{ value: '', label: COPY.noChange }, ...options]}
                value={params[key] ?? ''}
                onChange={(v) => onParamChange(key, v)}
              />
            </SettingsField>
          ))}
        </div>
      );
    }

    case 'notify':
      return ['title', 'body'].map((key) => (
        <SettingsField key={key} label={COPY[key].label}>
          <Input
            pill
            value={params[key] ?? ''}
            placeholder={COPY[key].placeholder}
            aria-label={COPY[key].aria}
            onChange={(e) => onParamChange(key, e.target.value)}
          />
        </SettingsField>
      ));

    case 'toggleFocusSetting':
      return (
        <div className="auto-columns">
          <SettingsField label={COPY.key.label}>
            <Select
              ariaLabel={COPY.key.aria}
              options={ROUTINE_FOCUS_KEYS.map((k) => ({ value: k, label: ROUTINES_COPY.focusKeys[k] }))}
              value={params.key}
              onChange={(v) => onParamChange('key', v)}
            />
          </SettingsField>
          <SettingsField label={COPY.value.label}>
            <SegmentedControl
              size="md"
              ariaLabel={COPY.value.label}
              options={[
                { value: 'on', label: COPY.value.on },
                { value: 'off', label: COPY.value.off },
              ]}
              value={params.value ? 'on' : 'off'}
              onChange={(v) => onParamChange('value', v === 'on')}
            />
          </SettingsField>
        </div>
      );

    case 'openTab':
    case 'fetchJson':
    case 'embedUrl':
      return (
        <UrlField
          value={params.url ?? ''}
          onChange={(v) => onParamChange('url', v)}
          note={COPY.url.notes[action.type]}
        />
      );

    case 'openTabGroup':
      return (
        <>
          <UrlListField value={params.urls ?? []} onChange={(v) => onParamChange('urls', v)} />
          <SettingsField label={COPY.groupTitle.label}>
            <Input
              pill
              value={params.title ?? ''}
              placeholder={COPY.groupTitle.placeholder}
              aria-label={COPY.groupTitle.aria}
              onChange={(e) => onParamChange('title', e.target.value)}
            />
          </SettingsField>
        </>
      );

    default:
      return null;
  }
}
