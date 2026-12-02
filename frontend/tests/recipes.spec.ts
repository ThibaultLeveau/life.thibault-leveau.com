import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import type { Recipe, ShoppingList } from "../src/apps/recipes/types";

let auth: BrowserContext,
  cookies: Awaited<ReturnType<BrowserContext["cookies"]>>,
  headers: Record<string, string>;
let recipe: Recipe, shopping: ShoppingList, template: ShoppingList;
const stamp = Date.now();
const recipeName = `Risotto du jardin ${stamp}`,
  listName = `Panier du samedi ${stamp}`,
  templateName = `Mes essentiels ${stamp}`;
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => {
  auth = await browser.newContext({
    baseURL: process.env.LIFE_E2E_URL ?? "http://127.0.0.1:18106",
  });
  const login = await auth.request.post("/api/v1/auth/session", {
    data: {
      username: process.env.LIFE_E2E_USERNAME ?? "browser-test",
      password: process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password",
    },
  });
  expect(login.ok()).toBeTruthy();
  headers = { "X-CSRF-Token": (await login.json()).csrf_token };
  cookies = await auth.cookies();
  for (const id of ["recipes", "tracking"])
    expect(
      (
        await auth.request.put(`/api/v1/applications/${id}`, {
          headers,
          data: { enabled: true },
        })
      ).ok(),
    ).toBeTruthy();
  await auth.request.put("/api/v1/preferences", {
    headers,
    data: { locale: "fr", theme: "light" },
  });
});
test.beforeEach(async ({ page }) => {
  await page.context().addCookies(cookies);
});
test.afterAll(async () => {
  await auth?.request.put("/api/v1/preferences", {
    headers,
    data: { locale: "fr", theme: "light" },
  });
  await auth?.close();
});
async function tab(page: Page, name: string) {
  if (!(await page.locator(".application-sidebar").isVisible()))
    await page
      .getByRole("button", { name: "Ouvrir la navigation", exact: true })
      .click();
  await page
    .locator(".application-sidebar")
    .getByRole("button", { name, exact: true })
    .click();
}
async function addIngredient(
  page: Page,
  name: string,
  amount: string,
  unit: string,
  custom = false,
) {
  const panel = page.locator(".recipes-add-panel");
  if ((await panel.count()) && !(await panel.getAttribute("open"))) {
    if (!(await panel.evaluate((el) => (el as HTMLDetailsElement).open)))
      await panel.locator(":scope > summary").click();
  }
  const picker = page.locator(".recipes-picker");
  await picker.getByRole("searchbox").fill(name);
  if (custom) {
    await picker.getByLabel("Unité", { exact: true }).selectOption(unit);
    await picker
      .getByRole("button", {
        name: `Créer « ${name} » dans mon catalogue`,
        exact: true,
      })
      .click();
  } else
    await picker
      .locator(".recipes-suggestions")
      .getByRole("button", { name: new RegExp(`^${name} `) })
      .first()
      .click();
  await picker.getByLabel("Quantité", { exact: true }).fill(amount);
  await picker.getByLabel("Unité", { exact: true }).selectOption(unit);
  await picker.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(picker.getByRole("searchbox")).toHaveValue("");
  await expect(picker.getByRole("searchbox")).toBeFocused();
}
async function currentList(
  page: Page,
  id = shopping.id,
): Promise<ShoppingList> {
  return (await page.request.get(`/api/v1/recipes/lists/${id}`)).json();
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test("recette, catalogue bilingue, ingrédient inconnu et portions calculées", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/recipes");
  await page
    .getByRole("button", { name: "Nouvelle recette", exact: true })
    .click();
  await page.getByLabel("Nom", { exact: true }).fill(recipeName);
  await page.getByLabel("Nombre de personnes", { exact: true }).fill("2");
  await addIngredient(page, "Riz basmati", "150", "g");
  await addIngredient(page, "Tomate", "2", "u");
  await addIngredient(page, `Épice du jardin ${stamp}`, "0.5", "tsp", true);
  await addIngredient(page, "Lait", "250", "ml");
  await addIngredient(page, "Sel", "100", "mg");
  await addIngredient(page, "Huile d’olive", "1.5", "tbsp");
  await page
    .getByLabel("Préparation", { exact: true })
    .fill(
      "Faire revenir les tomates. Ajouter le riz et laisser mijoter doucement.",
    );
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: recipeName, exact: true }),
  ).toBeVisible();
  recipe = (
    await (
      await page.request.get(
        `/api/v1/recipes/recipes?q=${encodeURIComponent(recipeName)}`,
      )
    ).json()
  ).items[0];
  expect(recipe.items).toHaveLength(6);
  expect(recipe.base_servings).toBe(2);
  expect(recipe.items.map((item) => item.unit)).toEqual([
    "g",
    "u",
    "tsp",
    "ml",
    "mg",
    "tbsp",
  ]);
  await page.reload();
  await expect(page.locator(".recipes-ingredient-list")).toContainText(
    "c. à café",
  );
  await expect(page.locator(".recipes-ingredient-list")).toContainText(
    "c. à soupe",
  );
  await page.getByLabel("Nombre de personnes", { exact: true }).fill("6");
  await expect(
    page
      .locator(".recipes-ingredient-list")
      .getByText("450 g", { exact: true }),
  ).toBeVisible();
  expect(
    (
      await (
        await page.request.get(`/api/v1/recipes/recipes/${recipe.id}`)
      ).json()
    ).items[0].quantity,
  ).toBe("150.000000");
  await page.screenshot({
    path: info.outputPath("recipes-desktop.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("liste, import, cumul exact, achats partiels et fin des courses", async ({
  page,
}, info) => {
  await page.goto("/recipes?tab=lists");
  await page
    .getByRole("button", { name: "Nouvelle liste", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Nom", { exact: true })
    .fill(listName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: listName, exact: true }),
  ).toBeVisible();
  await addIngredient(page, "Riz basmati", "50", "g");
  const freeInput = page.locator(".recipes-picker").getByRole("searchbox");
  await freeInput.fill(`Piles AA ${stamp}`);
  await freeInput.press("Enter");
  await expect(freeInput).toHaveValue("");
  await page
    .getByRole("button", { name: "Importer une recette", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Rechercher", { exact: true }).fill(recipeName);
  await dialog.getByRole("button", { name: new RegExp(recipeName) }).click();
  await dialog.getByLabel("Nombre de personnes", { exact: true }).fill("4");
  await dialog
    .getByRole("button", { name: "Importer les ingrédients", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  shopping = (
    await (
      await page.request.get(
        `/api/v1/recipes/lists?q=${encodeURIComponent(listName)}`,
      )
    ).json()
  ).items[0];
  expect(shopping.items).toHaveLength(7);
  expect(
    shopping.items.find((i) => i.name === `Piles AA ${stamp}`)?.ingredient_id,
  ).toBeNull();
  expect(
    Number(shopping.items.find((i) => i.name === "Riz basmati")!.quantity),
  ).toBe(350);
  await page.getByRole("button", { name: "Au magasin", exact: true }).click();
  const rice = page
    .locator(".recipes-shopping-item")
    .filter({ hasText: "Riz basmati" });
  await rice.locator(".recipes-check-line").click();
  await expect(rice.getByRole("checkbox")).toBeChecked();
  await addIngredient(page, "Riz basmati", "20", "g");
  await expect(rice.getByRole("checkbox")).not.toBeChecked();
  await expect(rice).toContainText("Déjà pris : 350 g · total : 370 g");
  await page.setViewportSize({ width: 320, height: 812 });
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("shopping-mobile.png"),
    fullPage: true,
  });
  for (const item of (await currentList(page)).items) {
    const row = page
      .locator(".recipes-shopping-item")
      .filter({ hasText: item.name });
    if (!(await row.getByRole("checkbox").isChecked())) {
      await row.locator(".recipes-check-line").click();
      await expect(row.getByRole("checkbox")).toBeChecked();
    }
  }
  await expect(page.locator("#recipes-finish")).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Terminer les courses", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Terminer les courses", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Rouvrir la liste", exact: true }),
  ).toBeVisible();
  shopping = await currentList(page);
  expect(shopping.completed_at).toBeTruthy();
  expect(shopping.archived_at).toBeTruthy();
  expect(new URL(page.url()).searchParams.get("tab")).toBe("archives");
  expect(
    (
      await (
        await page.request.get(
          `/api/v1/recipes/lists?q=${encodeURIComponent(listName)}`,
        )
      ).json()
    ).total,
  ).toBe(0);
  await page.getByRole("button", { name: "Retour", exact: true }).click();
  await expect(
    page.locator(".recipes-shopping-card").filter({ hasText: listName }),
  ).toBeVisible();
  await page
    .locator(".recipes-shopping-card")
    .filter({ hasText: listName })
    .click();
  expect(shopping.items.every((i) => i.checked)).toBe(true);
});

test("modèle depuis une ancienne liste, copie vierge et modèle manuel", async ({
  page,
}) => {
  await page.goto(`/recipes?tab=lists&id=${shopping.id}`);
  await page.locator(".recipes-list-actions > summary").click();
  await page
    .getByRole("button", { name: "Enregistrer comme modèle", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Nom", { exact: true })
    .fill(templateName);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: templateName, exact: true }),
  ).toBeVisible();
  template = (
    await (
      await page.request.get(
        `/api/v1/recipes/lists?kind=template&q=${encodeURIComponent(templateName)}`,
      )
    ).json()
  ).items[0];
  expect(template.items.every((i) => Number(i.purchased_quantity) === 0)).toBe(
    true,
  );
  await page
    .getByRole("button", { name: "Créer une liste", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Nom", { exact: true })
    .fill(`Prochain panier ${stamp}`);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: `Prochain panier ${stamp}`,
      exact: true,
    }),
  ).toBeVisible();
  shopping = (
    await (
      await page.request.get(
        `/api/v1/recipes/lists?q=${encodeURIComponent(`Prochain panier ${stamp}`)}`,
      )
    ).json()
  ).items[0];
  expect(shopping.completed_at).toBeNull();
  expect(shopping.items.every((i) => !i.checked)).toBe(true);
  await tab(page, "Mes modèles");
  await page
    .getByRole("button", { name: "Nouveau modèle", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Nom", { exact: true })
    .fill(`Petit déjeuner ${stamp}`);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: `Petit déjeuner ${stamp}`, exact: true }),
  ).toBeVisible();
  await addIngredient(page, "Œuf", "6", "u");
  await expect(page.locator(".recipes-shopping-item")).toContainText("Œuf");
});

