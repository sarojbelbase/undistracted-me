/**
 * Settings → Flows end-to-end tests (5.4.0).
 *
 * The Playwright harness loads the web build, where chrome.storage and the
 * service worker are absent, so recording cannot actually start. These tests
 * cover the parts that must work in any host: the Flows tab, its empty state,
 * the record dialog's validation and extension-required error and the routine
 * editor's "Run a flow" action wiring. One test keeps chrome.storage in memory,
 * so a shared flow can be imported and its editor opened.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

function baseStorage(extra = {}) {
  return {
    app_mode: 'dark',
    language: 'en',
    undistracted_settings: {
      state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '5.4.0' },
      version: 0,
    },
    widget_instances: {
      state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
      version: 0,
    },
    ...extra,
  };
}

async function loadWith(page, storage = {}) {
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, storage);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page
    .getByRole('button', { name: 'Settings', exact: true })
    .waitFor({ state: 'visible', timeout: 5000 });
}

/** chrome.storage kept in memory, so flows can be stored without the extension. */
function fakeStorage() {
  const area = () => {
    const data = {};
    return {
      get: (keys, done) => {
        const wanted = keys == null ? Object.keys(data) : [].concat(keys);
        const found = Object.fromEntries(
          wanted.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]),
        );
        done?.(found);
        return Promise.resolve(found);
      },
      set: (values, done) => {
        Object.assign(data, structuredClone(values));
        done?.();
        return Promise.resolve();
      },
      remove: (keys, done) => {
        for (const k of [].concat(keys)) delete data[k];
        done?.();
        return Promise.resolve();
      },
    };
  };
  const onChanged = { addListener() {}, removeListener() {} };
  window.chrome = { ...window.chrome, storage: { local: area(), session: area(), onChanged } };
}

/** A flow file as "Export" writes it. */
const SHARED_FLOW = {
  format: 'undistracted-flow',
  version: 1,
  name: 'Weekly report',
  startUrl: 'https://example.com/reports',
  steps: [
    {
      id: 's_1',
      type: 'goto',
      origin: 'https://example.com',
      label: 'Open reports',
      url: 'https://example.com/reports',
    },
  ],
  inputs: [],
};

async function openFlowsTab(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Flows', exact: true }).click();
}

