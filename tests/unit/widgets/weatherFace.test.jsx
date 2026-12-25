import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { heightOf, stubTextLayout } from '../helpers/textLayout.js';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';
import { useLocationStore, useWidgetInstancesStore } from '../../../app/store';
import { WeatherFace } from '../../../app/widgets/weather/WeatherFace';
import { WeatherSentence } from '../../../app/widgets/weather/Sentence';
import { noPlace, nowSentence, noWeather, sentence, spoken } from '../../../app/widgets/weather/sentences';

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

  it('says what it can when the sky is not known', () => {
    const plain = { ...SKY, code: null, description: '' };
    expect(flat(nowSentence(plain, 'Pokhara'))).toBe('Now in Pokhara');
    expect(flat(nowSentence(plain, ''))).toBe('Feels like 17°');
    expect(nowSentence({ ...plain, feelsLike: null }, '')).toBe('Right now');
  });

  // Facts stand between stars, an icon is its weather code.
  const written = (parts) => flat(parts
    .map(({ text, fact, code, mark }) => (text === undefined ? `(${mark ?? code})` : fact ? `*${text}*` : text)).join(' '));
  const said = (props, size = 'card') => written(sentence({ weather: SKY, forecast: RAIN, city: 'Kathmandu', ...props }, size));

  it('says the whole weather in one sentence, facts and the words between them', () => {
    expect(said()).toBe('*18°* now in *Kathmandu* feels *17°* (61) *rain* in 3 hrs');
    expect(said({}, 'strip')).toBe('*18°* now in *Kathmandu* (61) *rain* in 3 hrs');
    expect(said({}, 'tile')).toBe('*18°* now (61) *rain* in 3 hrs');
    expect(said({ weather: STORM, city: '' })).toBe('*\u221212°* now feels *17°* (61) *rain* in 3 hrs');
  });

  it('leaves out how it feels when that is the same, and what it does not know', () => {
    expect(said({ weather: { ...SKY, feelsLike: 18 } })).toBe('*18°* now in *Kathmandu* (61) *rain* in 3 hrs');
    expect(said({ weather: { ...SKY, feelsLike: null }, city: '', forecast: null })).toBe('*18°* now (2) *partly cloudy*');
  });

  it.each([
    [{ type: 'clearing', hours: 1, description: 'clearing up', code: 1 }, 61, '(1) *clearing* in 1 hr'],
    [{ type: 'incoming', hours: 5, description: 'thunderstorm · hail possible', code: 96 }, 2, '(96) *thunder* maybe in 5 hrs'],
    [{ type: 'incoming', hours: 2, description: 'heavy rain', code: 65 }, 2, '(65) *heavy rain* in 2 hrs'],
    [{ type: 'persist', hours: 6, description: 'clear sky', code: 0 }, 0, '(0) *clear* next 6 hrs'],
    [{ type: 'persist', hours: 6, description: 'overcast', code: 3 }, 0, '(3) *overcast* soon'],
  ])('says what comes next (%#)', (forecast, code, words) => {
    expect(said({ weather: { ...SKY, code }, forecast }, 'tile')).toBe(`*18°* now ${words}`);
  });

  // [what is missing, card, strip, tile]
  const COLD = { ...SKY, temperature: null, feelsLike: null };
  const BLANK = { ...SKY, code: null, description: '' };
  it.each([
    ['the city', { city: '' }, '*18°* now feels *17°* (61) *rain* in 3 hrs', '*18°* now (61) *rain* in 3 hrs', '*18°* now (61) *rain* in 3 hrs'],
    ['the degrees', { weather: COLD }, '(2) *partly cloudy* in *Kathmandu* (61) *rain* in 3 hrs', '(2) *partly cloudy* in *Kathmandu* (61) *rain* in 3 hrs', '(2) *partly cloudy* now (61) *rain* in 3 hrs'],
    ['the degrees, but not how it feels', { weather: { ...COLD, feelsLike: 17 } }, '(2) *partly cloudy* in *Kathmandu* feels *17°* (61) *rain* in 3 hrs', '(2) *partly cloudy* in *Kathmandu* feels *17°* (61) *rain* in 3 hrs', '(2) *partly cloudy* now feels *17°* (61) *rain* in 3 hrs'],
    ['the sky', { weather: BLANK, forecast: null }, '*18°* now in *Kathmandu* feels *17°*', '*18°* now in *Kathmandu*', '*18°* now'],
    ['the sky now, not the next', { weather: BLANK }, '*18°* now in *Kathmandu* feels *17°* (61) *rain* in 3 hrs', '*18°* now in *Kathmandu* (61) *rain* in 3 hrs', '*18°* now (61) *rain* in 3 hrs'],
    ['the forecast', { forecast: null }, '*18°* now in *Kathmandu* feels *17°* (2) *partly cloudy*', '*18°* now in *Kathmandu* (2) *partly cloudy*', '*18°* now (2) *partly cloudy*'],
    ['the degrees and the forecast', { weather: COLD, forecast: null }, '(2) *partly cloudy* in *Kathmandu*', '(2) *partly cloudy* in *Kathmandu*', '(2) *partly cloudy* now'],
    ['the degrees, the city and the forecast', { weather: COLD, city: '', forecast: null }, '(2) *partly cloudy* now', '(2) *partly cloudy* now', '(2) *partly cloudy* now'],
  ])('is still a sentence without %s', (_, props, ...sizes) => {
    expect(['card', 'strip', 'tile'].map((size) => said(props, size))).toEqual(sizes);
  });

  it('does not say the same sky twice when nothing changes', () => {
    const still = { type: 'persist', hours: 6, description: 'partly cloudy', code: 2 };
    expect(said({ weather: COLD, forecast: still })).toBe('(2) *partly cloudy* in *Kathmandu*');
  });

  it('says what is wrong and what helps', () => {
    expect(['card', 'strip', 'tile'].map((size) => written(noPlace(size)))).toEqual([
      'no *place* yet (place) *pick a city* to see the sky',
      'no *place* yet (place) *pick a city*',
      'no *place* (place) *pick one*',
    ]);
    expect(['card', 'strip', 'tile'].map((size) => written(noWeather('Kathmandu', size)))).toEqual([
      'no *weather* in *Kathmandu* right now (again) *try again*',
      'no *weather* now (again) *try again*',
      'no *weather* (again) *try again*',
    ]);
    expect(written(noWeather('', 'card'))).toBe('no *weather* right now (again) *try again*');
  });

  it('keeps "in" with the city and a number with its unit', () => {
    const parts = sentence({ weather: SKY, forecast: RAIN, city: 'Kathmandu' }, 'card');
    expect(parts.find(({ text }) => text === 'in').glue).toBe(true);
    expect(parts.at(-1).text).toBe('in\u00a03\u00a0hrs');
  });

  it('reads out in full words', () => {
    expect(spoken({ weather: SKY, forecast: RAIN, city: 'Kathmandu' }, 'C'))
      .toBe('18 degrees Celsius and partly cloudy now in Kathmandu. Feels like 17 degrees. Light rain in 3 hours.');
    expect(spoken({ weather: { ...STORM, feelsLike: null }, forecast: null, city: '' }, 'F'))
      .toBe('-12 degrees Fahrenheit and thunderstorm with hail now.');
    expect(spoken({ weather: SKY, forecast: { type: 'clearing', hours: 1, description: 'clearing up', code: 1 } }, 'C'))
      .toMatch(/Clearing up in 1 hour\.$/);
    expect(spoken({ weather: COLD, forecast: RAIN, city: 'Kathmandu' }, 'C')).toBe('Partly cloudy now in Kathmandu. Light rain in 3 hours.');
    expect(spoken({ weather: { ...BLANK, feelsLike: null }, forecast: null, city: '' }, 'C')).toBe('18 degrees Celsius now.');
  });
});