test("erreur réseau visible, reprise, clavier et désactivation sans perte", async ({
  page,
}) => {
  await page.goto(`/recipes?tab=lists&id=${shopping.id}&shop=1`);
  const row = page
    .locator(".recipes-shopping-item")
    .filter({ hasText: "Riz basmati" });
  await page.route(
    /\/api\/v1\/recipes\/lists\/[^/]+\/items\/[^/]+\/check$/,
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ detail: "synthetic outage" }),
      }),
    { times: 1 },
  );
  await row.locator(".recipes-check-line").click();
  await expect(page.getByRole("alert")).toContainText("indisponible");
  await expect(row.getByRole("checkbox")).not.toBeChecked();
  await row.getByRole("checkbox").focus();
  await page.keyboard.press("Space");
  await expect(row.getByRole("checkbox")).toBeChecked();
  shopping = await currentList(page);
  await page.request.put("/api/v1/applications/recipes", {
    headers,
    data: { enabled: false },
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: /est désactivée/ }),
  ).toBeVisible();
  expect(
    (await page.request.get(`/api/v1/recipes/lists/${shopping.id}`)).status(),
  ).toBe(403);
  await page.request.put("/api/v1/applications/recipes", {
    headers,
    data: { enabled: true },
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: shopping.title, exact: true }),
  ).toBeVisible();
  expect(await currentList(page)).toEqual(shopping);

  // A second device wins: reject the stale checkbox, then explicitly discard
  // the local ingredient draft when reloading the current server version.
  await page.locator(".recipes-add-panel > summary").click();
  const pending = page.locator(".recipes-picker").getByRole("searchbox");
  await pending.fill("Brouillon non enregistré");
  const renamed = await page.request.put(
    `/api/v1/recipes/lists/${shopping.id}`,
    {
      headers,
      data: {
        title: `Panier synchronisé ${stamp}`,
        expected_version: shopping.version,
      },
    },
  );
  expect(renamed.ok()).toBeTruthy();
  await row.locator(".recipes-check-line").click();
  await expect(page.getByRole("alert")).toContainText("Cet élément a changé");
  await expect(row.getByRole("checkbox")).toBeChecked();
  await expect(pending).toHaveValue("Brouillon non enregistré");
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Recharger cet élément", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: `Panier synchronisé ${stamp}`,
      exact: true,
    }),
  ).toBeVisible();
  await page.locator(".recipes-add-panel > summary").click();
  await expect(pending).toHaveValue("");
  await expect(row.getByRole("checkbox")).toBeChecked();
  shopping = await currentList(page);
});

