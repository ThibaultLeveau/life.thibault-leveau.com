import { expect, test, type BrowserContext, type Page } from "@playwright/test";
let auth: BrowserContext;
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>>;
let headers: Record<string, string>;
let parent: string, target: string;
const folders: string[] = [],
  documents: string[] = [];
test.describe.configure({ mode: "serial" });

async function api(method: string, path: string, data?: unknown) {
  const response = await auth.request.fetch(`/api/v1${path}`, {
    method,
    headers,
    data,
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.status() === 204 ? undefined : response.json();
}

test.beforeAll(async ({ browser }) => {
  auth = await browser.newContext({
    baseURL: process.env.LIFE_E2E_URL ?? "http://127.0.0.1:18106",
    locale: "fr-FR",
  });
  const login = await auth.newPage();
  await login.goto("/vault");
  await login
    .locator('input[name="username"]')
    .fill(process.env.LIFE_E2E_USERNAME ?? "browser-test");
  await login
    .locator('input[name="password"]')
    .fill(process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password");
  await login.locator(".login-card button").click();
  await expect(login.locator('input[name="password"]')).toHaveCount(0);
  const session = await auth.request.get("/api/v1/auth/session");
  expect(session.ok()).toBeTruthy();
  headers = { "X-CSRF-Token": (await session.json()).csrf_token };
  cookies = await auth.cookies();
  await api("PUT", "/applications/vault", { enabled: true });
  await api("PUT", "/preferences", { locale: "fr", theme: "light" });
  await api("PUT", "/vault/preferences", { view: "list" });
  const createFolder = async (name: string, parent_id: string | null) => {
    const row = await api("POST", "/vault/folders", { name, parent_id });
    folders.push(row.id);
    return row.id;
  };
  parent = await createFolder("Compact list acceptance", null);
  await createFolder("Alpha", parent);
  await createFolder("Bravo", parent);
  target = await createFolder("Destination", parent);
  for (const name of ["Invoice", "Contract", "Receipt"]) {
    const row = await api(
      "POST",
      `/vault/files?filename=${name}.txt&folder_id=${parent}`,
      Buffer.from(`Synthetic list fixture ${name}`),
    );
    documents.push(row.id);
  }
  await login.close();
});
test.beforeEach(async ({ page }) => {
  await page.context().addCookies(cookies);
});
test.afterAll(async () => {
  if (!auth || !headers) return;
  for (const id of documents) {
    let doc = await api("GET", `/vault/documents/${id}`);
    if (!doc.deleted_at)
      await api("POST", "/vault/documents/batch", {
        documents: [{ id, expected_version: doc.version }],
        action: "trash",
      });
    doc = await api("GET", `/vault/documents/${id}`);
    await api("POST", "/vault/documents/batch", {
      documents: [{ id, expected_version: doc.version }],
      action: "delete",
    });
  }
  // Selected folders may have moved inside Destination; remove leaves first.
  let remaining = [...folders];
  while (remaining.length) {
    const overview = await api("GET", "/vault/overview");
    const leaf = overview.folders.find(
      (row: { id: string }) =>
        remaining.includes(row.id) &&
        !overview.folders.some(
          (child: { parent_id: string }) => child.parent_id === row.id,
        ),
    );
    if (!leaf) throw new Error("Synthetic cleanup has no leaf");
    await api(
      "DELETE",
      `/vault/folders/${leaf.id}?expected_version=${leaf.version}`,
    );
    remaining = remaining.filter((id) => id !== leaf.id);
  }
  await api("PUT", "/preferences", { locale: "fr", theme: "light" });
  await api("PUT", "/vault/preferences", { view: "list" });
  await auth.close();
});

async function rectangle(
  page: Page,
  selector: string,
  first: number,
  last: number,
  release = true,
) {
  const rows = page.locator(selector);
  const a = (await rows.nth(first).boundingBox())!,
    b = (await rows.nth(last).boundingBox())!;
  await page.mouse.move(a.x - 6, a.y + 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 6, b.y + b.height - 2, { steps: 12 });
  await expect(page.locator(".vault-selection-box")).toBeVisible();
  if (release) await page.mouse.up();
}

test("compact rows, rectangle selection, cancellation, actions and bulk favorites", async ({
  page,
}) => {
  await page.goto(`/vault?folder=${parent}`);
  await expect(page.locator(".vault-folder-card")).toHaveCount(3);
  await expect(page.locator(".vault-document")).toHaveCount(3);
  for (const selector of [".vault-folder-card", ".vault-document"]) {
    const boxes = await page.locator(selector).evaluateAll((rows) =>
      rows.map((row) => ({
        x: row.getBoundingClientRect().x,
        height: row.getBoundingClientRect().height,
        width: row.getBoundingClientRect().width,
      })),
    );
    expect(new Set(boxes.map((box) => box.x)).size).toBe(1);
    expect(boxes.every((box) => box.height <= 64 && box.width > 700)).toBe(
      true,
    );
  }
  await rectangle(page, ".vault-document", 0, 1);
  await expect(page.locator(".vault-document.is-selected")).toHaveCount(2);
  await expect(page.locator(".vault-bulk")).toContainText("Sélection : 2");
  await page.keyboard.down("Control");
  await rectangle(page, ".vault-document", 2, 2);
  await page.keyboard.up("Control");
  await expect(page.locator(".vault-document.is-selected")).toHaveCount(3);
  await rectangle(page, ".vault-document", 0, 0, false);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".vault-document.is-selected")).toHaveCount(3);
  await page
    .locator(".vault-bulk")
    .getByRole("button", { name: "Ajouter aux favoris", exact: true })
    .click();
  await expect(page.locator(".vault-bulk")).toHaveCount(0);
  for (const id of documents)
    expect((await api("GET", `/vault/documents/${id}`)).favorite).toBe(true);
  const checkbox = page
    .locator('.vault-document input[type="checkbox"]')
    .first();
  await checkbox.focus();
  await page.keyboard.press("Space");
  await expect(checkbox).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(checkbox).not.toBeChecked();
  await page.keyboard.press("Space");
  await expect(checkbox).toBeChecked();
  await expect(
    page.getByRole("checkbox", {
      name: "Sélectionner cette page",
      exact: true,
    }),
  ).toHaveJSProperty("indeterminate", true);
  await page.locator(".vault-document .vault-entry-actions").first().click();
  await expect(
    page.getByRole("menuitem", { name: "Télécharger", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.locator(".vault-document .vault-entry-actions").first(),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".vault-bulk")).toHaveCount(0);
  await page.getByRole("button", { name: "Vue grille", exact: true }).click();
  await expect(page.locator(".vault-folder-grid")).toHaveClass(/is-grid/);
  await page.reload();
  await expect(page.locator(".vault-folder-grid")).toHaveClass(/is-grid/);
  await page.getByRole("button", { name: "Vue liste", exact: true }).click();
  await expect(page.locator(".vault-folder-grid")).toHaveClass(/is-list/);
});

for (const locale of ["fr", "en"])
  for (const theme of ["light", "dark", "system"]) {
    test(`compact folders, keyboard selection and menu at 320px — ${locale} ${theme}`, async ({
      page,
    }) => {
      await api("PUT", "/preferences", { locale, theme });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await page.setViewportSize({ width: 320, height: 844 });
      await page.goto(`/vault?folder=${parent}`);
      await expect(page.locator(".vault-folder-card")).toHaveCount(3);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        (await page.locator(".vault-folder-card").first().boundingBox())!
          .height,
      ).toBeLessThanOrEqual(64);
      await page.locator(".vault-folder-card input").first().check();
      await page.locator(".vault-document input").first().check();
      await expect(page.locator(".vault-bulk")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const button = page
        .locator(".vault-document .vault-entry-actions")
        .first();
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await button.click();
      await expect(page.getByRole("menu")).toBeVisible();
      await page.keyboard.press("Escape");
    });
  }

test("rectangle scrolls at the viewport edge and blur restores the prior selection", async ({
  page,
}) => {
  await api("PUT", "/preferences", { locale: "fr", theme: "light" });
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto(`/vault?folder=${parent}`);
  await expect(page.locator(".vault-folder-card")).toHaveCount(3);
  await page.locator(".vault-folder-card input").first().check();
  await page
    .locator(".vault-folder-card")
    .first()
    .evaluate((row) => {
      window.scrollBy(0, row.getBoundingClientRect().top - 100);
    });
  const before = await page.evaluate(() => window.scrollY);
  const row = (await page.locator(".vault-folder-card").first().boundingBox())!;
  await page.mouse.move(row.x - 6, row.y + 2);
  await page.mouse.down();
  await page.mouse.move(row.x + row.width - 6, 495, { steps: 12 });
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(before);
  await expect(page.locator(".vault-document.is-selected")).not.toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.mouse.up();
  await expect(page.locator(".vault-selection-box")).toHaveCount(0);
  await expect(page.locator(".vault-folder-card.is-selected")).toHaveCount(1);
  await expect(page.locator(".vault-document.is-selected")).toHaveCount(0);
});

test("mixed selection moves atomically, navigation clears it, row drag remains available", async ({
  page,
}) => {
  await api("PUT", "/preferences", { locale: "fr", theme: "light" });
  await page.goto(`/vault?folder=${parent}`);
  await expect(page.locator(".vault-folder-card")).toHaveCount(3);
  await rectangle(page, ".vault-folder-card", 0, 1);
  await page.locator(".vault-document input").first().check();
  await expect(page.locator(".vault-bulk")).toContainText("Sélection : 3");
  await page
    .locator(".vault-bulk")
    .getByRole("button", { name: "Déplacer", exact: true })
    .click();
  await page
    .locator(".vault-browser-list")
    .getByRole("button", { name: "Destination", exact: true })
    .click();
  // Failure must keep the selection and persisted locations intact.
  await page.route("**/api/v1/vault/documents/batch", (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Conflit de version" }),
    }),
  );
  await page.getByRole("button", { name: "Déplacer ici", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Conflit de version");
  await page.unroute("**/api/v1/vault/documents/batch");
  await page.getByRole("button", { name: "Déplacer ici", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".vault-folder-card")).toHaveCount(1);
  await expect(page.locator(".vault-document")).toHaveCount(2);
  await page
    .locator(".vault-document")
    .first()
    .dragTo(page.locator(".vault-folder-card"));
  await expect(page.locator(".vault-document")).toHaveCount(1);
  await page.locator(".vault-document input").check();
  await page.locator(".vault-folder-open").click();
  await expect(page.locator(".vault-folder-card")).toHaveCount(2);
  await expect(page.locator(".vault-document")).toHaveCount(2);
  await expect(page.locator(".vault-bulk")).toHaveCount(0);
  expect((await api("GET", `/vault/documents?folder_id=${target}`)).total).toBe(
    2,
  );
});