describe('Expressive: the sentence', () => {
  const show = (size, props) => render(
    <WeatherSentence size={size} weather={SKY} city="Kathmandu" unitLabel="C" sun={SUN} aqi={AIR} forecast={RAIN} height={1} {...props} />).container;
  const lines = (container) => [...container.querySelectorAll('.wthr__line')].map((line) => flat(line.textContent));

  it('sets it from the top, with the weather to come on a line of its own', () => {
    expect(lines(show('card'))).toEqual(['18° now', 'in Kathmandu', 'feels 17°', 'rain', 'in 3 hrs']);
  });

  it.each(['card', 'strip', 'tile'])('is one size and one weight on the %s, only facts are bright', (size) => {
    const container = show(size);
    expect(container.querySelectorAll('.wthr__say')).toHaveLength(1);
    expect(container.querySelectorAll('.wthr__say [style*="font"]')).toHaveLength(0);
    const facts = [...container.querySelectorAll('.wthr__is')].map((el) => flat(el.textContent));
    expect(facts).toEqual({ card: ['18°', 'Kathmandu', '17°', 'rain'], strip: ['18°', 'Kathmandu', 'rain'], tile: ['18°', 'rain'] }[size]);
    expect(container.querySelectorAll('.wthr__glyph > svg')).toHaveLength(1);
  });

  describe.each(CITIES)('in %s', (city) => {
    it.each([['card', 164], ['strip', 97]])('says every word inside the %s', (size, height) => {
      const container = show(size, { city, weather: STORM, forecast: { type: 'persist', hours: 12, description: 'freezing drizzle', code: 56 } });
      const text = lines(container).join(' ');
      for (const word of ['\u221212°', ...city.split(' '), 'freezing', 'drizzle', 'soon']) expect(text).toContain(word);
      const say = container.querySelector('.wthr__say');
      expect(Number.parseFloat(say.style.fontSize)).toBeGreaterThanOrEqual(10);
      const { fontSize, lineHeight, marginBlock } = say.style;
      const tall = heightOf([{ textContent: lines(container).join('\n'), style: { fontSize, lineHeight, marginBlock } }]);
      expect(tall).toBeLessThanOrEqual(height + 0.1);
      expect(tall).toBeGreaterThan(height * 0.7);
    });
  });

  it('gives the sky the place of every line', () => {
    const container = show('card');
    expect(container.querySelector('.wthr__sky')).not.toBeNull();
    expect(container.querySelector('.wthr--sky')).not.toBeNull();
  });

  it('takes the ink of a card with a color of its own', () => {
    const tint = { dark: [0, 0, 0], fill: [0.5, 0.5, 0.5], light: [1, 1, 1], open: { dark: [0, 0, 0], light: [1, 1, 1] }, lift: 0 };
    const container = show('card', { tint });
    expect(container.querySelector('.wthr__sky').style.backgroundImage).toBe('');
    expect(container.querySelector('.wthr--sky')).toBeNull();
  });

  it('shows the facts that are switched on, on the card only', () => {
    const facts = () => screen.queryAllByRole('button').map((el) => flat(el.textContent));
    const { unmount } = render(<WeatherSentence size="card" weather={SKY} city="" unitLabel="C" sun={SUN} aqi={AIR} height={1} />);
    expect(facts()).toEqual(['Sunset 5:15 pm', 'AQI 42']);
    unmount();
    show('card', { sun: null, aqi: null });
    show('tile');
    expect(shown('facts')).toBeNull();
  });
});

