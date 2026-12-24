import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { stubTextLayout } from '../helpers/textLayout.js';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';
import { useWidgetInstancesStore } from '../../../app/store';
import { WeatherFace } from '../../../app/widgets/weather/WeatherFace';
import { nextSentence, nowSentence, quipSentence } from '../../../app/widgets/weather/sentences';

vi.mock('../../../app/widgets/weather/useWeatherQuip', () => ({ useWeatherQuip: () => null }));
global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

import { Widget } from '../../../app/widgets/weather/Widget';

const flat = (text) => text.replace(/\s+/g, ' ').trim();
const shown = (name) => {
  const el = screen.queryByTestId(`weather-${name}`);
  return el && flat(el.textContent);
};

const SKY = { temperature: 18, feelsLike: 17, code: 2, description: 'partly cloudy', isDay: true, windGust: 10, city: 'Kathmandu' };
const STORM = { ...SKY, temperature: -12, code: 96, description: 'thunderstorm · hail' };
const RAIN = { type: 'incoming', hours: 3, description: 'light rain', code: 61 };
const SUN = { text: 'Sunset 5:15 pm', tooltip: 'Sunset in 1h', label: 'Sunset 5:15 pm, in 1h' };
const AIR = { value: 42, pm25: 10 };
const LONG = 'San Fernando del Valle de Catamarca';
const CITIES = ['Kathmandu', LONG, 'काठमाडौँ', 'सिद्धार्थनगर नगरपालिका'];

// The room each size has in a window 1280 px wide.
beforeEach(() => {
  localStorage.clear();
  stubTextLayout({
    '.wthr--card': [192, 164], '.wthr--strip': [192, 97], '.wthr--tile': [88, 97],
    '.weather-minimal': [192, 164], '.weather-minimal > :last-child > :first-child': [125, 40],
  });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Weather sentences', () => {
  it('says the sky and the place, or how it feels without one', () => {
    expect(flat(nowSentence(STORM, 'Pokhara'))).toBe('Thunderstorm with hail in Pokhara');
    expect(flat(nowSentence({ ...SKY, feelsLike: -4 }, ''))).toBe('Partly cloudy, feels like \u22124°');
    expect(nowSentence({ ...SKY, feelsLike: null }, '')).toBe('Partly cloudy');
  });

  it('announces a change in the sky, but not more of the same', () => {
    expect(flat(nextSentence(RAIN, 2))).toBe('Light rain in 3 hours');
    expect(flat(nextSentence({ type: 'clearing', hours: 1, description: 'clearing up', code: 1 }, 61))).toBe('Clearing up in 1 hour');
    expect(nextSentence({ type: 'persist', hours: 6, description: 'overcast', code: 3 }, 0)).toBe('Overcast soon');
    expect(nextSentence({ type: 'persist', hours: 6, description: 'clear sky', code: 0 }, 0)).toBeNull();
    expect(nextSentence(null, 0)).toBeNull();
  });

  it('writes a quip as sentences', () => {
    expect(quipSentence("clear skies. you'll miss them on monday.")).toBe('Clear skies. You\u2019ll miss them on Monday.');
    expect(quipSentence(null)).toBe('');
  });
});

