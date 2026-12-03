/**
 * Routine templates. `workProfileId` is the first profile whose name matches
 * "work" (case-insensitive), else undefined. Templates only create a draft in
 * the editor; nothing saves until the user presses Save.
 *
 * @since 5.1.0
 */

export const ROUTINE_TEMPLATES = [
  {
    id: 'workday',
    title: 'Start the workday',
    hint: 'Weekdays at 09:00, switch to your work profile',
    build: ({ workProfileId }) => ({
      name: 'Start the workday',
      icon: 'briefcase',
      color: 'Cocoa',
      trigger: { type: 'schedule', time: '09:00', days: [1, 2, 3, 4, 5] },
      actions: [
        ...(workProfileId ? [{ type: 'activateProfile', params: { profileId: workProfileId } }] : []),
        { type: 'notify', params: { title: 'Work time', body: 'Your work profile is on.' } },
      ],
    }),
  },
  {
    id: 'winddown',
    title: 'Wind down',
    hint: 'Every day at 21:00, dark theme and a nudge',
    build: () => ({
      name: 'Wind down',
      icon: 'moon',
      color: 'Cocoa',
      trigger: { type: 'schedule', time: '21:00', days: [0, 1, 2, 3, 4, 5, 6] },
      actions: [
        { type: 'setTheme', params: { accent: '', mode: 'dark', cardStyle: '' } },
        { type: 'notify', params: { title: 'Wind down', body: 'Time to close the day.' } },
      ],
    }),
  },
  {
    id: 'lowbattery',
    title: 'Low battery nudge',
    hint: 'At 20 percent while not charging',
    build: () => ({
      name: 'Low battery nudge',
      icon: 'star',
      color: 'Cocoa',
      trigger: { type: 'battery', level: 20, charging: false },
      actions: [{ type: 'notify', params: { title: 'Battery low', body: 'Save your work and plug in.' } }],
    }),
  },
  {
    id: 'morningtabs',
    title: 'Open my morning tabs',
    hint: 'One tap opens your usual sites in a group',
    build: () => ({
      name: 'Open my morning tabs',
      icon: 'home',
      color: 'Cocoa',
      trigger: { type: 'manual', time: null, days: [] },
      actions: [{ type: 'openTabGroup', params: { urls: [], title: 'Morning' } }],
    }),
  },
];
