/**
 * Tasks widget end-to-end tests.
 *
 * Covers (all offline, no Google):
 *  1. Pending tasks render in the compact card.
 *  2. The header plus opens the New task dialog; tasks are added there, with
 *     optional notes, and the expanded view shows them as row details.
 *  3. Completed tasks stay on the card, struck, under a Completed label.
 *  4. The expand button opens the expanded view with a Google / Local rail.
 *  5. The rail switches between Google and Local categories.
 *  6. Clicking a checkbox (by role) toggles a task to completed and back.
 *  7. Double-click edits the title.
 *  8. Hover + delete removes a task.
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
    // Each row leads with a real checkbox whose accessible name is its state.
    await expect(page.getByRole('checkbox', { name: 'Mark as done' })).toHaveCount(2);
  });

  test('the header plus opens the New task dialog and adds a task with notes', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    await page.getByRole('button', { name: 'Add task', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: 'New task' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Task' }).fill('New task');
    await dialog.getByRole('textbox', { name: 'Note' }).fill('Oat, not dairy');
    await dialog.getByRole('button', { name: 'Add task', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByText('New task')).toBeVisible();

    // The expanded row carries the notes as a detail line.
    const expanded = await openExpanded(page);
    await expect(expanded.getByText('Oat, not dairy')).toBeVisible();
    // No inline add bar in the expanded view any more.
    await expect(expanded.getByPlaceholder('Add a local task')).toHaveCount(0);
  });

  test('the expanded Add button opens the same New task dialog', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    const expanded = await openExpanded(page);
    await expanded.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible();
  });

  test('one-line rows are 30px with the circle, title and date on one line', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk', false, { due: '2020-01-02' }), localTask('t2', 'Call mom')],
    }));
    const row = page.locator('.um-task-row').filter({ hasText: 'Buy milk' });
    expect(Math.round((await row.boundingBox()).height)).toBe(30);
    const middle = async (at) => { const b = await at.boundingBox(); return b.y + b.height / 2; };
    const title = await middle(row.locator('.um-task-row__title'));
    expect(Math.abs(title - await middle(row.locator('.um-check')))).toBeLessThan(1.5);
    expect(Math.abs(title - await middle(row.locator('.um-task-row__due')))).toBeLessThan(1.5);
  });

  test('ticking a task keeps it on the card as done, under Completed', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [
        localTask('t1', 'Buy milk'),
        localTask('t2', 'Call mom'),
      ],
    }));

    const row = page.locator('.um-task-row').filter({ hasText: 'Buy milk' });
    await row.getByRole('checkbox', { name: 'Mark as done' }).click();

    // The row stays, struck and checked, and the Completed label appears.
    await expect(row).toBeVisible();
    await expect(row.getByRole('checkbox')).toBeChecked();
    await expect(page.locator('.um-task-section')).toContainText('Completed');

    // Unticking moves it back to the pending list.
    await row.getByRole('checkbox', { name: 'Mark as not done' }).click();
    await expect(page.getByRole('checkbox', { name: 'Mark as done' })).toHaveCount(2);
  });

  test('Edit task updates title, notes and due date from the expanded view', async ({ page }) => {
    await loadWith(page, baseStorage({
      local_tasks: [localTask('t1', 'Buy milk')],
    }));

    const expanded = await openExpanded(page);
    const row = expanded.locator('.um-task-row').filter({ hasText: 'Buy milk' });
    await row.hover();
    await row.getByRole('button', { name: 'Edit task' }).click();

    const dialog = page.getByRole('dialog', { name: 'Edit task' });
    await expect(dialog.getByRole('textbox', { name: 'Task' })).toHaveValue('Buy milk');
    await dialog.getByRole('textbox', { name: 'Task' }).fill('Buy oat milk');
    await dialog.getByRole('textbox', { name: 'Note' }).fill('Barista edition');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toHaveCount(0);

    await expect(expanded.getByText('Buy oat milk')).toBeVisible();
    await expect(expanded.getByText('Barista edition')).toBeVisible();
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

    await expanded.getByRole('checkbox', { name: 'Mark as done' }).click();
    await expect(expanded.getByRole('checkbox', { name: 'Mark as not done' })).toBeVisible();
    await expect(expanded.getByText('Completed')).toBeVisible();

    await expanded.getByRole('checkbox', { name: 'Mark as not done' }).click();
    await expect(expanded.getByRole('checkbox', { name: 'Mark as done' })).toBeVisible();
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

    await expect(page.locator('.um-task-row').filter({ hasText: 'Call mom' })).toHaveCount(0);
    await expect(page.getByText('Buy milk')).toBeVisible();
    // Delete shows an Undo toast.
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  });
});
