import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export async function captureAgenda({api, page, capture, t}) {
  await api('PUT', '/applications/agenda', {enabled: true});
  const space = await api('POST', '/workspaces', {name: t('Projet maison', 'Home project')});
  const tasks = [];
  for (const title of [t('Relire le dossier', 'Review the proposal'), t('Préparer la présentation', 'Prepare the presentation')]) {
    tasks.push(await api('POST', '/tasks', {workspace_id: space.id, title}));
  }
  const mainTitle = t('Travail de fond', 'Focused work');
  const samples = [
    [mainTitle, 'work', '2026-03-23', '09:00', '11:00'],
    [t('Déjeuner avec Camille', 'Lunch with Camille'), 'appointment', '2026-03-23', '12:00', '13:00'],
    [t('Rendez-vous chez le dentiste', 'Dentist appointment'), 'appointment', '2026-03-24', '10:00', '11:00'],
    [t('Écriture', 'Writing'), 'work', '2026-03-25', '09:00', '11:00'],
    [t('Point sur le projet', 'Project catch-up'), 'appointment', '2026-03-26', '11:00', '12:00'],
    [t('Bilan de la semaine', 'Weekly review'), 'work', '2026-03-27', '14:00', '15:30'],
  ];
  for (const [index, [title, kind, date, start_time, end_time]] of samples.entries()) {
    await api('POST', '/agenda/entries', {id: randomUUID(), title, kind, date, start_time, end_time,
      timezone: 'Europe/Paris', recurrence: index === 0 ? {frequency: 'weekly', weekdays: [0]} : null,
      task_ids: index === 0 ? tasks.map(task => task.id) : []});
  }
  await capture('agenda-week', '/agenda?date=2026-03-23&view=week', async () => {
    await expect(page.locator('.agenda-event')).toHaveCount(samples.length);
  });
  await page.locator('.agenda-event').filter({has: page.getByText(mainTitle, {exact:true})}).click();
  await capture('agenda-block', null, async () => {
    await expect(page.locator('.agenda-assigned > .agenda-task-list li')).toHaveCount(2);
  });
  await page.getByRole('dialog').getByRole('button', {name: t('Modifier l’entrée','Edit entry')}).click();
  await page.getByRole('combobox', {name: t('Appliquer à','Apply to'), exact:true}).selectOption('series');
  await capture('agenda-repeat', null, async () => {await expect(page.locator('.agenda-weekdays')).toBeVisible()});
  await page.keyboard.press('Escape');
  await capture('agenda-plan-task', `/tasks?space=${space.id}&task=${tasks[0].id}`, async () => {
    await expect(page.getByRole('dialog').getByRole('button', {name:t('Planifier','Schedule'),exact:true})).toBeVisible();
  });
  await page.keyboard.press('Escape');
  await api('PUT', '/preferences', {theme:'dark'});
  await page.setViewportSize({width:320,height:844});
  await capture('agenda-mobile', '/agenda?date=2026-03-23', async () => {
    await expect(page.locator('.agenda-event')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
  await api('PUT', '/preferences', {theme:'light'});
  await page.setViewportSize({width:1360,height:920});
}