describe('Weather face', () => {
  const show = (size, props) => render(
    <WeatherFace size={size} weather={SKY} city="Kathmandu" unitLabel="C" sun={SUN} aqi={AIR} forecast={RAIN} {...props} />);

  describe.each(CITIES)('in %s', (city) => {
    it.each(['card', 'strip'])('says all of the sentence on the %s', (size) => {
      show(size, { city });
      expect(shown('now')).toBe(`Partly cloudy in ${city}`);
      expect(shown('temp')).toBe('18°');
    });
  });

  it('keeps every word of the longest sentence', () => {
    show('card', { weather: STORM, city: LONG });
    expect(shown('now')).toBe(`Thunderstorm with hail in ${LONG}`);
    expect(shown('next')).toBe('Light rain in 3 hours');
  });

  it('gives the 1x1 tile the sky, in short', () => {
    show('tile', { weather: STORM });
    expect(shown('now')).toBe('Thunder with hail');
    expect(shown('next')).toBeNull();
    expect(shown('facts')).toBeNull();
  });

  it('has a quip only while the sky stays the same', () => {
    const { unmount } = show('card', { quip: 'bring a coat.' });
    expect(shown('next')).toBe('Light rain in 3 hours');
    unmount();
    show('card', { quip: 'bring a coat.', forecast: null });
    expect(shown('next')).toBe('Bring a coat.');
  });

  it.each([
    ['card', { weather: STORM, city: LONG }, 164],
    ['card', { weather: SKY }, 164],
    ['strip', { weather: STORM, city: LONG }, 97],
    ['strip', { weather: SKY }, 97],
    ['tile', { weather: STORM }, 97],
  ])('leaves air between the number and the words on the %s (%#)', (size, props, height) => {
    const { container } = show(size, props);
    const px = (value) => Number.parseFloat(value) || 0;
    const top = px(container.querySelector('.wthr__top').style.height);
    const words = [...container.querySelectorAll('.wthr__said p')].reduce((sum, p) => {
      const [above, below = above] = p.style.marginBlock.split(' ').map(px);
      return sum + above + below + p.textContent.split('\n').length * px(p.style.fontSize) * Number(p.style.lineHeight);
    }, 0);
    const facts = container.querySelector('.wthr__facts');
    const row = facts ? px(facts.style.marginTop) + px(facts.style.fontSize) * 0.716 : 0;
    expect(height - top - words - row).toBeGreaterThanOrEqual(size === 'card' ? 17 : 10);
  });

  it('draws the sky for Expressive and the flat icon for Minimal, never both', () => {
    const { container, unmount } = show('card');
    expect(container.querySelector('.wthr__sky')).not.toBeNull();
    expect(container.querySelector('.wthr--sky')).not.toBeNull();
    unmount();
    const minimal = show('strip', { icon: <svg /> }).container;
    expect(minimal.querySelector('.wthr__sky')).toBeNull();
    expect(minimal.querySelector('.wthr__icon > svg')).not.toBeNull();
  });

  it('leaves out a quip it has no room for', () => {
    show('card', { quip: 'a quip that goes on and on. '.repeat(6), forecast: null });
    expect(shown('now')).toBe('Partly cloudy in Kathmandu');
    expect(shown('next')).toBeNull();
  });

  it('shows the facts that are switched on, and how it feels in place of a missing one', () => {
    const facts = () => screen.queryAllByRole('button').map((el) => flat(el.textContent));
    const { unmount } = show('card');
    expect(facts()).toEqual(['Sunset 5:15 pm', 'AQI 42']);
    unmount();
    const second = show('card', { aqi: null });
    expect(facts()).toEqual(['Sunset 5:15 pm', 'Feels like 17°']);
    second.unmount();
    show('card', { aqi: null, sun: null });
    expect(shown('facts')).toBeNull();
  });
});

describe('Weather widget', () => {
  const place = { name: 'Kathmandu, Nepal', lat: 27.7172, lon: 85.324 };
  const open = ({ style, weather, aqi = AIR, size = { cols: 2, rows: 2, tier: 'm' }, location = place }) => {
    if (weather) {
      localStorage.setItem('weather_cache_v1', JSON.stringify({
        ts: 4102444800000, locationKey: '27.72,85.32', unit: 'metric', weather, forecast: RAIN, aqi,
      }));
    }
    useWidgetInstancesStore.setState({
      widgetSettings: { sky: { style, unit: 'metric', showAQI: true, showSunTimes: true, location } },
    });
    return render(<WidgetSizeContext.Provider value={size}><Widget id="sky" /></WidgetSizeContext.Provider>).container;
  };

  it.each(CITIES)('shows all of %s in the Minimal style', (city) => {
    const card = open({ style: 'minimal', weather: { ...SKY, city } });
    expect(flat(card.querySelector('.weather-minimal__city').textContent)).toBe(city);
    expect(flat(card.querySelector('.weather-minimal__condition').textContent)).toBe('Partly Cloudy');
  });

  it('shortens the air label before it meets the condition', () => {
    vi.restoreAllMocks();
    stubTextLayout({ '.weather-minimal': [135, 164] });
    const card = open({ style: 'minimal', weather: { ...SKY, description: 'thunderstorm', code: 95 }, aqi: { value: 164, pm25: 80 } });
    expect(card.querySelector('.weather-minimal__condition').textContent).toBe('Thunder');
    expect(card.querySelector('.weather-minimal__air').textContent).toBe('AQI 164');
  });

  it('uses the shared face with a flat icon for a small Minimal card', () => {
    const card = open({ style: 'minimal', weather: SKY, size: { cols: 2, rows: 1, tier: 's' } });
    expect(shown('now')).toBe('Partly cloudy in Kathmandu');
    expect(card.querySelector('.wthr__icon > svg')).not.toBeNull();
  });

  it.each([[2, true], [1, false]])('has room for the message and the button when it cannot load (%ix1)', async (cols, pin) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const card = open({ style: 'expressive', size: { cols, rows: 1, tier: 'xs' }, location: { ...place, lat: 1, lon: 2 } });
    expect(await screen.findByText("Couldn't load weather", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    // The pin would push them off the smallest card.
    expect(Boolean(card.querySelector('svg[width="18"]'))).toBe(pin);
    vi.unstubAllGlobals();
  });
});
