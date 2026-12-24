import { useEffect, useState } from 'react';
import { GEOCODING_API } from '../../constants/urls.js';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { Toggle } from '../../components/ui/Toggle';
import { DialogPages } from '../../components/ui/StepDialog';
import { useLocationStore } from '../../store/useLocationStore';
import { useOnline } from '../../hooks/useOnline';
import { netFetch } from '../../utilities/online';
import { PlaceSearch } from '../PlaceSearch';
import { WEATHER_COPY as copy } from './copy';

const ROWS = 4;
/** Offered before anything is typed, so a place can be picked without internet too. */
const COMMON = [
  { name: 'Kathmandu', admin1: 'Bagmati', country: 'Nepal', latitude: 27.7017, longitude: 85.3206 },
  { name: 'London', admin1: 'England', country: 'United Kingdom', latitude: 51.5085, longitude: -0.1257 },
  { name: 'New York', country: 'United States', latitude: 40.7143, longitude: -74.006 },
];

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const areaOf = (place) => [place.admin1, place.country].filter((part) => part && part !== place.name).join(', ');
const fullName = (place) => [place.name, place.admin1, place.country].filter(Boolean).join(', ');

/** Cities by name, nearest first. `null` while the answer is on its way. */
const useCitySearch = (query, online) => {
  const lat = useLocationStore((s) => s.lat);
  const lon = useLocationStore((s) => s.lon);
  const [found, setFound] = useState({ query: '', list: [] });

  useEffect(() => {
    if (query.length < 2 || !online) return undefined;
    let cancelled = false;
    const done = (list) => { if (!cancelled) setFound({ query, list }); };
    const timer = setTimeout(() => {
      netFetch(`${GEOCODING_API}?name=${encodeURIComponent(query)}&count=20&language=en&format=json`)
        .then((r) => r.json())
        .then((res) => {
          const results = res.results || [];
          if (lat != null && lon != null) {
            results.sort((a, b) => haversineKm(lat, lon, a.latitude, a.longitude) - haversineKm(lat, lon, b.latitude, b.longitude));
          }
          // Entries that differ only in lower admin levels read the same: keep one.
          done([...new Map(results.reverse().map((r) => [fullName(r), r])).values()].reverse());
        })
        .catch(() => done([]));
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, online, lat, lon]);

  return found.query === query ? found.list : null;
};

const Place = ({ location, onChange, locationDenied }) => {
  const [query, setQuery] = useState('');
  const online = useOnline();
  const myCity = useLocationStore((s) => (s.source && s.source !== 'default' ? s.city : null));
  const q = query.trim();
  const results = useCitySearch(q, online);
  const searching = q.length >= 2;

  const pick = (place) => {
    setQuery('');
    onChange('location', place);
  };

  const row = (r) => ({
    id: r.id ?? fullName(r),
    title: r.name,
    note: areaOf(r),
    selected: location?.name === fullName(r),
    onPick: () => pick({ name: fullName(r), lat: r.latitude, lon: r.longitude }),
  });
  // Before anything is typed: "My location", the city in use and a few others.
  const picked = location && { id: 'picked', title: location.name, selected: true, onPick: () => {} };
  const others = COMMON.filter((r) => r.name !== location?.name?.split(',')[0]).map(row);
  const current = [
    {
      id: 'mine',
      title: copy.place.mine,
      note: myCity || copy.place.unknown,
      selected: !location,
      onPick: () => pick(null),
    },
    ...(picked ? [picked] : []),
    ...others,
  ];
  const matches = searching && online ? (results ?? []).map(row) : [];

  let status = null;
  if (!online && (searching || (locationDenied && !location))) status = copy.place.offline;
  else if (searching && !results) status = copy.place.searching;
  else if (searching && !results.length) status = copy.place.none;
  else if (!searching && locationDenied && !location) status = copy.place.failed;

  return (
    <PlaceSearch
      autoFocus
      query={query}
      onQuery={setQuery}
      placeholder={copy.place.placeholder}
      rows={ROWS}
      items={(searching ? matches : current).slice(0, ROWS)}
      status={status}
    />
  );
};

export const Settings = ({
  location,
  onChange,
  locationDenied,
  unit = 'metric',
  style = 'minimal',
  showAQI = true,
  showSunTimes = true,
}) => {
  const card = (
    <SettingsRows>
      <SettingsRow label={copy.style.label} description={copy.style.description}>
        <SegmentedControl ariaLabel={copy.style.label} inline size="sm" options={copy.style.options} value={style} onChange={(v) => onChange('style', v)} />
      </SettingsRow>
      <SettingsRow label={copy.unit.label}>
        <SegmentedControl ariaLabel={copy.unit.label} inline size="sm" options={copy.unit.options} value={unit} onChange={(v) => onChange('unit', v)} />
      </SettingsRow>
      <SettingsRow label={copy.air.label} description={copy.air.description}>
        <Toggle checked={showAQI} onChange={(v) => onChange('showAQI', v)} ariaLabel={copy.air.label} />
      </SettingsRow>
      <SettingsRow label={copy.sun.label} description={copy.sun.description}>
        <Toggle checked={showSunTimes} onChange={(v) => onChange('showSunTimes', v)} ariaLabel={copy.sun.label} />
      </SettingsRow>
    </SettingsRows>
  );

  return (
    <DialogPages
      steps={[
        { id: 'place', ...copy.steps.place, content: <Place location={location} onChange={onChange} locationDenied={locationDenied} /> },
        { id: 'card', ...copy.steps.card, content: card },
      ]}
    />
  );
};
