/**
 * Tasks widget end-to-end tests.
 *
 * Covers (all offline, no Google):
 *  1. Pending tasks render in the compact card.
 *  2. Quick-add adds a task.
 *  3. The expand button opens the expanded view with a Google / Local rail.
 *  4. The rail switches between Google and Local categories.
 *  5. Clicking a checkbox toggles a task to completed and back.
 *  6. Double-click edits the title.
 *  7. Hover + delete removes a task.
 *
 * Out of scope (by design): Google Tasks live sync and OAuth, which need the
 * extension runtime and a real Google account.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// ── Helpers ───────────────────────────────────────────────────────────────────

/** A local task in the shape produced by createLocalTask (listId "local"). */
function localTask(id, title, completed = false, extra = {}) {
  return {
    id,
    title,
    completed,
    due: null,
    notes: null,
    listId: 'local',
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  };
}

/** Base localStorage seeds for a clean dark-mode canvas with a Tasks widget. */
function baseStorage(extra = {}) {
  return {
    showWidgets: 'true',
    app_mode: 'dark',
    language: 'en',
    undistracted_settings: { state: { quickTourSeenVersion: '5.0.0' }, version: 0 },
    widget_instances: {
      state: { instances: [{ id: 'tasks', type: 'tasks' }], widgetSettings: {} },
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
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
}

/** Open the Tasks expanded view and return its dialog locator. */
async function openExpanded(page) {
  await page.getByRole('button', { name: 'Open tasks' }).click();
  const expanded = page.getByRole('dialog', { name: 'Tasks' });
  await expect(expanded).toBeVisible();
  return expanded;
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Tasks widget', () => {
  test('pending tasks render in the compact card', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [
        localTask('t1', 'Buy milk'),
        localTask('t2', 'Call mom'),
      ],
    }));

    await expect(page.getByText('Buy milk')).toBeVisible();
    await expect(page.getByText('Call mom')).toBeVisible();
  });

  test('quick-add adds a task via Enter', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    await page.locator('.um-task-addrow').click();
    const input = page.locator('.um-task-addrow__input');
    await input.fill('New task');
    await input.press('Enter');

    await expect(page.getByText('New task')).toBeVisible();
  });

  test('expand opens the expanded view with a Google and Local rail', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    const expanded = await openExpanded(page);
    await expect(expanded.getByRole('button', { name: /^Google/ })).toBeVisible();
    await expect(expanded.getByRole('button', { name: /^Local/ })).toBeVisible();
  });

  test('rail switches to Google and back to Local', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    const expanded = await openExpanded(page);

    // Google is unconnected in the harness: the pane shows the connect prompt.
    await expanded.getByRole('button', { name: /^Google/ }).click();
    await expect(expanded.getByRole('button', { name: 'Connect Google Tasks' })).toBeVisible();

    // Back to Local: the local task list reappears.
    await expanded.getByRole('button', { name: /^Local/ }).click();
    await expect(expanded.getByText('Buy milk')).toBeVisible();
  });

  test('checkbox toggles a task to completed and back', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    const expanded = await openExpanded(page);

    await expanded.getByLabel('Mark as done').click();
    await expect(expanded.getByLabel('Mark as not done')).toBeVisible();
    await expect(expanded.getByText('Completed')).toBeVisible();

    await expanded.getByLabel('Mark as not done').click();
    await expect(expanded.getByLabel('Mark as done')).toBeVisible();
  });

  test('double-click edits the title', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    await page.getByRole('button', { name: 'Buy milk' }).dblclick();
    const editInput = page.getByLabel('Edit task');
    await editInput.fill('Buy oat milk');
    await editInput.press('Enter');

    await expect(page.getByRole('button', { name: 'Buy oat milk' })).toBeVisible();
    await expect(page.getByText('Buy milk')).toHaveCount(0);
  });

  test('hover + delete removes a task', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [
        localTask('t1', 'Buy milk'),
        localTask('t2', 'Call mom'),
      ],
    }));

    const row = page.locator('.um-task-row').filter({ hasText: 'Call mom' });
    await row.hover();
    await row.getByRole('button', { name: 'Delete task' }).click();

    await expect(page.getByText('Call mom')).toHaveCount(0);
    await expect(page.getByText('Buy milk')).toBeVisible();
  });
});
