// Real Habitudes screens, seeded only through the API on disposable documentation accounts.
import { expect } from '@playwright/test';

export async function captureTracking({ api, page, capture, t, today }) {
  const day = (offset) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  const active = await api('GET', '/tracking/trackers');
  const definitions = [
    { name: t('Mon équilibre', 'My daily balance'), fields: [
      { id: 'water', label: t('Eau bue', 'Water'), unit: 'L', goal: { target: 2, tolerance: 2 } },
      { id: 'walk', label: t('Prendre l’air', 'Go outside'), kind: 'boolean', goal: { mode: 'equals', target: true } },
    ] },
    { name: t('Lire & apprendre', 'Read & learn'), fields: [
      { id: 'reading', label: t('Temps de lecture', 'Reading time'), kind: 'duration', goal: { target: 20, tolerance: 20 } },
    ] },
    { name: t('Bouger chaque jour', 'Move every day'), fields: [
      { id: 'movement', label: t('Minutes actives', 'Active minutes'), kind: 'duration', goal: { target: 30, tolerance: 30 } },
    ] },
    { name: t('Faire le point', 'Weekly reflection'), frequency: 'weekly', fields: [
      { id: 'reflection', label: t('Bilan réalisé', 'Reflection completed'), kind: 'boolean', goal: { mode: 'equals', target: true } },
    ] },
    { name: t('Sorties du mois', 'Monthly outings'), frequency: 'monthly', fields: [
      { id: 'outings', label: t('Sorties', 'Outings'), goal: { target: 4, tolerance: 4 } },
    ] },
    { name: t('Lectures de l’année', 'Yearly reading'), frequency: 'yearly', fields: [
      { id: 'books', label: t('Livres lus', 'Books read'), goal: { target: 12, tolerance: 12 } },
    ] },
  ];
  const trackers = [];
  for (const definition of definitions) {
    const existing = active.find((tracker) => tracker.name === definition.name);
    trackers.push(existing ?? await api('POST', '/tracking/trackers', {
      frequency: 'daily', timezone: 'Europe/Paris', start_date: day(-35), ...definition,
    }));
  }
  for (let offset = -28; offset <= 0; offset++) {
    if (offset % 5 === 0 && offset !== 0) continue;
    const path = `/tracking/trackers/${trackers[0].id}/entries/${day(offset)}`;
    // Existing screenshots may have seeded this tracker already.
    if (day(offset) < trackers[0].start_date) continue;
    const entry = (await api('GET', path)).entry;
    await api('PUT', path, { expected_version: entry?.version ?? 0, complete: true,
      values: { water: 1 + (Math.abs(offset) % 3) / 2, walk: offset % 3 === 0 } });
    // Include complete, partial and missing days so screenshots explain every state.
    if (offset < 0 && offset % 2 === 0) {
      for (const [index, values] of [[1, { reading: offset % 3 === 0 ? 20 : 10 }], [2, { movement: 30 }]]) {
        if (index === 2 && offset % 3 !== 0) continue;
        const path = `/tracking/trackers/${trackers[index].id}/entries/${day(offset)}`;
        const entry = (await api('GET', path)).entry;
        await api('PUT', path, { expected_version: entry?.version ?? 0, complete: true, values });
      }
    }
  }
  const saved = new Set();
  for (let offset = -28; offset <= 0; offset++) {
    for (const [index, values] of [[3, { reflection: true }], [4, { outings: 3 }], [5, { books: 8 }]]) {
      const path = `/tracking/trackers/${trackers[index].id}/entries/${day(offset)}`;
      const occurrence = await api('GET', path);
      const key = `${index}:${occurrence.period_start}`;
      if (saved.has(key)) continue;
      saved.add(key);
      await api('PUT', path, { expected_version: occurrence.entry?.version ?? 0, complete: true, values });
    }
  }
  const ready = (selector) => async () => {
    await expect(page.locator(selector).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.tracking-loading')).toHaveCount(0, { timeout: 30_000 });
  };
  await page.setViewportSize({ width: 1360, height: 920 });
  await capture('tracking-today', '/tracking', ready('.tracking-occurrence'));
  await capture('tracking-editor', `/tracking?tab=trackers&edit=${trackers[0].id}`, ready('.tracking-field-editor'));
  const calendar = async () => {
    await ready('.tracking-day')();
    // Early in a month, show the prior month so the score scale has real examples.
    if (Number(today.slice(-2)) < 8) {
      await page.getByRole('button', { name: t('Mois précédent', 'Previous month'), exact: true }).click();
      await expect(page.locator(`[data-day="${day(-7)}"]`)).toBeVisible({ timeout: 30_000 });
      await page.locator(`[data-day="${day(-7)}"]`).click();
    }
    await expect(page.locator('.tracking-loading')).toHaveCount(0, { timeout: 30_000 });
  };
  await capture('tracking-calendar', '/tracking?tab=calendar', calendar);
  await capture('tracking-calendar-year', '/tracking?tab=calendar', async () => {
    await ready('.tracking-day')();
    await page.getByRole('button', { name: t('Année', 'Year'), exact: true }).click();
    await expect(page.locator('.tracking-mini-month')).toHaveCount(12);
  });
  await capture('tracking-statistics', '/tracking?tab=statistics', async () => {
    await page.locator('.tracking-stat-filters select').selectOption(trackers[0].id);
    await expect(page.locator('.tracking-trend').first()).toBeVisible({ timeout: 30_000 });
  });
  await capture('general-progress', '/tracking?tab=achievements', ready('.progression-hero'));
  await page.setViewportSize({ width: 390, height: 844 });
  await capture('tracking-today-mobile', '/tracking', ready('.tracking-occurrence'));
  await capture('tracking-calendar-mobile', '/tracking?tab=calendar', calendar);
  await capture('tracking-entry-mobile', '/tracking', async () => {
    await page.locator('.tracking-occurrence').filter({ hasText: definitions[1].name }).getByRole('button').click();
    await expect(page.locator('.tracking-duration')).toBeVisible({ timeout: 30_000 });
  });
  await page.setViewportSize({ width: 1360, height: 920 });
}
