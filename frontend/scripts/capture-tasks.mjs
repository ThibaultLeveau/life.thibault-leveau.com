import { expect } from '@playwright/test';

// Only synthetic accounts supplied by capture-documentation.sh.
export async function captureTasks({ api, page, capture, t, today, data }) {
  let space = data?.space;
  if (!space) {
    space = await api('POST', '/workspaces', { name: t('Mon quotidien', 'My everyday life'), color: '#398b78',
      description: t('Faire de la place à ce qui compte.', 'Make room for what matters.') });
    const section = await api('POST', `/workspaces/${space.id}/sections`, { name: t('Cette semaine', 'This week'), color: '#398b78' });
    const label = await api('POST', `/workspaces/${space.id}/labels`, { name: t('Personnel', 'Personal'), color: '#398b78' });
    for (const [i, title] of [t('Préparer le week-end', 'Plan the weekend'), t('Lire vingt pages', 'Read twenty pages'),
      t('Réserver le rendez-vous', 'Book the appointment'), t('Faire le point sur le budget', 'Review the budget'),
      t('Planifier la semaine', 'Plan the week')].entries())
      await api('POST', '/tasks', { workspace_id: space.id, section_id: section.id, title, due_date: today,
        description: i === 0 ? t('Choisir une balade et réserver une table.', 'Pick a walk and book a table.') : '',
        priority: i === 0 ? 2 : 4, label_ids: i === 0 ? [label.id] : [] });
  }
  await api('PUT', '/agenda/view', { period: 'today', workspace_id: space.id, include_overdue: true, show_completed: false });
  const ready = () => expect(page.locator('[data-task-id]').first()).toBeVisible({ timeout: 60_000 });
  await api('PUT', `/workspaces/${space.id}/view`, { layout: 'list', show_completed: true });
  await capture('tasks-list', `/tasks?space=${space.id}`, ready);
  await api('PUT', `/workspaces/${space.id}/view`, { layout: 'board', show_completed: true });
  await capture('tasks-board', `/tasks?space=${space.id}`, ready);
  const recurring = await api('POST', '/tasks', { workspace_id: space.id,
    title: t('Arroser les plantes', 'Water the plants'), due_date: today,
    recurrence: { rrule: 'FREQ=WEEKLY', start_date: today } });
  await capture('tasks-reschedule', `/tasks?space=${space.id}`, async () => {
    await ready();
    await page.locator(`[data-task-id="${recurring.id}"]`).getByRole('button', {
      name: `${t('Actions :', 'Actions:')} ${recurring.title}`, exact: true }).click();
    await page.getByRole('menuitem', { name: t('Replanifier', 'Reschedule'), exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
  await page.keyboard.press('Escape');

  await capture('tasks-agenda', '/tasks?view=agenda', ready);
  await capture('tasks-agenda-selection', '/tasks?view=agenda', async () => {
    await ready();
    await page.getByRole('button', { name: t('Sélectionner', 'Select'), exact: true }).click();
    for (const row of (await page.locator('[data-task-id]').all()).slice(0, 2)) await row.getByRole('checkbox').click();
    await expect(page.locator('.task-selection-bar')).toBeVisible();
  });
  await page.setViewportSize({ width: 320, height: 680 });
  await capture('tasks-agenda-mobile', '/tasks?view=agenda', ready);
  await api('PUT', `/workspaces/${space.id}/view`, { layout: 'list' });
  await capture('tasks-list-mobile', `/tasks?space=${space.id}`, ready);
  await api('PUT', '/preferences', { theme: 'dark' });
  await api('PUT', `/workspaces/${space.id}/view`, { layout: 'board' });
  await capture('tasks-board-mobile', `/tasks?space=${space.id}`, ready);
  await api('PUT', '/preferences', { theme: 'light' });
  await page.setViewportSize({ width: 1360, height: 920 });
  await capture('tasks-settings', '/settings?application=tasks');
  await api('POST', '/tasks', { workspace_id: space.id, title: t('Préparer le CV', 'Review the résumé') });
  await capture('tasks-search', `/tasks?view=search&q=${t('preparer le cv', 'resume')}`, ready);
  await capture('tasks-import', `/tasks?space=${space.id}`, async () => {
    await page.getByRole('button', { name: t('Afficher', 'Show'), exact: true }).click();
    await page.getByRole('button', { name: t('Importer des tâches', 'Import tasks'), exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').fill(t('Préparer le CV\nRelire la lettre', 'Prepare the CV\nReview the letter'));
    await dialog.getByRole('button', { name: t('Vérifier l’import', 'Review import'), exact: true }).click();
    await expect(dialog.getByRole('heading', { level: 3 })).toBeFocused();
  });
  page.once('dialog', (prompt) => prompt.accept());
  await page.keyboard.press('Escape');
}
