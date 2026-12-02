// Real Cuisine screens on disposable documentation accounts; no external import call.
import { captureShopping } from './capture-shopping.mjs';

export async function captureRecipes({ api, page, capture, t }) {
  const ingredient = async (q) => (await api('GET', `/recipes/ingredients?q=${encodeURIComponent(q)}`)).items[0];
  const rice = await ingredient('riz basmati'), tomato = await ingredient('tomate'), oil = await ingredient('olive');
  const items = [
    { ingredient_id: rice.id, quantity: '300', unit: 'g' },
    { ingredient_id: tomato.id, quantity: '4', unit: 'u' },
    { ingredient_id: oil.id, quantity: '2', unit: 'tbsp' },
  ];
  const titles = [
    t('Riz aux tomates rôties', 'Rice with roasted tomatoes'),
    t('La soupe du dimanche', 'Sunday soup'),
    t('Salade de saison', 'Seasonal salad'),
    t('Gratin de légumes', 'Vegetable gratin'),
  ];
  let recipe;
  for (const [i, title] of titles.entries()) {
    const created = await api('POST', '/recipes/recipes', {
      title, servings: 4, items,
      instructions: t('Faire revenir les légumes dans l’huile d’olive. Ajouter le riz et laisser cuire doucement.', 'Sauté the vegetables in olive oil. Add the rice and cook gently.'),
      sections: [{ title: t('Pour servir', 'To serve'), text: t('Ajouter quelques feuilles de basilic et servir bien chaud.', 'Add a few basil leaves and serve warm.') }],
    });
    if (i === 0) recipe = created;
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await capture('recipes-catalogue', '/recipes');
  await capture('recipes-detail', `/recipes?tab=recipes&id=${recipe.id}`);
  await capture('recipes-editor', `/recipes?tab=recipes&id=${recipe.id}&edit=1`);
  await capture('recipes-web-import', '/recipes?import=web');
  await page.setViewportSize({ width: 320, height: 844 });
  await capture('recipes-catalogue-mobile', '/recipes');
  await capture('recipes-detail-mobile', `/recipes?tab=recipes&id=${recipe.id}`);
  await capture('recipes-editor-mobile', `/recipes?tab=recipes&id=${recipe.id}&edit=1`);
  await capture('recipes-web-import-mobile', '/recipes?import=web');
  await api('PUT', '/preferences', { theme: 'dark' });
  await capture('recipes-catalogue-dark', '/recipes');
  await api('PUT', '/preferences', { theme: 'light' });
  await captureShopping({ api, page, capture, t });
}