test("édition, archives et conservation des brouillons", async ({ page }) => {
  await page.goto(`/recipes?tab=recipes&id=${recipe.id}`);
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await page.getByLabel("Nom", { exact: true }).fill(`${recipeName} brouillon`);
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("combobox", { name: "Langue", exact: true })
    .selectOption("en");
  await expect(page.getByLabel("Nom", { exact: true })).toHaveValue(
    `${recipeName} brouillon`,
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(page.getByLabel("Nom", { exact: true })).toHaveValue(
    `${recipeName} brouillon`,
  );
  await page.getByLabel("Nom", { exact: true }).fill(recipeName);
  await page
    .getByLabel("Préparation", { exact: true })
    .fill("Faire revenir, mijoter puis servir bien chaud.");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.locator(".recipes-instructions")).toContainText(
    "servir bien chaud",
  );
  await page.locator(".recipes-list-actions > summary").click();
  await page.getByRole("button", { name: "Archiver", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Archives", exact: true }),
  ).toBeVisible();
  await page.locator(".recipes-card").filter({ hasText: recipeName }).click();
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Mes recettes", exact: true }),
  ).toBeVisible();
});

test("mode magasin FR/EN, thèmes, mobile et quêtes dans Habitudes", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  for (const locale of ["fr", "en"]) {
    for (const theme of ["light", "dark", "system"]) {
      await page.request.put("/api/v1/preferences", {
        headers,
        data: { locale, theme },
      });
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/recipes?tab=lists&id=${shopping.id}&shop=1`);
        await expect(page.locator(".recipes-shop")).toBeVisible();
        await expect(page.locator(".progression-level-number")).toHaveText(
          /\d+/,
        );
        await noOverflow(page);
        await expect(
          page
            .locator(".recipes-shopping-item")
            .filter({ hasText: `Épice du jardin ${stamp}` }),
        ).toBeVisible();
        await expect(
          page.locator(".recipes-shopping-item").filter({
            hasText: `Épice du jardin ${stamp}`,
          }),
        ).toContainText(locale === "fr" ? "c. à café" : "tsp");
        await expect(
          page.locator(".recipes-shopping-item").filter({
            hasText: locale === "fr" ? "Huile d’olive" : "Olive oil",
          }),
        ).toContainText(locale === "fr" ? "c. à soupe" : "tbsp");
        if (locale === "en")
          await expect(
            page
              .locator(".recipes-shopping-item")
              .filter({ hasText: "Tomato" }),
          ).toBeVisible();
        await page.screenshot({
          path: info.outputPath(`shopping-${locale}-${theme}-${width}.png`),
          fullPage: true,
        });
      }
    }
  }
  await page.request.put("/api/v1/preferences", {
    headers,
    data: { locale: "fr", theme: "light" },
  });
  await page.goto("/tracking?tab=achievements&application=recipes");
  await expect(
    page
      .locator(".progression-app-picker")
      .getByRole("button", { name: /Cuisine/ }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    (
      await (
        await page.request.get("/api/v1/progression/recipes/quests")
      ).json()
    ).total,
  ).toBe(60);
  const source = (
    await (await page.request.get("/api/v1/integrations")).json()
  ).find((s: { id: string }) => s.id === "recipes");
  expect(source.metrics).toHaveLength(4);
});

test("import depuis une recette et commandes de liste par API/interface", async ({
  page,
}) => {
  const before = await currentList(page);
  const riceBefore = Number(
    before.items.find((i) => i.name === "Riz basmati")!.quantity,
  );
  await page.goto(`/recipes?tab=recipes&id=${recipe.id}`);
  await page
    .getByRole("button", { name: "Ajouter à une liste", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Rechercher", { exact: true }).fill(shopping.title);
  await dialog
    .getByRole("button", { name: new RegExp(shopping.title) })
    .click();
  await dialog.getByLabel("Nombre de personnes", { exact: true }).fill("3");
  await dialog
    .getByRole("button", { name: "Importer les ingrédients", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: shopping.title, exact: true }),
  ).toBeVisible();
  shopping = await currentList(page);
  expect(
    Number(shopping.items.find((i) => i.name === "Riz basmati")!.quantity),
  ).toBe(riceBefore + 225);
  const rice = page
    .locator(".recipes-shopping-item")
    .filter({ hasText: "Riz basmati" });
  await rice
    .getByRole("button", { name: "Modifier · Riz basmati", exact: true })
    .click();
  await rice.getByLabel("Quantité", { exact: true }).fill("600");
  await rice.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(rice.locator(".recipes-item-edit")).toHaveCount(0);
  await expect(
    rice.getByRole("button", { name: "Modifier · Riz basmati", exact: true }),
  ).toBeFocused();
  expect(
    Number(
      (await currentList(page)).items.find((i) => i.name === "Riz basmati")!
        .quantity,
    ),
  ).toBe(600);
  await page.locator(".recipes-list-actions > summary").click();
  await page.getByRole("button", { name: "Renommer", exact: true }).click();
  const renamed = shopping.title + " prêt";
  await page
    .getByRole("dialog")
    .getByLabel("Nom", { exact: true })
    .fill(renamed);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: renamed, exact: true }),
  ).toBeVisible();
  await page.locator(".recipes-list-actions > summary").click();
  await page.getByRole("button", { name: "Archiver", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Restaurer", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Au magasin", exact: true }),
  ).toBeVisible();
  shopping = await currentList(page);
});

for (const locale of ["fr", "en"] as const) {
  test(`articles libres ${locale} : ajout clavier, erreur, achats et modèles`, async ({
    page,
  }, info) => {
    const en = locale === "en";
    await page.request.put("/api/v1/preferences", {
      headers,
      data: { locale, theme: en ? "dark" : "light" },
    });
    const name = `Piles rechargeables ${locale} ${stamp}`;
    const created = await page.request.post("/api/v1/recipes/lists", {
      headers,
      data: { title: `Articles libres ${locale} ${stamp}` },
    });
    expect(created.ok()).toBeTruthy();
    let list: ShoppingList = await created.json();
    const before = await (
      await page.request.get("/api/v1/recipes/ingredients")
    ).json();
    await page.setViewportSize({ width: en ? 320 : 1280, height: 900 });
    await page.goto(`/recipes?tab=lists&id=${list.id}`);
    const picker = page.locator(".recipes-picker");
    const input = picker.getByRole("searchbox", {
      name: en ? "Item" : "Article",
      exact: true,
    });
    await expect(
      picker.getByLabel(en ? "Unit" : "Unité", { exact: true }),
    ).toHaveValue("u");
    await expect(
      picker.getByLabel(en ? "Quantity" : "Quantité", { exact: true }),
    ).toHaveValue("1");
    await input.fill(name);
    await input.press("Enter");
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    const row = page
      .locator(".recipes-shopping-item")
      .filter({ hasText: name });
    await expect(row).toBeVisible();
    list = await currentList(page, list.id);
    expect(list.items[0].ingredient_id).toBeNull();
    expect(Number(list.items[0].quantity)).toBe(1);
    await row.getByRole("checkbox").focus();
    await page.keyboard.press("Space");
    await expect(row.getByRole("checkbox")).toBeChecked();

    // A failed addition keeps the draft; retrying adds only once and keeps the purchase.
    await page.route(
      /\/api\/v1\/recipes\/lists\/[^/]+\/items$/,
      (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ detail: "synthetic outage" }),
        }),
      { times: 1 },
    );
    await input.fill(name);
    await input.press("Enter");
    await expect(picker.getByRole("alert")).toBeVisible();
    await expect(input).toHaveValue(name);
    expect(Number((await currentList(page, list.id)).items[0].quantity)).toBe(
      1,
    );
    await input.press("Enter");
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(row.getByRole("checkbox")).not.toBeChecked();
    list = await currentList(page, list.id);
    expect(Number(list.items[0].quantity)).toBe(2);
    expect(Number(list.items[0].purchased_quantity)).toBe(1);
    expect(
      (await (await page.request.get("/api/v1/recipes/ingredients")).json())
        .total,
    ).toBe(before.total);

    // Catalogue search failure must not make an arbitrary shopping item impossible.
    await page.route(/\/api\/v1\/recipes\/ingredients\?/, (route) =>
      route.fulfill({ status: 503 }),
    );
    await input.fill(`Savon ${stamp}`);
    await expect(picker.getByRole("alert")).toBeVisible();
    await picker
      .getByRole("button", { name: en ? "Add" : "Ajouter", exact: true })
      .click();
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await page.unroute(/\/api\/v1\/recipes\/ingredients\?/);
    await page.reload();
    await expect(row).toBeVisible();
    await noOverflow(page);
    await page.screenshot({
      path: info.outputPath(`free-items-${locale}.png`),
      fullPage: true,
    });
    await row
      .getByRole("button", {
        name: `${en ? "Edit" : "Modifier"} · ${name}`,
        exact: true,
      })
      .click();
    await row
      .getByLabel(en ? "Quantity" : "Quantité", { exact: true })
      .fill("4");
    await row
      .getByRole("button", { name: en ? "Save" : "Enregistrer", exact: true })
      .click();
    await expect(row.locator(".recipes-item-edit")).toHaveCount(0);
    expect(Number((await currentList(page, list.id)).items[0].quantity)).toBe(
      4,
    );

    const templateTitle = `Articles libres modèle ${locale} ${stamp}`;
    await page.locator(".recipes-list-actions > summary").click();
    await page
      .getByRole("button", {
        name: en ? "Save as template" : "Enregistrer comme modèle",
        exact: true,
      })
      .click();
    await page
      .getByRole("dialog")
      .getByLabel(en ? "Name" : "Nom", { exact: true })
      .fill(templateTitle);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: en ? "Save" : "Enregistrer", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: templateTitle, exact: true }),
    ).toBeVisible();
    const saved = (
      await (
        await page.request.get(
          `/api/v1/recipes/lists?kind=template&q=${encodeURIComponent(templateTitle)}`,
        )
      ).json()
    ).items[0];
    expect(saved.items).toHaveLength(2);
    expect(saved.items[0].name).toBe(name);
    expect(
      saved.items.every(
        (item: { ingredient_id: string | null; checked: boolean }) =>
          item.ingredient_id === null && !item.checked,
      ),
    ).toBeTruthy();
    // Leave data for the real database dump/restore acceptance check.
    await page.request.put("/api/v1/preferences", {
      headers,
      data: { locale: "fr", theme: "light" },
    });
  });
}

test("archives, brouillons, menu clavier et présentation préparation/archives", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const longName =
    "Savon pour les mains au parfum de verveine et citron avec recharge familiale";
  let list: ShoppingList = await (
    await page.request.post("/api/v1/recipes/lists", {
      headers,
      data: {
        title: `Courses à conserver ${stamp}`,
        items: [{ name: longName, quantity: "123456.123456", unit: "tbsp" }],
      },
    })
  ).json();
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto(`/recipes?tab=lists&id=${list.id}`);
  await expect(page.locator(".recipes-list-actions > summary")).toBeVisible();
  const menu = page.locator(".recipes-list-actions > summary");
  await menu.focus();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Renommer", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Renommer", exact: true }),
  ).toHaveCount(0);
  await noOverflow(page);
  const row = page.locator(".recipes-shopping-item");
  await row.locator(".recipes-check-line").click();
  await expect(row.getByRole("checkbox")).toBeChecked();
  await page.locator(".recipes-add-panel > summary").click();
  const draftInput = page.locator(".recipes-picker").getByRole("searchbox");
  await draftInput.fill("Un ajout encore en brouillon");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Terminer les courses", exact: true })
    .click();
  await expect(draftInput).toHaveValue("Un ajout encore en brouillon");
  expect((await currentList(page, list.id)).archived_at).toBeNull();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Terminer les courses", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Rouvrir la liste", exact: true }),
  ).toBeVisible();
  list = await currentList(page, list.id);
  expect(list.archived_at).toBeTruthy();
  await page
    .getByRole("button", { name: "Rouvrir la liste", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Au magasin", exact: true }),
  ).toBeVisible();
  expect((await currentList(page, list.id)).items).toEqual(list.items);
  await expect(row.getByRole("checkbox")).toBeChecked();
  list = await currentList(page, list.id);
  // Long names/quantities in preparation and archived states, including system dark.
  for (const archived of [false, true]) {
    if (archived) {
      list = await (
        await page.request.put(`/api/v1/recipes/lists/${list.id}/complete`, {
          headers,
          data: { expected_version: list.version, completed: true },
        })
      ).json();
    }
    for (const locale of ["fr", "en"])
      for (const theme of ["light", "dark", "system"]) {
        await page.emulateMedia({
          colorScheme: theme === "system" ? "dark" : "light",
          reducedMotion: "reduce",
        });
        await page.request.put("/api/v1/preferences", {
          headers,
          data: { locale, theme },
        });
        for (const width of [320, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(
            `/recipes?tab=${archived ? "archives" : "lists"}&id=${list.id}`,
          );
          await expect(row).toContainText(longName);
          await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            theme,
          );
          await noOverflow(page);
          if (archived) {
            await expect(page.locator(".recipes-archive-banner")).toBeVisible();
            await expect(row.getByRole("checkbox")).toBeDisabled();
          } else {
            const target = await row.getByRole("button").boundingBox();
            expect(target!.width).toBeGreaterThanOrEqual(44);
            expect(target!.height).toBeGreaterThanOrEqual(44);
          }
          await page.screenshot({
            path: info.outputPath(
              `${archived ? "archived" : "preparation"}-${locale}-${theme}-${width}.png`,
            ),
          });
        }
      }
  }
  list = await (
    await page.request.put(`/api/v1/recipes/lists/${list.id}/complete`, {
      headers,
      data: { expected_version: list.version, completed: false },
    })
  ).json();
  await page.request.put("/api/v1/preferences", {
    headers,
    data: { locale: "fr", theme: "light" },
  });
  await page.goto(`/recipes?tab=lists&id=${list.id}`);
  await row
    .getByRole("button", { name: `Modifier · ${longName}`, exact: true })
    .click();
  await row
    .getByRole("button", { name: `Retirer ${longName}`, exact: true })
    .click();
  await expect(row).toHaveCount(0);
  expect((await currentList(page, list.id)).items).toHaveLength(0);
  await expect(page.locator(".recipes-empty-inline")).toBeVisible();
  await expect(page.locator("#recipes-add-toggle")).toBeFocused();
});