async function openRoutineEditor(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Routines' }).click();
  await page.getByRole('button', { name: 'New routine' }).click();
  const editor = page.getByRole('dialog', { name: 'New routine' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('Settings: Flows', () => {
  test('Flows is its own tab, separate from Routines, with an empty state', async ({ page }) => {
    await loadWith(page, baseStorage());

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('tab', { name: 'Routines', exact: true }).click();
    // An empty tab offers one way to start.
    await expect(page.getByRole('button', { name: 'New routine' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();
    // No Routines / Flows switch any more.
    await expect(page.getByRole('radio', { name: 'Flows' })).toHaveCount(0);
    await expect(page.getByText('No flows yet')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Flows', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Flows', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText('No flows yet')).toBeVisible();
    await expect(
      page.getByText('Record steps you repeat, like filling in a form'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record a flow' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Record a flow' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import', exact: true })).toBeVisible();
    // The privacy facts stay on screen.
    await expect(
      page.getByText(
        "Steps and details are encrypted on this device and not synced. Hidden details can't be shown again.",
      ),
    ).toBeVisible();
  });

  test('an imported flow opens in the editor, whose Run view links to Routines', async ({ page }) => {
    await page.addInitScript(fakeStorage);
    await loadWith(page, baseStorage());
    await openFlowsTab(page);

    await page.getByLabel('Import a shared flow file').setInputFiles({
      name: 'weekly-report.flow.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(SHARED_FLOW)),
    });
    const importing = page.getByRole('dialog', { name: 'Import a flow' });
    await expect(importing.getByLabel('Flow name')).toHaveValue('Weekly report');
    await importing.getByRole('button', { name: 'Add flow' }).click();

    // It opens right away, so its steps can be checked before the first run.
    const editor = page.getByRole('dialog', { name: 'Edit flow' });
    await expect(editor.getByLabel('Flow name')).toHaveValue('Weekly report');
    await expect(editor.getByText('Open reports')).toBeVisible();

    await editor.getByRole('radio', { name: 'Run', exact: true }).click();
    await editor.getByRole('button', { name: 'Open Routines' }).click();
    await expect(editor).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Routines', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();
  });

  test('record dialog validates the URL and explains the extension requirement', async ({ page }) => {
    await loadWith(page, baseStorage());
    await openFlowsTab(page);

    await page.getByRole('button', { name: 'Record a flow' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record a flow' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Flow name')).toBeVisible();
    await expect(dialog.getByLabel('Start at')).toBeVisible();

    const start = dialog.getByRole('button', { name: 'Start recording' });
    await expect(start).toBeDisabled();

    // A non-http scheme is rejected by the shared sanitizer.
    await dialog.getByLabel('Start at').fill('javascript:alert(1)');
    await dialog.getByLabel('Start at').blur();
    await expect(dialog.getByRole('alert')).toHaveText(
      'That is not a link. Try one like example.com',
    );
    await expect(start).toBeDisabled();

    // In the web harness there is no worker: say so instead of pretending.
    await dialog.getByLabel('Start at').fill('https://example.com');
    await expect(start).toBeEnabled();
    await start.click();
    await expect(dialog.getByRole('alert')).toHaveText('Recording needs the browser extension');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('a routine can add Run a flow and persists the action', async ({ page }) => {
    await page.addInitScript(fakeStorage);
    await loadWith(page, baseStorage());
    let editor = await openRoutineEditor(page);

    // With no flow there is nothing to pick, only a way to record one.
    await editor.getByRole('button', { name: 'Next: Then' }).click();
    await editor.getByRole('radio', { name: 'Run a flow', exact: true }).click();
    await expect(editor.getByText('No flows yet')).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Record one' })).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Next: Name' })).toBeDisabled();
    await editor.getByRole('button', { name: 'Cancel' }).or(editor.getByRole('button', { name: 'Close' })).first().click();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(editor).toHaveCount(0);

    // With one, the action holds it.
    await page.getByRole('tab', { name: 'Flows', exact: true }).click();
    await page.getByLabel('Import a shared flow file').setInputFiles({
      name: 'weekly-report.flow.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(SHARED_FLOW)),
    });
    await page.getByRole('dialog', { name: 'Import a flow' }).getByRole('button', { name: 'Add flow' }).click();
    const flow = page.getByRole('dialog', { name: 'Edit flow' });
    await flow.getByRole('radio', { name: 'Run', exact: true }).click();
    await flow.getByRole('button', { name: 'Open Routines' }).click();

    await page.getByRole('button', { name: 'New routine' }).click();
    editor = page.getByRole('dialog', { name: 'New routine' });
    await editor.getByRole('button', { name: 'Next: Then' }).click();
    await editor.getByRole('radio', { name: 'Run a flow', exact: true }).click();
    await editor.getByRole('button', { name: /^Flow/ }).click();
    await page.getByRole('option', { name: 'Weekly report' }).click();
    await editor.getByRole('button', { name: 'Next: Name' }).click();
    await editor.getByLabel('Routine name').fill('Open the report');
    await editor.getByRole('button', { name: 'Add routine' }).click();
    await expect(editor).toHaveCount(0);

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('um_routines') ?? '[]'));
    const routine = stored.find((item) => item.name === 'Open the report');
    expect(routine.actions).toEqual([{ type: 'runFlow', params: { flowId: expect.any(String) } }]);
    expect(routine.actions[0].params.flowId).not.toBe('');
  });
});

test.describe('Flow review deep link', () => {
  test('?open=flows opens Settings at Flows and strips the param', async ({ page }) => {
    await loadWith(page, baseStorage());
    // Navigate to the real new-tab entry directly: the dev root redirect (/ →
    // /entries/index.html) drops query strings, so use the entry path.
    await page.goto('/entries/index.html?open=flows', { waitUntil: 'networkidle' });

    // The review action lands on the Flows tab of Settings.
    await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Flows', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // The param is consumed and removed so a refresh does not re-open the panel.
    const stillHasOpen = await page.evaluate(
      () => new URLSearchParams(location.search).has('open'),
    );
    expect(stillHasOpen).toBe(false);
  });

  test('a plain load without the param leaves Settings closed', async ({ page }) => {
    await loadWith(page, baseStorage());

    await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toHaveCount(0);
    const stillHasOpen = await page.evaluate(
      () => new URLSearchParams(location.search).has('open'),
    );
    expect(stillHasOpen).toBe(false);
  });
});
