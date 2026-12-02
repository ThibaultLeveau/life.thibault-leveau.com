import { expect } from "@playwright/test";
// Real Sport screens, seeded through the public API on disposable demo accounts.
export async function captureSport({ api, page, capture: takeScreenshot, t, today }) {
  const capture = (name, route) => takeScreenshot(name, route, async () => {
    const selector = route.startsWith('/settings') ? '.sport-settings' :
      route.includes('program=') ? '.sport-program-form' :
      route.includes('tab=training') ? '.sport-set' :
      route.includes('tab=statistics') ? '.sport-chart svg' :
      route.includes('tab=exercises') ? '.sport-exercise' :
      route.includes('tab=measurements') ? '.sport-measurement' :
      route.includes('tab=history') ? '.sport-history-row' : '.sport-workout';
    await expect(page.locator(selector).first()).toBeVisible({ timeout: 30_000 });
  });
  await api('PUT', '/sport/settings', {
    workouts_view: 'grid', workouts_mobile_view: 'list',
    exercises_mobile_view: 'list', measurements_mobile_view: 'list', rest_seconds: 90,
  });
  const exercise = async (q, kind) => (await api('GET', `/sport/exercises?kind=${kind}&q=${encodeURIComponent(q)}`)).items[0];
  const bench = await exercise(t('développé couché', 'bench press'), 'weight_reps');
  const squat = await exercise('squat', 'weight_reps');
  const burpees = await exercise('burpee', 'reps');
  const programs = await api('GET', '/sport/workouts');
  const create = async (name, entries, extra = {}) => programs.find(p => p.name === name) ?? api('POST', '/sport/workouts', { name, entries, ...extra });
  const program = await create(t('Force et régularité', 'Strength and consistency'), [
    { exercise_id: bench.id, sets: 3, target: { weight_kg: 40, reps: 10 } },
    { exercise_id: squat.id, sets: 3, target: { weight_kg: 50, reps: 8 } },
  ], { notes: t('Un rythme régulier. Des progrès durables.', 'A steady rhythm. Lasting progress.') });
  await create(t('Renforcement complet', 'Full body strength'), [
    { exercise_id: squat.id, sets: 4, target: { weight_kg: 50, reps: 8 } },
    { exercise_id: bench.id, sets: 3, target: { weight_kg: 35, reps: 12 } },
  ], { notes: t('Une base solide pour toute la semaine.', 'A strong foundation for the week.') });
  const race = new Date(`${today}T12:00:00Z`); race.setUTCDate(race.getUTCDate() + 42);
  await create('HYROX · Endurance', [{ exercise_id: burpees.id, sets: 4, target: { reps: 15 } }], {
    context: 'hyrox', competition_date: race.toISOString().slice(0, 10),
    notes: t('Travailler la cadence et la récupération.', 'Build pace and recovery.'),
  });
  let active = await api('GET', '/sport/sessions/active');
  const history = await api('GET', '/sport/sessions?limit=1');
  if (!history.items.length && !active) {
    let completed = await api('POST', '/sport/sessions', { workout_id: program.id, expected_version: program.version });
    completed = await api('PUT', `/sport/sessions/${completed.id}/sets/0/0`, {
      expected_version: completed.version, values: { weight_kg: 40, reps: 10 },
    });
    await api('PUT', `/sport/sessions/${completed.id}/finish`, { expected_version: completed.version, outcome: 'completed' });
  }
  if (!active) active = await api('POST', '/sport/sessions', { workout_id: program.id, expected_version: program.version });
  if (!active.sets.length) active = await api('PUT', `/sport/sessions/${active.id}/sets/0/0`, {
    expected_version: active.version, values: { weight_kg: 42.5, reps: 10 },
  });
  await api('PUT', `/sport/sessions/${active.id}/rest`, { expected_version: active.version });
  const measurements = await api('GET', '/sport/measurements');
  for (const offset of [-14, -7, 0]) {
    const date = new Date(`${today}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + offset);
    const measured_on = date.toISOString().slice(0, 10);
    if (!measurements.some(item => item.measured_on === measured_on)) await api('POST', '/sport/measurements', {
      measured_on, weight_kg: 75 + Math.abs(offset) / 14, waist_cm: 84 + Math.abs(offset) / 7,
    });
  }
  await page.setViewportSize({ width: 1360, height: 920 });
  for (const [name, route] of [
    ['sport-programs', '/sport'],
    ['sport-editor', `/sport?tab=workouts&program=${program.id}`],
    ['sport-training', '/sport?tab=training'],
    ['sport-catalogue', '/sport?tab=exercises'],
    ['sport-measurements', '/sport?tab=measurements'],
    ['sport-statistics', '/sport?tab=statistics'],
    ['sport-history', '/sport?tab=history'],
    ['sport-settings', '/settings?application=sport'],
  ]) await capture(name, route);
  await page.setViewportSize({ width: 390, height: 664 });
  await capture('sport-programs-mobile', '/sport');
  await capture('sport-training-mobile', '/sport?tab=training');
  await api('PUT', '/preferences', { theme: 'dark' });
  await page.setViewportSize({ width: 320, height: 664 });
  await capture('sport-programs-dark-mobile', '/sport');
  await capture('sport-training-dark-mobile', '/sport?tab=training');
  await api('PUT', '/preferences', { theme: 'light' });
  await page.setViewportSize({ width: 1360, height: 920 });
}
