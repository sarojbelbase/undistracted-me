/**
 * Import tests for all widget config.js files (each just exports a config object)
 * and other trivially-testable re-export modules.
 *
 * All config.js files export a default object with at least: type, title, w, h.
 * Testing them ensures they're syntactically correct and consistent.
 */

import { isValidSizeSpec } from '../../../app/widgets/sizeScale.js';
import { describe, it, expect } from 'vitest';

// ─────────────────────────────────────────────────────────────────────────────
// Widget config.js files
// ─────────────────────────────────────────────────────────────────────────────

import bookmarkConfig from '../../../app/widgets/bookmark/config';
import calendarConfig from '../../../app/widgets/calendar/config';
import clockConfig from '../../../app/widgets/clock/config';
import countdownConfig from '../../../app/widgets/countdown/config';
import dateTodayConfig from '../../../app/widgets/dateToday/config';
import dayProgressConfig from '../../../app/widgets/progress/config';
import eventsConfig from '../../../app/widgets/events/config';
import dailysConfig from '../../../app/widgets/dailys/config';
import notesConfig from '../../../app/widgets/notes/config';
import pomodoroConfig from '../../../app/widgets/pomodoro/config';
import stockConfig from '../../../app/widgets/stock/config';
import weatherConfig from '../../../app/widgets/weather/config';
import mediaConfig from '../../../app/widgets/media/config';
import subscriptionsConfig from '../../../app/widgets/subscriptions/config';

const ALL_CONFIGS = [
  ['bookmark', bookmarkConfig],
  ['calendar', calendarConfig],
  ['clock', clockConfig],
  ['countdown', countdownConfig],
  ['dateToday', dateTodayConfig],
  ['progress', dayProgressConfig],
  ['events', eventsConfig],
  ['dailys', dailysConfig],
  ['notes', notesConfig],
  ['pomodoro', pomodoroConfig],
  ['stock', stockConfig],
  ['weather', weatherConfig],
  ['media', mediaConfig],
  ['subscriptions', subscriptionsConfig],
];

describe('Widget config.js files: structural integrity', () => {
  ALL_CONFIGS.forEach(([name, config]) => {
    describe(`${name} config`, () => {
      it('exports a non-null object', () => {
        expect(config).toBeTruthy();
        expect(typeof config).toBe('object');
      });

      it('has a type field', () => {
        expect(config).toHaveProperty('type');
        expect(typeof config.type).toBe('string');
      });

      it('has a title field', () => {
        expect(config).toHaveProperty('title');
        expect(typeof config.title).toBe('string');
        expect(config.title.length).toBeGreaterThan(0);
      });

      it('declares a valid size spec in cells (grid w/h are derived)', () => {
        expect(isValidSizeSpec(config.size)).toBe(true);
      });

      it('has a default cell position or none (auto-placed)', () => {
        if (config.cell === undefined) return;
        expect(config.cell).toHaveLength(2);
        expect(config.cell.every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
      });

      it('type matches the widget name (consistency)', () => {
        // The registry key is the config `type`; verify it equals the widget name.
        expect(config.type).toBe(name);
      });
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// app/store/index.js: re-exports
// ─────────────────────────────────────────────────────────────────────────────

import * as storeExports from '../../../app/store';

describe('app/store/index.js re-exports', () => {
  it('exports useSettingsStore', () => {
    expect(storeExports).toHaveProperty('useSettingsStore');
    expect(typeof storeExports.useSettingsStore).toBe('function');
  });

  it('exports useWidgetInstancesStore', () => {
    expect(storeExports).toHaveProperty('useWidgetInstancesStore');
    expect(typeof storeExports.useWidgetInstancesStore).toBe('function');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// app/constants: language/setting constants
// ─────────────────────────────────────────────────────────────────────────────

import { LANGUAGES } from '../../../app/constants';

describe('constants (LANGUAGES)', () => {
  it('LANGUAGES has ne and en values', () => {
    expect(Object.values(LANGUAGES)).toContain('ne');
    expect(Object.values(LANGUAGES)).toContain('en');
  });

  it('LANGUAGES is frozen', () => {
    expect(Object.isFrozen(LANGUAGES)).toBe(true);
  });
});
