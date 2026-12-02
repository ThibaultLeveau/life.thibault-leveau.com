import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import type { Recipe, ShoppingList } from "../src/apps/recipes/types";

let auth: BrowserContext;
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>>;
let headers: Record<string, string>;
let recipe: Recipe, longRecipe: Recipe, list: ShoppingList;
const stamp = Date.now();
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
  const write = async (method: string, path: string, data: unknown) => {
    const response = await auth.request.fetch(`/api/v1${path}`, {
      method,
      headers,
      data,
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return response.json();
  };
  await write("PUT", "/applications/recipes", { enabled: true });
  await write("PUT", "/preferences", { locale: "fr", theme: "light" });
  const ingredient = await write("POST", "/recipes/ingredients", {
    name: `Mélange de graines et épices pour les grandes tablées ${stamp}`,
    unit: "tbsp",
  });
  const items = [
    { ingredient_id: ingredient.id, quantity: "123456.123456", unit: "tbsp" },
  ];
  recipe = await write("POST", "/recipes/recipes", {
    title: `Le risotto du dimanche ${stamp}`,
    servings: 4,
    items,
    instructions:
      "Faire revenir les légumes. Ajouter le riz et laisser mijoter. ".repeat(
        12,
      ),
    sections: [{ title: "Pour servir", text: "Ajouter les herbes fraîches." }],
  });
  longRecipe = await write("POST", "/recipes/recipes", {
    title:
      "La grande recette familiale de légumes de saison aux herbes fraîches, pour les dimanches entre amis et les grandes occasions",
    servings: 4,
    items,
  });
  list = await write("POST", "/recipes/lists", {
    title: `Le marché du week-end ${stamp}`,
    items: [
      { name: "Tomates de saison", quantity: "6", unit: "u" },
      { name: "Pain au levain", quantity: "1", unit: "u" },
    ],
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
async function contained(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  const overflow = await page.locator(".recipes-content").evaluate((root) =>
    [...root.querySelectorAll("button, input, select, textarea, summary")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          (r.left < -1 || r.right > innerWidth + 1)
        );
      })
      .map((el) => el.tagName + ":" + el.textContent?.slice(0, 60)),
  );
  expect(overflow).toEqual([]);
}

test("Cuisine lisible en FR/EN, clair/sombre/système, PC et 320 px", async ({
  page,
}, info) => {
  test.setTimeout(360_000);
  const paths = [
    ["catalogue", "/recipes", ".recipes-card"],
    [
      "detail",
      `/recipes?tab=recipes&id=${recipe.id}`,
      ".recipes-ingredient-list",
    ],
    [
      "editor",
      `/recipes?tab=recipes&id=${recipe.id}&edit=1`,
      ".recipes-draft-item",
    ],
    ["list", `/recipes?tab=lists&id=${list.id}`, ".recipes-check-line"],
    ["shop", `/recipes?tab=lists&id=${list.id}&shop=1`, ".recipes-check-line"],
    ["templates", "/recipes?tab=templates", ".recipes-toolbar"],
    ["archives", "/recipes?tab=archives", ".recipes-toolbar"],
    ["import", "/recipes?import=web", ".recipes-web-url-form"],
  ];
  for (const locale of ["fr", "en"])
    for (const theme of ["light", "dark", "system"]) {
      await page.emulateMedia({
        colorScheme: theme === "system" ? "dark" : "light",
        reducedMotion: "reduce",
      });
      await auth.request.put("/api/v1/preferences", {
        headers,
        data: { locale, theme },
      });
      for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [name, path, selector] of paths) {
          await page.goto(path);
          await expect(page.locator(selector).first()).toBeVisible();
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            theme,
          );
          await contained(page);
          if (
            width === 320 &&
            ["catalogue", "detail", "list", "shop"].includes(name)
          ) {
            // Useful content must start within the first screen, even on a narrow phone.
            expect(
              (await page.locator(selector).first().boundingBox())!.y,
            ).toBeLessThan(560);
          }
          if (name === "catalogue") {
            await expect(
              page.locator(".recipes-heading .application-mark"),
            ).toBeVisible();
            for (const button of await page
              .locator(".recipes-heading-actions > button")
              .all()) {
              const rect = (await button.boundingBox())!;
              expect(rect.height).toBeGreaterThanOrEqual(44);
              expect(rect.width).toBeGreaterThanOrEqual(44);
            }
          }
          if (
            theme !== "system" &&
            ["catalogue", "detail", "shop", "import"].includes(name)
          ) {
            await page.screenshot({
              path: info.outputPath(`${name}-${locale}-${theme}-${width}.png`),
            });
          }
        }
      }
    }
});

test("mobile : titres et unités longues, actions clavier, portions et brouillons", async ({
  page,
}) => {
  await auth.request.put("/api/v1/preferences", {
    headers,
    data: { locale: "fr", theme: "light" },
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`/recipes?tab=recipes&id=${longRecipe.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    longRecipe.title,
  );
  await contained(page);
  const servings = page.getByLabel("Nombre de personnes", { exact: true });
  await servings.fill("8");
  await expect(page.locator(".recipes-ingredient-list strong")).toContainText(
    "246",
  );
  expect(
    (
      await (
        await page.request.get(`/api/v1/recipes/recipes/${longRecipe.id}`)
      ).json()
    ).base_servings,
  ).toBe(4);
  const menu = page.locator(".recipes-list-actions > summary");
  await menu.focus();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Archiver", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await expect(page.locator(".recipes-draft-unit")).toHaveText("c. à soupe");
  await contained(page);
  const quantity = page.locator(".recipes-draft-item input");
  await expect(quantity).toHaveValue("123456.123456");
  await quantity.fill("2.5");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Retour", exact: true }).click();
  await expect(quantity).toHaveValue("2.5");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.locator(".recipes-ingredient-list strong")).toContainText(
    "2,5",
  );
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await expect(page.locator(".recipes-draft-item input")).toHaveValue("2.5");
  await page
    .getByRole("button", { name: "Annuler", exact: true })
    .last()
    .click();
  await page.locator(".recipes-list-actions > summary").click();
  await page.getByRole("button", { name: "Archiver", exact: true }).click();
  await page
    .locator(".recipes-card")
    .filter({ hasText: longRecipe.title })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Restaurer", exact: true }),
  ).toBeVisible();
  await contained(page);
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Mes recettes",
  );
});

test("catalogue : erreur récupérable, recherche vide et accueil vide compact", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(
    /\/api\/v1\/recipes\/recipes\?/,
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await page.goto("/recipes");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(page.locator(".recipes-card").first()).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Rechercher", exact: true })
    .fill(`absent-${stamp}`);
  await expect(page.locator(".recipes-empty-inline")).toBeVisible();
  await contained(page);
  await page.route(/\/api\/v1\/recipes\/recipes\?/, (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 24 } }),
  );
  await page.goto("/recipes");
  await expect(page.locator(".recipes-empty")).toBeVisible();
  expect(
    (await page.locator(".recipes-empty").boundingBox())!.height,
  ).toBeLessThan(300);
  await page
    .getByRole("button", { name: "Nouvelle recette", exact: true })
    .click();
  await expect(page.getByLabel("Nom", { exact: true })).toBeVisible();
});
