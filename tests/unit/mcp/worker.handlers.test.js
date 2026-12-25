import { describe, it, expect } from 'vitest';
import { HANDLERS } from '../../../mcp/worker/handlers.js';

// Pure handler-logic unit tests. No MCP SDK and no live Worker: each handler
// is called directly with an args object and an optional deps object (injected
// fetch, clock, etc.), so the date/NEPSE logic is tested in isolation.

describe('convert_date handler', () => {
  it('converts the documented AD anchor to BS', async () => {
    const res = await HANDLERS.convert_date({ from: 'ad', year: 1944, month: 1, day: 1 });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.bs).toEqual({ year: 2000, month: 9, day: 17 });
  });

  it('ad -> bs -> ad round trips', async () => {
    const r1 = await HANDLERS.convert_date({ from: 'ad', year: 2024, month: 4, day: 13 });
    expect(r1.isError).toBeFalsy();
    const { year, month, day } = r1.structuredContent.bs;
    const r2 = await HANDLERS.convert_date({ from: 'bs', year, month, day });
    expect(r2.isError).toBeFalsy();
    expect(r2.structuredContent.ad).toEqual({ year: 2024, month: 4, day: 13 });
  });

  it('rejects an out-of-range AD date', async () => {
    const res = await HANDLERS.convert_date({ from: 'ad', year: 1900, month: 1, day: 1 });
    expect(res.isError).toBe(true);
  });

  it('rejects an out-of-range BS date', async () => {
    const res = await HANDLERS.convert_date({ from: 'bs', year: 1900, month: 1, day: 1 });
    expect(res.isError).toBe(true);
  });
});

describe('get_nepali_date handler', () => {
  it('returns the BS date for a fixed instant', async () => {
    const now = new Date('2024-04-13T00:00:00Z');
    const res = await HANDLERS.get_nepali_date({}, { now });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.adDate).toBe('2024-04-13');
    expect(res.structuredContent.weekday).toBe('Saturday');
    expect(res.structuredContent.timezone).toBe('Asia/Kathmandu');
    expect(res.structuredContent.bsYear).toBeGreaterThanOrEqual(2000);
    expect(res.structuredContent.bsYear).toBeLessThanOrEqual(2190);
  });

  it('honours a custom timezone', async () => {
    const now = new Date('2024-04-13T20:00:00Z'); // 2024-04-14 in Kathmandu
    const res = await HANDLERS.get_nepali_date({ timezone: 'America/New_York' }, { now });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.adDate).toBe('2024-04-13');
  });

  it('rejects an invalid timezone', async () => {
    const res = await HANDLERS.get_nepali_date({ timezone: 'Not/AZone' }, { now: new Date() });
    expect(res.isError).toBe(true);
  });
});

describe('get_nepali_month_calendar handler', () => {
  it('returns a full month grid', async () => {
    const res = await HANDLERS.get_nepali_month_calendar({ bsYear: 2081, bsMonth: 1 });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.days).toHaveLength(res.structuredContent.daysInMonth);
    expect(res.structuredContent.days[0].day).toBe(1);
    expect(res.structuredContent.days[0].adDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.structuredContent.days[0].weekday).toBeDefined();
  });

  it('rejects an out-of-range BS year', async () => {
    const res = await HANDLERS.get_nepali_month_calendar({ bsYear: 1900, bsMonth: 1 });
    expect(res.isError).toBe(true);
  });
});

describe('list_nepali_holidays handler', () => {
  it('returns all holidays sorted ascending when unfiltered', async () => {
    const res = await HANDLERS.list_nepali_holidays({});
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.count).toBe(res.structuredContent.holidays.length);
    const dates = res.structuredContent.holidays.map((h) => h.date);
    expect([...dates].sort()).toEqual(dates);
  });

  it('filters by AD start', async () => {
    const res = await HANDLERS.list_nepali_holidays({ adStart: '2025-01-01' });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.holidays.every((h) => h.date >= '2025-01-01')).toBe(true);
  });
});

describe('search_nepse_companies handler', () => {
  it('rejects an empty query without hitting the network', async () => {
    const res = await HANDLERS.search_nepse_companies({ query: '' }, {});
    expect(res.isError).toBe(true);
  });

  it('filters the upstream company list', async () => {
    const fetchFn = async (url) => {
      if (String(url).includes('GetCompanies')) {
        return new Response(
          JSON.stringify({
            result: [
              { stockSymbol: 'NABIL', companyName: 'Nabil Bank', sectorName: 'Banking' },
              { stockSymbol: 'NTC', companyName: 'Nepal Telecom', sectorName: 'Others' },
            ],
          }),
          { status: 200 },
        );
      }
      throw new Error(`unexpected url ${url}`);
    };
    const res = await HANDLERS.search_nepse_companies({ query: 'nabil' }, { fetchFn });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.results).toHaveLength(1);
    expect(res.structuredContent.results[0].symbol).toBe('NABIL');
  });
});

describe('get_nepse_quote handler', () => {
  it('rejects an empty symbol', async () => {
    const res = await HANDLERS.get_nepse_quote({ symbol: '' }, {});
    expect(res.isError).toBe(true);
  });

  it('derives the quote from the chart response', async () => {
    const fetchFn = async () =>
      new Response(
        JSON.stringify({
          s: 'ok',
          c: [100, 101, 102],
          o: [98, 100, 101],
          h: [103, 104, 105],
          l: [97, 99, 100],
          v: [1000, 2000, 3000],
        }),
        { status: 200 },
      );
    const res = await HANDLERS.get_nepse_quote({ symbol: 'NABIL' }, { fetchFn });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.quote.ltp).toBe(102);
    expect(res.structuredContent.quote.prevClose).toBe(101);
    expect(res.structuredContent.quote.change).toBe(1);
    expect(res.structuredContent.source).toContain('merolagani');
    expect(res.structuredContent.asOf).toBeDefined();
    expect(res.structuredContent.disclaimer).toContain('not financial advice');
  });
});

describe('dates that do not exist', () => {
  it.each([[2026, 2, 30], [2027, 2, 29], [2026, 4, 31]])('convert_date refuses AD %i-%i-%i', async (year, month, day) => {
    const res = await HANDLERS.convert_date({ from: 'ad', year, month, day });
    expect(res.isError).toBe(true);
  });

  it.each([{ adStart: 'yesterday' }, { adEnd: '2026-02-30' }, { bsMonth: 13 }])(
    'list_nepali_holidays refuses %o rather than answering with nothing',
    async (args) => {
      const res = await HANDLERS.list_nepali_holidays(args);
      expect(res.isError).toBe(true);
    },
  );
});

describe('the quote provider request', () => {
  it('asks for the range in Unix seconds, the only form the provider answers', async () => {
    let asked;
    const fetchFn = async (url) => {
      asked = new URL(url);
      return new Response(JSON.stringify({ s: 'ok', c: [101, 102] }));
    };
    await HANDLERS.get_nepse_quote({ symbol: 'NABIL' }, { fetchFn });

    const [start, end] = ['rangeStartDate', 'rangeEndDate'].map((k) => asked.searchParams.get(k));
    expect(start).toMatch(/^\d{10}$/);
    expect(Number(end) - Number(start)).toBe(90 * 24 * 60 * 60);
  });
});
