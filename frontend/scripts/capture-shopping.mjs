// Real shopping screens, seeded exclusively on synthetic documentation accounts.
export async function captureShopping({ api, page, capture, t }) {
  const previousViewport = page.viewportSize();
  const ingredient = async (q) => (await api('GET', `/recipes/ingredients?q=${encodeURIComponent(q)}`)).items[0];
  const tomato = await ingredient('tomate'), rice = await ingredient('riz basmati'), eggs = await ingredient('oeuf');
  let list = await api('POST', '/recipes/lists', {
    title: t('Courses du week-end', 'Weekend shopping'), items: [
      { ingredient_id: tomato.id, quantity: '6', unit: 'u' },
      { ingredient_id: eggs.id, quantity: '6', unit: 'u' },
      { ingredient_id: rice.id, quantity: '500', unit: 'g' },
      { name: t('Pain au levain', 'Sourdough bread'), quantity: '1', unit: 'u' },
      { name: t('Savon pour les mains', 'Hand soap'), quantity: '2', unit: 'u' },
    ],
  });
  list = await api('PUT', `/recipes/lists/${list.id}/items/${list.items[1].id}/check`, { expected_version: list.version, checked: true });
  await api('POST', '/recipes/lists', { title: t('Dîner entre amis', 'Dinner with friends'), items: [
    { ingredient_id: tomato.id, quantity: '8', unit: 'u' }, { ingredient_id: rice.id, quantity: '400', unit: 'g' },
  ] });
  let finished = await api('POST', '/recipes/lists', { title: t('Les essentiels de la maison', 'Household essentials'), items: [
    { name: t('Lessive', 'Laundry detergent'), quantity: '1', unit: 'u' },
  ] });
  finished = await api('PUT', `/recipes/lists/${finished.id}/items/${finished.items[0].id}/check`, { expected_version: finished.version, checked: true });
  finished = await api('PUT', `/recipes/lists/${finished.id}/complete`, { expected_version: finished.version, completed: true });
  const template = await api('POST', `/recipes/lists/${list.id}/copy`, { expected_version: list.version, kind: 'template', title: t('Mes essentiels', 'My essentials') });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await capture('recipes-lists', '/recipes?tab=lists');
  await capture('recipes-list', `/recipes?tab=lists&id=${list.id}`);
  await capture('recipes-template', `/recipes?tab=templates&id=${template.id}`);
  await capture('recipes-shopping-desktop', `/recipes?tab=lists&id=${list.id}&shop=1`);
  await capture('recipes-archives', '/recipes?tab=archives');
  await capture('recipes-finished', `/recipes?tab=archives&id=${finished.id}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await capture('recipes-lists-mobile', '/recipes?tab=lists');
  await capture('recipes-list-mobile', `/recipes?tab=lists&id=${list.id}`);
  await capture('recipes-shopping-mobile', `/recipes?tab=lists&id=${list.id}&shop=1`);
  await capture('recipes-finished-mobile', `/recipes?tab=archives&id=${finished.id}`);
  if (previousViewport) await page.setViewportSize(previousViewport);
}
