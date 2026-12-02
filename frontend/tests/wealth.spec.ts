import { expect, test, type BrowserContext } from "@playwright/test";
let auth: BrowserContext,
  cookies: Awaited<ReturnType<BrowserContext["cookies"]>>,
  headers: Record<string, string>;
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
  expect(
    (
      await auth.request.put("/api/v1/applications/wealth", {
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
const state = async () =>
  (await auth.request.get("/api/v1/wealth/state")).json();

test("complete first report, inline type creation, accounts and monthly debt", async ({
  page,
}) => {
  await page.goto("/wealth");
  await expect(
    page.getByRole("heading", { name: "Votre patrimoine commence ici" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Saisir un relevé", exact: true })
    .first()
    .click();
  await page.getByLabel("Date du relevé", { exact: true }).fill("2024-01-31");
  await page
    .getByRole("button", { name: "Gérer les types", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Ajouter un type · Compte", exact: true })
    .click();
  await dialog
    .getByLabel("Nom · Nouveau type", { exact: true })
    .fill("Assurance vie");
  await dialog
    .getByLabel("Catégorie · Assurance vie", { exact: true })
    .selectOption("investment");
  await dialog
    .getByRole("button", { name: "Enregistrer les types", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Ajouter un compte", exact: true })
    .click();
  let row = page.getByTestId("wealth-entry-row").nth(0);
  await row.getByLabel("Nom", { exact: true }).fill("Épargne vacances");
  await row
    .getByLabel("Type", { exact: true })
    .selectOption({ label: "Livret" });
  await row.getByLabel("Montant (€)", { exact: true }).fill("10000,00");
  await page
    .getByRole("button", { name: "Ajouter une dette", exact: true })
    .click();
  row = page.getByTestId("wealth-entry-row").nth(1);
  await row.getByLabel("Nom", { exact: true }).fill("Prêt vélo");
  await row
    .getByLabel("Type", { exact: true })
    .selectOption({ label: "Mensualisée" });
  await row.getByLabel("Capital restant dû (€)", { exact: true }).fill("1200");
  await row.getByLabel("Mensualité (€)", { exact: true }).fill("100");
  await row.getByLabel("Première échéance", { exact: true }).fill("2024-01-31");
  await page
    .getByRole("button", { name: "Enregistrer le relevé", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Relevé enregistré" }),
  ).toBeVisible();
  const data = await state();
  expect(data.history.at(-1).net_cents).toBe(880000);
  expect(data.items).toHaveLength(2);
  const progress = await (
    await auth.request.get("/api/v1/progression/wealth")
  ).json();
  expect(progress.quests_total).toBe(60);
  expect(progress.xp).toBeGreaterThan(0);
  await expect(page.locator(".progression-level-number")).toHaveText(
    String(progress.level),
  );
  await expect(page.locator(".wealth-hero h2")).toContainText("8");
  await expect(
    page.getByRole("img", { name: "Votre patrimoine dans le temps" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Échéancier · Prêt vélo", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByText("29 févr. 2024"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("estimates, manual corrections, removal/undo, preserved history and activation", async ({
  page,
}) => {
  await page.goto("/wealth?view=entry");
  await page.getByLabel("Date du relevé", { exact: true }).fill("2024-03-31");
  const rows = page.getByTestId("wealth-entry-row");
  const debtRow = rows.filter({
    has: page.getByLabel("Capital restant dû (€)", { exact: true }),
  });
  await expect(
    debtRow.getByLabel("Capital restant dû (€)", { exact: true }),
  ).toHaveValue("1000.00");
  await debtRow
    .getByLabel("Capital restant dû (€)", { exact: true })
    .fill("950");
  await page
    .getByRole("button", { name: "Retirer Épargne vacances", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Annuler le retrait", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Enregistrer le relevé", exact: true })
    .click();
  await expect(page.locator(".wealth-hero")).toBeVisible();
  let data = await state();
  expect(data.history).toHaveLength(2);
  expect(data.history.at(-1).debts_cents).toBe(95000);
  expect(
    data.items.find((i: { name: string }) => i.name === "Prêt vélo").schedule
      .payment_cents,
  ).toBe(10000);
  await page.goto("/wealth?view=entry");
  await page
    .getByRole("button", { name: "Retirer Épargne vacances", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Enregistrer le relevé", exact: true })
    .click();
  await expect(page.locator(".wealth-hero")).toBeVisible();
  data = await state();
  expect(
    data.items.find((i: { name: string }) => i.name === "Épargne vacances")
      .archived,
  ).toBe(true);
  expect(data.history[0].assets_cents).toBe(1000000);
  await auth.request.put("/api/v1/applications/wealth", {
    headers,
    data: { enabled: false },
  });
  await page.reload();
  await expect(page.locator(".wealth-hero")).toHaveCount(0);
  await auth.request.put("/api/v1/applications/wealth", {
    headers,
    data: { enabled: true },
  });
  await page.reload();
  await expect(page.locator(".wealth-hero")).toBeVisible();
  expect(await state()).toEqual(data);
  await page.goto("/wealth?view=entry");
  await page.getByText("Comptes et dettes retirés", { exact: true }).click();
  await page.getByRole("button", { name: "Réintégrer", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrer le relevé", exact: true })
    .click();
  await expect(page.locator(".wealth-hero")).toBeVisible();
});

test("draft survives navigation refusal and request failure, then reports a stale version", async ({
  page,
}) => {
  await page.goto("/wealth?view=entry");
  const name = page
    .getByTestId("wealth-entry-row")
    .first()
    .getByLabel("Nom", { exact: true });
  await name.fill("Brouillon privé");
  page.once("dialog", (d) => d.dismiss());
  await page
    .locator(".application-sidebar")
    .getByRole("button", { name: "Historique", exact: true })
    .click();
  await expect(name).toHaveValue("Brouillon privé");
  await page.route("**/api/v1/wealth/reports", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Test réseau indisponible" }),
    }),
  );
  await page
    .getByRole("button", { name: "Enregistrer le relevé", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "momentanément indisponible",
  );
  await expect(name).toHaveValue("Brouillon privé");
  await page.unroute("**/api/v1/wealth/reports");
  const data = await state();
  await auth.request.put("/api/v1/wealth/types", {
    headers,
    data: {
      expected_version: data.version,
      types: data.types.map(
        ({ builtin_key: _, ...t }: Record<string, unknown>) => t,
      ),
    },
  });
  await page
    .getByRole("button", { name: "Enregistrer le relevé", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("patrimoine a changé");
  await expect(name).toHaveValue("Brouillon privé");
  expect(
    await page.evaluate(() => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
      state: history.state,
    })),
  ).not.toEqual(
    expect.objectContaining({
      state: expect.objectContaining({ name: "Brouillon privé" }),
    }),
  );
});

test("shared settings, quests and Tracking source use the Wealth APIs", async ({
  page,
}) => {
  await page.goto("/wealth");
  await page
    .locator(".application-sidebar")
    .getByRole("button", { name: "Réglages", exact: true })
    .click();
  await expect(page).toHaveURL(/settings\?application=wealth/);
  const rhythm = page.getByRole("group", { name: "Patrimoine", exact: true });
  const saturday = rhythm.getByRole("checkbox", {
    name: "samedi",
    exact: true,
  });
  await saturday.uncheck();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("link", { name: "Général", exact: true })
    .click();
  await expect(page).toHaveURL(/application=wealth/);
  await page.getByRole("button", { name: "Enregistrer mon rythme" }).click();
  await expect(page.getByText("Votre rythme est enregistré.")).toBeVisible();
  await page.reload();
  await expect(saturday).not.toBeChecked();
  const preferences = await (
    await auth.request.get("/api/v1/progression/settings")
  ).json();
  expect(preferences.usage_days.wealth).not.toContain(5);
  await auth.request.put("/api/v1/applications/tracking", {
    headers,
    data: { enabled: true },
  });
  await page.goto("/wealth");
  const badge = page.locator(".progression-badge");
  await badge.click();
  await page.getByRole("link", { name: "Explorer les réussites" }).click();
  await expect(page).toHaveURL(/tracking\?tab=achievements&application=wealth/);
  await expect(page.locator(".progression-quest-card")).toHaveCount(60);
  await expect(
    page.locator(".progression-app-picker button[aria-pressed=true]"),
  ).toContainText("Patrimoine");
  await page.goto("/tracking?tab=trackers&edit=new");
  await page
    .getByLabel("Nom du suivi", { exact: true })
    .fill("Mes relevés Patrimoine");
  await page
    .getByRole("button", { name: "Depuis une application", exact: true })
    .click();
  const picker = page.getByRole("dialog", { name: "Relier une application" });
  await picker.getByRole("button", { name: /^Patrimoine/ }).click();
  await picker.getByRole("button", { name: /^Relevés confirmés/ }).click();
  await picker
    .getByRole("button", { name: "Calculer l’aperçu", exact: true })
    .click();
  const history = await (
    await auth.request.get("/api/v1/progression/wealth/history")
  ).json();
  const count = history.items.filter(
    (item: { kind: string }) => item.kind === "activity",
  ).length;
  await expect(picker.locator(".tracking-source-preview strong")).toHaveText(
    String(count),
  );
  await picker
    .getByRole("button", { name: "Utiliser cette mesure", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Enregistrer le suivi", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Mes suivis", exact: true }),
  ).toBeVisible();
  const trackers = await (
    await auth.request.get("/api/v1/tracking/trackers")
  ).json();
  expect(
    trackers.find((t: { name: string }) => t.name === "Mes relevés Patrimoine")
      .fields[0].source,
  ).toMatchObject({ application_id: "wealth", metric_id: "reports" });
  await auth.request.put("/api/v1/applications/tracking", {
    headers,
    data: { enabled: false },
  });
  await page.goto("/wealth");
  await badge.click();
  await expect(page.locator(".progression-quest-preview")).toHaveCount(3);
});

for (const locale of ["fr", "en"])
  for (const theme of ["light", "dark", "system"])
    test(`320px, keyboard and ${locale}/${theme}`, async ({ page }) => {
      await auth.request.put("/api/v1/preferences", {
        headers,
        data: { locale, theme },
      });
      await page.setViewportSize({ width: 320, height: 844 });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await page.goto("/wealth");
      await expect(page.locator(".wealth-hero")).toBeVisible();
      await expect(
        page.locator('.wealth-brand-heading [data-mark="wallet"]'),
      ).toBeVisible();
      expect(
        (await page.locator(".wealth-evolution").boundingBox())!.y,
      ).toBeLessThan(660);
      await expect(page.locator(".wealth-allocation-bar")).toBeVisible();
      await expect(page.locator(".wealth-donut")).toBeHidden();
      await expect
        .poll(() =>
          page.locator(".wealth-line-chart").evaluate((element) => {
            const svg = element as SVGSVGElement;
            return Math.abs(
              svg.viewBox.baseVal.width - svg.getBoundingClientRect().width,
            );
          }),
        )
        .toBeLessThan(1);
      const badge = page.locator(".progression-badge");
      await badge.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator(".progression-quest-preview")).toHaveCount(3);
      await page.keyboard.press("Escape");
      await expect(badge).toBeFocused();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
      const menu = page.getByRole("button", {
        name: locale === "fr" ? "Ouvrir la navigation" : "Open navigation",
        exact: true,
      });
      await menu.click();
      await expect(page.locator("#wealth-main")).toHaveAttribute("inert", "");
      await page.keyboard.press("Escape");
      await expect(menu).toBeFocused();
      await expect(
        page.locator(".application-sidebar-footer a").nth(1),
      ).toHaveAttribute(
        "href",
        `/documentation/${locale === "en" ? "en/" : ""}wealth/`,
      );
      await page.goto("/wealth?view=entry");
      const firstRow = page.getByTestId("wealth-entry-row").first();
      await expect(firstRow).toBeVisible();
      expect((await firstRow.boundingBox())!.y).toBeLessThan(460);
      const amountField = firstRow.locator(".wealth-amount-field input");
      const nameField = firstRow.locator("input").first();
      const typeField = firstRow.locator("select");
      expect((await nameField.boundingBox())!.y).toBeLessThan(
        (await typeField.boundingBox())!.y,
      );
      expect((await typeField.boundingBox())!.y).toBe(
        (await amountField.boundingBox())!.y,
      );
      expect(
        (await amountField.boundingBox())!.y +
          (await amountField.boundingBox())!.height,
      ).toBeLessThan(700);
      const controls = await page
        .locator(
          ".wealth-content button:visible, .wealth-content input:visible, .wealth-content select:visible",
        )
        .evaluateAll((elements) =>
          elements.map((e) => e.getBoundingClientRect().height),
        );
      expect(controls.every((height) => height >= 44)).toBe(true);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
    });

test("responsive overview keeps readable charts, report selection and contained tables", async ({
  page,
}) => {
  await auth.request.put("/api/v1/preferences", {
    headers,
    data: { locale: "fr", theme: "light" },
  });
  const data = await state();
  await page.goto("/wealth");
  for (const width of [390, 800, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".wealth-hero")).toBeVisible();
    await expect
      .poll(() =>
        page.locator(".wealth-line-chart").evaluate((element) => {
          const svg = element as SVGSVGElement;
          return Math.abs(
            svg.viewBox.baseVal.width - svg.getBoundingClientRect().width,
          );
        }),
      )
      .toBeLessThan(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    const chartText = await page
      .locator(".wealth-line-chart text")
      .first()
      .evaluate((element) => {
        const text = element as SVGGraphicsElement;
        return (
          parseFloat(getComputedStyle(text).fontSize) * text.getScreenCTM()!.a
        );
      });
    expect(chartText).toBeGreaterThanOrEqual(11.9);
  }
  await page.getByLabel("Période", { exact: true }).selectOption("quarter");
  await expect(page.locator(".wealth-line-chart circle")).toHaveCount(1);
  await page.getByLabel("Période", { exact: true }).selectOption("all");
  await page.setViewportSize({ width: 320, height: 844 });
  await page
    .getByLabel("Relevé sélectionné", { exact: true })
    .selectOption(data.history[0].id);
  await expect(page.locator(".wealth-hero h2")).toContainText(/8\s800,00/);
  await expect(
    page.locator(".wealth-balance-row").filter({ hasText: "Prêt vélo" }),
  ).toContainText("1 200,00".replace(/ /g, "\u202f"));
  await page.locator(".wealth-data-table summary").focus();
  await page.keyboard.press("Enter");
  const table = page.getByRole("region", {
    name: "Voir les valeurs du graphique",
  });
  await expect(table).toBeVisible();
  await table.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => table.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.goto("/wealth?view=history");
  await page.locator(".wealth-history-row").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".wealth-history-row").first()).toBeFocused();
});

test("large balances, long names and negative net worth stay inside the mobile layout", async ({
  page,
}) => {
  const data = await state();
  const latest = data.history.at(-1);
  const result = await auth.request.get(`/api/v1/wealth/reports/${latest.id}`);
  const report = await result.json();
  const totals = {
    assets_cents: 10000000000000,
    debts_cents: 20000000000000,
    savings_cents: 10000000000000,
    net_cents: -10000000000000,
  };
  await page.route("**/api/v1/wealth/state", (route) =>
    route.fulfill({ json: { ...data, history: [{ ...latest, ...totals }] } }),
  );
  await page.route(`**/api/v1/wealth/reports/${latest.id}`, (route) =>
    route.fulfill({
      json: {
        ...report,
        ...totals,
        entries: report.entries.map((entry: Record<string, unknown>) => ({
          ...entry,
          name: "Compte immobilier et placements pour les projets à très long terme".repeat(
            2,
          ),
          balance_cents: 10000000000000,
        })),
      },
    }),
  );
  for (const locale of ["fr", "en"]) {
    await auth.request.put("/api/v1/preferences", {
      headers,
      data: { locale },
    });
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto("/wealth");
    await expect(page.locator(".wealth-balance-row").first()).toBeVisible();
    await expect(page.locator(".wealth-hero h2")).toContainText("-");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const outliers = await page
      .locator(".wealth-hero, .wealth-metrics, .wealth-balance-row")
      .evaluateAll((elements) =>
        elements
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => element.className),
      );
    expect(outliers).toEqual([]);
  }
});