describe('Minimal: the small cards', () => {
  const show = (size, props) => render(
    <WeatherFace size={size} weather={SKY} city="Kathmandu" unitLabel="C" icon={<svg />} {...props} />);

  it.each(CITIES)('says all of the sentence in %s', (city) => {
    show('strip', { city });
    expect(shown('now')).toBe(`Partly cloudy in ${city}`);
    expect(shown('temp')).toBe('18°');
  });

  it('gives the 1x1 tile the sky, in short', () => {
    show('tile', { weather: STORM });
    expect(shown('now')).toBe('Thunder with hail');
  });

  it.each([
    ['strip', { weather: STORM, city: LONG }],
    ['strip', { weather: SKY }],
    ['tile', { weather: STORM }],
  ])('leaves air between the number and the words on the %s (%#)', (size, props) => {
    const { container } = show(size, props);
    const px = (value) => Number.parseFloat(value) || 0;
    const top = px(container.querySelector('.wthr__top').style.height);
    const now = container.querySelector('.wthr__now');
    const [above, below = above] = now.style.marginBlock.split(' ').map(px);
    const words = above + below + now.textContent.split('\n').length * px(now.style.fontSize) * Number(now.style.lineHeight);
    expect(97 - top - words).toBeGreaterThanOrEqual(10);
  });

  it('has a flat icon and no sky', () => {
    const { container } = show('strip');
    expect(container.querySelector('.wthr__sky')).toBeNull();
    expect(container.querySelector('.wthr__icon > svg')).not.toBeNull();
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

  it.each([[2, 2, 'card'], [2, 1, 'strip'], [1, 1, 'tile']])('says one sentence in the Expressive style (%ix%i)', (cols, rows, face) => {
    const card = open({ style: 'expressive', weather: SKY, size: { cols, rows, tier: 's' } });
    expect(card.querySelector(`.wthr--${face}`)).not.toBeNull();
    expect(shown('sentence')).toMatch(/^18° ?now.*rain ?in 3 hrs$/);
  });

  it('has a flat icon and the words below for a small Minimal card', () => {
    const card = open({ style: 'minimal', weather: SKY, size: { cols: 2, rows: 1, tier: 's' } });
    expect(shown('now')).toBe('Partly cloudy in Kathmandu');
    expect(card.querySelector('.wthr__icon > svg')).not.toBeNull();
  });

  const SIZES = [[2, 2], [2, 1], [1, 1]];

  it.each(SIZES)('is one button that loads again when it cannot load (%ix%i)', async (cols, rows) => {
    const ask = vi.fn(() => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', ask);
    open({ style: 'expressive', size: { cols, rows, tier: 's' }, location: { ...place, lat: 1, lon: 2 } });
    const again = await screen.findByRole('button', { name: 'No weather in Kathmandu right now. Try again' }, { timeout: 4000 });
    expect(shown('sentence')).toMatch(/^no weather.*try ?again$/);
    const before = ask.mock.calls.length;
    fireEvent.click(again);
    await vi.waitFor(() => expect(ask.mock.calls.length).toBeGreaterThan(before));
    vi.unstubAllGlobals();
  });

  describe('without a place', () => {
    beforeEach(() => useLocationStore.setState({ source: 'default', lat: null, lon: null, city: '' }));

    it.each(SIZES)('is one button that opens its settings (%ix%i)', async (cols, rows) => {
      open({ style: 'expressive', size: { cols, rows, tier: 's' }, location: null });
      expect(shown('sentence')).toMatch(/^no ?place.*pick/);
      fireEvent.click(screen.getByRole('button', { name: 'No place yet. Pick a city' }));
      expect(await screen.findByRole('dialog')).toBeTruthy();
    });

    it.each(SIZES)('offers the same in the Minimal style (%ix%i)', async (cols, rows) => {
      open({ style: 'minimal', size: { cols, rows, tier: 's' }, location: null });
      fireEvent.click(screen.getByRole('button', { name: /Pick a city$/ }));
      expect(await screen.findByRole('dialog')).toBeTruthy();
    });
  });

  it('shows a large icon in the Minimal style when the degrees are missing', () => {
    const card = open({ style: 'minimal', weather: { ...SKY, temperature: null } });
    expect(card.querySelector('.weather-minimal__temp')).toBeNull();
    expect(card.querySelector('.weather-minimal__head svg')).toBeNull();
    expect(card.querySelector('.weather-minimal svg[width="56"]')).not.toBeNull();
    expect(card.textContent).not.toContain('null');
  });

  it('says how it feels in the Minimal style when the sky is missing', () => {
    const card = open({ style: 'minimal', weather: { ...SKY, code: null, description: '' } });
    expect(flat(card.querySelector('.weather-minimal__condition').textContent)).toBe('Feels like 17°');
    expect(card.querySelector('.weather-minimal__temp').textContent).toBe('18°');
  });
});
