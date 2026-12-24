import { useEffect, useState } from 'react';
import { XLg } from '../../icons';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { IconButton } from '../../components/ui/IconButton';
import { DialogBody } from '../../components/ui/StepDialog';
import { TIMEZONES, TZ_MAP } from '../../data/timezones';
import { onClockTick } from '../../utilities/sharedClock';
import { PlaceSearch } from '../PlaceSearch';
import { getTimeInZone, minutesAhead } from './utils';
import { useClockFormat } from './useClockFormat';
import { CLOCK_COPY as copy } from './copy';

const LIMIT = 2;
const ROWS = 4;
/** Offered before anything is typed. */
const COMMON = ['Europe/London', 'America/New_York', 'Asia/Kathmandu', 'Asia/Tokyo', 'Asia/Dubai', 'Australia/Sydney'];

const matches = (zone, q) => [zone.name, zone.tz, zone.cities].some((text) => text?.toLowerCase().includes(q));

/** Redraws once a minute, so the times in the list stay right. */
const useMinute = () => {
  const [, set] = useState(() => new Date().getMinutes());
  useEffect(() => onClockTick(() => set(new Date().getMinutes())), []);
};

export const Settings = ({ format = 'system', timezones = [], onChange }) => {
  const [query, setQuery] = useState('');
  const clockFormat = useClockFormat(format);
  useMinute();

  const chosen = timezones.slice(0, LIMIT);
  const there = (tz) => {
    const { time, period } = getTimeInZone(tz, clockFormat);
    return period ? `${time.replace(/^0/, '')} ${period}` : time;
  };

  const q = query.trim().toLowerCase();
  const found = (q ? TIMEZONES.filter((zone) => matches(zone, q)) : COMMON.map((tz) => TZ_MAP[tz]))
    .filter((zone) => zone && !chosen.includes(zone.tz))
    .slice(0, ROWS);
  const add = (tz) => {
    setQuery('');
    onChange('timezones', [...chosen, tz]);
  };

  return (
    <DialogBody>
      <SettingsRows>
        <SettingsRow label={copy.format.label} description={copy.format.description}>
          <SegmentedControl
            ariaLabel={copy.format.label}
            inline
            size="sm"
            options={copy.format.options}
            value={format}
            onChange={(v) => onChange('format', v)}
          />
        </SettingsRow>
      </SettingsRows>

      <div className="flex flex-col gap-2">
        <div>
          <span className="settings-row__label">{copy.extra.label}</span>
          <small className="settings-row__desc">{copy.extra.hint}</small>
        </div>

        {chosen.length > 0 && (
          <ul className="um-places__chosen">
            {chosen.map((tz) => {
              const name = TZ_MAP[tz]?.name ?? tz;
              return (
                <li key={tz}>
                  <span className="um-places__title">{name}</span>
                  <span className="um-places__note">{copy.extra.offset(minutesAhead(tz))}</span>
                  <span className="um-places__meta">{there(tz)}</span>
                  <IconButton size="sm" label={copy.extra.remove(name)} onClick={() => onChange('timezones', chosen.filter((other) => other !== tz))}>
                    <XLg size={10} aria-hidden="true" />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}

        {chosen.length < LIMIT && (
          <PlaceSearch
            query={query}
            onQuery={setQuery}
            placeholder={copy.search.placeholder}
            rows={ROWS}
            status={found.length ? null : copy.search.none}
            items={found.map((zone) => ({
              id: zone.tz,
              title: zone.name,
              note: copy.extra.offset(minutesAhead(zone.tz)),
              meta: there(zone.tz),
              onPick: () => add(zone.tz),
            }))}
          />
        )}
      </div>
    </DialogBody>
  );
};
