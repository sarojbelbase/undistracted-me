/**
 * Routine templates. `workProfileId` is the first profile whose name contains
 * "work", or undefined. A template only fills in the editor: nothing is saved
 * until the person presses Save.
 *
 * @since 5.1.0
 */
import { ROUTINES_COPY } from './copy';

const { workday, winddown, lowbattery, morningtabs } = ROUTINES_COPY.templates;

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

export const ROUTINE_TEMPLATES = [
  {
    id: 'workday',
    build: ({ workProfileId } = {}) => ({
      name: workday.name,
      icon: 'briefcase',
      color: 'Cocoa',
      trigger: { type: 'schedule', time: '09:00', days: [...WEEKDAYS] },
      actions: [
        ...(workProfileId ? [{ type: 'activateProfile', params: { profileId: workProfileId } }] : []),
        { type: 'notify', params: { title: workday.noteTitle, body: workday.noteBody } },
      ],
    }),
  },
  {
    id: 'winddown',
    build: () => ({
      name: winddown.name,
      icon: 'moon',
      color: 'Cocoa',
      trigger: { type: 'schedule', time: '21:00', days: [...EVERY_DAY] },
      actions: [
        { type: 'setTheme', params: { accent: '', mode: 'dark', cardStyle: '' } },
        { type: 'notify', params: { title: winddown.noteTitle, body: winddown.noteBody } },
      ],
    }),
  },
  {
    id: 'lowbattery',
    build: () => ({
      name: lowbattery.name,
      icon: 'star',
      color: 'Cocoa',
      trigger: { type: 'battery', level: 20, charging: false },
      actions: [{ type: 'notify', params: { title: lowbattery.noteTitle, body: lowbattery.noteBody } }],
    }),
  },
  {
    id: 'morningtabs',
    build: () => ({
      name: morningtabs.name,
      icon: 'home',
      color: 'Cocoa',
      trigger: { type: 'manual', time: null, days: [] },
      actions: [{ type: 'openTabGroup', params: { urls: [], title: morningtabs.group } }],
    }),
  },
];
