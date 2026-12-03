import { readFile } from "node:fs/promises";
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
  await auth.request.put("/api/v1/applications/vault", {
    headers,
    data: { enabled: true },
  });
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
const docs = async () =>
  (await auth.request.get("/api/v1/vault/documents")).json();

test("upload multiple originals with independent status and search their actual content", async ({
  page,
}) => {
  await page.goto("/vault?view=all");
  await expect(
    page.getByRole("heading", { name: "Vos essentiels, au même endroit." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Ajouter", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[type=file]").setInputFiles([
    {
      name: "Assurance habitation.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Contrat pour la maison. Référence AURORA-145."),
    },
    {
      name: "Facture internet.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "Facture internet décembre 2026. Référence BOREAL-145.",
      ),
    },
  ]);
  await dialog
    .getByRole("button", { name: "Importer 2 fichiers", exact: true })
    .click();
  await expect(dialog.getByText(/Ajouté au coffre/)).toHaveCount(2);
  await dialog.getByRole("button", { name: "Terminer", exact: true }).click();
  await expect(page.locator(".vault-document")).toHaveCount(2);
  await page
    .getByRole("textbox", { name: "Rechercher des documents" })
    .fill("aurora");
  await expect(page.locator(".vault-document")).toHaveCount(1);
  await expect(page.locator(".vault-document-open")).toContainText(
    "Assurance habitation",
  );
  const results = await docs();
  expect(results.total).toBe(2);
  const download = page.waitForEvent("download");
  await page
    .getByRole("link", {
      name: "Télécharger · Assurance habitation",
      exact: true,
    })
    .click();
  expect((await download).suggestedFilename()).toBe("Assurance habitation.txt");
});

test("create a folder, edit details and preserve changes after reload", async ({
  page,
}) => {
  await page.goto("/vault?view=all");
  await page
    .getByRole("button", { name: "Nouveau dossier", exact: true })
    .last()
    .click();
  await page.getByLabel("Nom du dossier", { exact: true }).fill("Maison");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .locator(".vault-document-open")
    .filter({ hasText: "Assurance habitation" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Titre du document", { exact: true })
    .fill("Assurance de la maison");
  await dialog
    .getByRole("button", { name: "Dossier Mes fichiers", exact: true })
    .click();
  await dialog
    .locator(".vault-browser-list")
    .getByRole("button", { name: "Maison", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Choisir cet emplacement", exact: true })
    .click();
  await dialog
    .getByLabel("Étiquettes", { exact: true })
    .fill("maison, assurance");
  await dialog
    .getByRole("textbox", { name: "Notes", exact: true })
    .fill("Contrat annuel à renouveler.");
  await dialog
    .getByLabel("Date d’expiration", { exact: true })
    .fill("2020-01-01");
  await dialog.getByLabel("Ajouter aux favoris", { exact: true }).check();
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    dialog.getByLabel("Titre du document", { exact: true }),
  ).toHaveValue("Assurance de la maison");
  await expect(
    dialog.getByRole("button", { name: "Enregistrer", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: /^Favoris/ }).click();
  await expect(page.locator(".vault-document")).toHaveCount(1);
  const row = (await docs()).items.find(
    (d: { title: string }) => d.title === "Assurance de la maison",
  );
  expect(row.tags).toEqual(["maison", "assurance"]);
  expect(row.favorite).toBe(true);
  expect(row.folder_id).toBeTruthy();
});

test("rename and delete a root folder without a self-parent or navigation guard conflict", async ({
  page,
}) => {
  const response = await auth.request.post("/api/v1/vault/folders", {
    headers,
    data: { name: "Dossier temporaire" },
  });
  expect(response.status()).toBe(201);
  const folder = await response.json();
  await page.goto(`/vault?folder=${folder.id}`);
  await page
    .getByRole("button", { name: "Modifier le dossier", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", {
      name: "Dossier parent Mes fichiers",
      exact: true,
    }),
  ).toBeVisible();
  await dialog
    .getByLabel("Nom du dossier", { exact: true })
    .fill("Dossier renommé");
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Dossier renommé", exact: true }),
  ).toBeVisible();
  page.once("dialog", (confirmation) => confirmation.accept());
  await page
    .getByRole("button", { name: "Supprimer le dossier", exact: true })
    .click();
  await expect(page).toHaveURL(/\/vault$/);
  await expect(
    page.getByRole("heading", { name: "Mes fichiers", exact: true }),
  ).toBeVisible();
  const overview = await (
    await auth.request.get("/api/v1/vault/overview")
  ).json();
  expect(
    overview.folders.some((item: { id: string }) => item.id === folder.id),
  ).toBe(false);
});

test("PDF remains readable without a built-in viewer, including on mobile", async ({
  page,
}) => {
  const original = await readFile(
    new URL("./fixtures/vault-preview.pdf", import.meta.url),
  );
  const response = await auth.request.post(
    "/api/v1/vault/files?filename=preview.pdf",
    {
      headers: { ...headers, "Content-Type": "application/octet-stream" },
      data: original,
    },
  );
  expect(response.status()).toBe(201);
  const doc = await response.json();
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "pdfViewerEnabled", { get: () => false }),
  );
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`/vault?document=${doc.id}`);
  await expect(page.locator(".vault-preview pre")).toContainText(
    "Vault preview fixture",
  );
  await expect(page.locator(".vault-preview iframe")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const download = await auth.request.get(
    `/api/v1/vault/documents/${doc.id}/content`,
  );
  expect(await download.body()).toEqual(original);
  for (const action of ["trash", "delete"]) {
    const current = await (
      await auth.request.get(`/api/v1/vault/documents/${doc.id}`)
    ).json();
    const mutation = await auth.request.post("/api/v1/vault/documents/batch", {
      headers,
      data: {
        documents: [{ id: doc.id, expected_version: current.version }],
        action,
      },
    });
    expect(mutation.ok()).toBeTruthy();
  }
});

test("replace a document without losing the downloadable original", async ({
  page,
}) => {
  await page.goto("/vault?view=all");
  await page
    .locator(".vault-document-open")
    .filter({ hasText: "Assurance de la maison" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Ajouter une version", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[type=file]").setInputFiles({
    name: "Assurance 2027.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Contrat mis à jour pour 2027. Renouvellement SOLSTICE-145.",
    ),
  });
  await dialog
    .getByRole("button", { name: "Importer 1 fichier", exact: true })
    .click();
  await expect(dialog.getByText(/Ajouté au coffre/)).toBeVisible();
  await dialog.getByRole("button", { name: "Terminer", exact: true }).click();
  await page.getByRole("tab", { name: /Versions/ }).click();
  await expect(
    page.getByRole("dialog").getByText("Version 2", { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("link", { name: "Télécharger · Version 1", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe("Assurance habitation.txt");
});

test("recover documents from trash and preserve them through deactivation", async ({
  page,
}) => {
  await page.goto("/vault?view=all");
  await page
    .getByLabel("Sélectionner Facture internet", { exact: true })
    .check();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Mettre à la corbeille", exact: true })
    .click();
  await expect(page.locator(".vault-document")).toHaveCount(1);
  await page.getByRole("button", { name: /^Corbeille/ }).click();
  await expect(page.locator(".vault-document")).toHaveCount(1);
  await auth.request.put("/api/v1/applications/vault", {
    headers,
    data: { enabled: false },
  });
  expect((await auth.request.get("/api/v1/vault/documents")).status()).toBe(
    403,
  );
  await auth.request.put("/api/v1/applications/vault", {
    headers,
    data: { enabled: true },
  });
  await page.reload();
  await page
    .getByLabel("Sélectionner Facture internet", { exact: true })
    .check();
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "La corbeille est vide", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Tous les documents/ }).click();
  await expect(page.locator(".vault-document")).toHaveCount(2);
});

test("errors preserve drafts, keyboard tabs work, and empty search is recoverable", async ({
  page,
}) => {
  await page.goto("/vault?view=all");
  await page
    .locator(".vault-document-open")
    .filter({ hasText: "Assurance de la maison" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("textbox", { name: "Notes", exact: true })
    .fill("Brouillon à préserver");
  await page.route("**/api/v1/vault/documents/*", (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({ detail: "Ce contenu a changé." }),
        })
      : route.continue(),
  );
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("Ce contenu a changé");
  await expect(
    dialog.getByRole("textbox", { name: "Notes", exact: true }),
  ).toHaveValue("Brouillon à préserver");
  page.once("dialog", (d) => d.dismiss());
  await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Informations", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("tab", { name: /Versions/ })).toBeFocused();
  page.once("dialog", (d) => d.accept());
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Rechercher des documents" })
    .fill("not-in-this-vault-145");
  await expect(
    page.getByRole("heading", { name: "Aucun document trouvé" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await expect(page.locator(".vault-document")).toHaveCount(2);
});

for (const locale of ["fr", "en"])
  for (const theme of ["light", "dark", "system"]) {
    test(`mobile 320px, accessible controls and persistent grid — ${locale} ${theme}`, async ({
      page,
    }) => {
      await auth.request.put("/api/v1/preferences", {
        headers,
        data: { locale, theme },
      });
      await page.setViewportSize({ width: 320, height: 780 });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await page.goto("/vault?view=all");
      await expect(page.locator(".vault-document")).toHaveCount(2);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page
        .getByRole("button", {
          name: locale === "fr" ? "Vue grille" : "Grid view",
          exact: true,
        })
        .click();
      await expect(page.locator(".vault-documents")).toHaveClass(/is-grid/);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const actionSize = await page
        .locator(".vault-entry-actions")
        .first()
        .boundingBox();
      expect(actionSize!.width).toBeGreaterThanOrEqual(44);
      expect(actionSize!.height).toBeGreaterThanOrEqual(44);
      await page.locator(".vault-document-open").first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(
        await page
          .getByRole("dialog")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await page
        .getByRole("button", {
          name: locale === "fr" ? "Ouvrir la navigation" : "Open navigation",
          exact: true,
        })
        .click();
      await expect(page.locator(".application-sidebar")).toHaveAttribute(
        "aria-modal",
        "true",
      );
      await page.keyboard.press("Escape");
      await expect(page.locator("#vault-main-menu")).toBeFocused();
      await auth.request.put("/api/v1/vault/preferences", {
        headers,
        data: { view: "list" },
      });
    });
  }

test.describe("folder explorer", () => {
  let parent: { id: string; version: number },
    child: { id: string; version: number };
  test.beforeEach(async () => {
    await auth.request.put("/api/v1/preferences", {
      headers,
      data: { locale: "fr", theme: "light" },
    });
    await auth.request.put("/api/v1/vault/preferences", {
      headers,
      data: { view: "list" },
    });
  });
  test("root shows only root files; create nested folders in context and navigate breadcrumbs/history", async ({
    page,
  }) => {
    parent = await (
      await auth.request.post("/api/v1/vault/folders", {
        headers,
        data: { name: "Explorer 158" },
      })
    ).json();
    await page.goto("/vault");
    await expect(
      page.getByRole("heading", { name: "Mes fichiers", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator(".vault-document-open")
        .filter({ hasText: "Assurance de la maison" }),
    ).toHaveCount(0);
    await page
      .locator(".vault-folder-open")
      .filter({ hasText: "Explorer 158" })
      .click();
    await page
      .locator(".vault-heading-actions")
      .getByRole("button", { name: "Nouveau dossier", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("select")).toHaveCount(0);
    await expect(
      dialog.getByRole("button", {
        name: "Dossier parent Explorer 158",
        exact: true,
      }),
    ).toBeVisible();
    await dialog.getByLabel("Nom du dossier", { exact: true }).fill("Contrats");
    await dialog
      .getByRole("button", { name: "Enregistrer", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    child = (
      await (await auth.request.get("/api/v1/vault/overview")).json()
    ).folders.find(
      (f: { name: string; parent_id: string }) =>
        f.name === "Contrats" && f.parent_id === parent.id,
    );
    await page
      .locator(".vault-folder-open")
      .filter({ hasText: "Contrats" })
      .click();
    await expect(page.locator(".vault-explorer-path")).toContainText(
      "Mes fichiersExplorer 158Contrats",
    );
    await page
      .locator(".vault-explorer-path")
      .getByRole("button", { name: "Explorer 158", exact: true })
      .click();
    await expect(page.locator(".vault-folder-open")).toHaveCount(1);
    await page.goBack();
    await expect(
      page.getByRole("heading", { name: "Contrats", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Replier Explorer 158", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Déplier Explorer 158", exact: true }),
    ).toBeVisible();
  });

  test("right-click and keyboard menu restore focus; move browser can create a destination", async ({
    page,
  }) => {
    await page.goto("/vault?view=all");
    const row = page
      .locator(".vault-document")
      .filter({ hasText: "Facture internet" });
    await row.click({ button: "right" });
    await expect(
      page.getByRole("menuitem", { name: "Aperçu", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("End");
    await expect(
      page.getByRole("menuitem", {
        name: "Mettre à la corbeille",
        exact: true,
      }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(row.locator(".vault-document-open")).toBeFocused();
    await page.keyboard.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Déplacer", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("select")).toHaveCount(0);
    await dialog
      .locator(".vault-browser-list")
      .getByRole("button", { name: "Explorer 158", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Nouveau sous-dossier", exact: true })
      .click();
    await dialog.getByLabel("Nom du dossier", { exact: true }).fill("Factures");
    await dialog
      .getByRole("button", { name: "Créer le dossier", exact: true })
      .click();
    await expect(dialog.locator(".vault-destination")).toContainText(
      "Explorer 158 / Factures",
    );
    await dialog
      .getByRole("button", { name: "Déplacer ici", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    const current = (await docs()).items.find(
      (doc: { title: string }) => doc.title === "Facture internet",
    );
    const overview = await (
      await auth.request.get("/api/v1/vault/overview")
    ).json();
    expect(current.folder_id).toBe(
      overview.folders.find((f: { name: string }) => f.name === "Factures").id,
    );
  });

  test("drag a document into a folder, a folder into another, and a document up via breadcrumb", async ({
    page,
  }) => {
    await page.goto("/vault?view=all");
    const row = page
      .locator(".vault-document")
      .filter({ hasText: "Assurance de la maison" });
    await row.dragTo(
      page
        .locator(".vault-tree-row")
        .filter({ hasText: "Explorer 158" })
        .first(),
    );
    await expect(page.locator(".vault-notice")).toContainText(
      "1 document mis à jour",
    );
    let doc = (await docs()).items.find(
      (d: { title: string }) => d.title === "Assurance de la maison",
    );
    expect(doc.folder_id).toBe(parent.id);
    await page.goto(`/vault?folder=${parent.id}`);
    const card = page
      .locator(".vault-folder-card")
      .filter({ hasText: "Contrats" });
    await card.dragTo(
      page.locator(".vault-folder-card").filter({ hasText: "Factures" }),
    );
    await expect(page.locator(".vault-notice")).toContainText(
      "Dossier déplacé",
    );
    const overview = await (
      await auth.request.get("/api/v1/vault/overview")
    ).json();
    expect(
      overview.folders.find((f: { id: string }) => f.id === child.id).parent_id,
    ).toBe(
      overview.folders.find((f: { name: string }) => f.name === "Factures").id,
    );
    await page
      .locator(".vault-document")
      .filter({ hasText: "Assurance de la maison" })
      .dragTo(
        page
          .locator(".vault-explorer-path")
          .getByRole("button", { name: "Mes fichiers", exact: true }),
      );
    await expect(page.locator(".vault-document")).toHaveCount(0);
    doc = (await docs()).items.find(
      (d: { title: string }) => d.title === "Assurance de la maison",
    );
    expect(doc.folder_id).toBeNull();
  });

  test("invalid self/descendant drops do not write; multi-document moves are atomic and conflicts remain visible", async ({
    page,
  }) => {
    const hierarchy = await (
      await auth.request.get("/api/v1/vault/overview")
    ).json();
    parent = hierarchy.folders.find(
      (folder: { name: string }) => folder.name === "Explorer 158",
    );
    await page.goto("/vault");
    const parentCard = page
      .locator(".vault-folder-card")
      .filter({ hasText: "Explorer 158" });
    let writes = 0;
    page.on("request", (request) => {
      if (
        ["PUT", "POST"].includes(request.method()) &&
        request.url().includes("/vault/")
      )
        writes++;
    });
    const transfer = await page.evaluateHandle(() => new DataTransfer());
    await parentCard.dispatchEvent("dragstart", { dataTransfer: transfer });
    await parentCard.dispatchEvent("dragover", { dataTransfer: transfer });
    await parentCard.dispatchEvent("drop", { dataTransfer: transfer });
    await parentCard.dispatchEvent("dragend", { dataTransfer: transfer });
    await transfer.dispose();
    await page
      .getByRole("button", { name: "Déplier Explorer 158", exact: true })
      .click();
    await parentCard.dragTo(
      page.locator(".vault-tree-row").filter({ hasText: "Factures" }),
    );
    expect(writes).toBe(0);
    await parentCard
      .getByRole("button", { name: "Actions pour Explorer 158", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Déplacer", exact: true }).click();
    await expect(
      page
        .getByRole("dialog")
        .locator(".vault-browser-list")
        .getByRole("button", { name: "Explorer 158", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.goto("/vault?view=all");
    await page
      .getByLabel("Sélectionner Assurance de la maison", { exact: true })
      .check();
    await page
      .getByLabel("Sélectionner Facture internet", { exact: true })
      .check();
    await page.route("**/vault/documents/batch", (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Conflit de déplacement" }),
      }),
    );
    const row = page
      .locator(".vault-document")
      .filter({ hasText: "Assurance de la maison" });
    const target = page
      .locator(".vault-tree-row")
      .filter({ hasText: "Explorer 158" })
      .first();
    await row.dragTo(target);
    await expect(page.getByRole("alert")).toContainText(
      "Conflit de déplacement",
    );
    expect(
      (await docs()).items.find(
        (d: { title: string }) => d.title === "Assurance de la maison",
      ).folder_id,
    ).toBeNull();
    await expect(page.locator(".vault-document.is-selected")).toHaveCount(2);
    await page.unroute("**/vault/documents/batch");
    await row.dragTo(target);
    await expect(page.locator(".vault-document.is-selected")).toHaveCount(0);
    expect(
      (await docs()).items.every(
        (d: { folder_id: string }) => d.folder_id === parent.id,
      ),
    ).toBe(true);
  });

  test("touch long-press opens an in-bounds action sheet; scrolling and short taps do not trigger it", async ({
    browser,
  }) => {
    const mobile = await browser.newContext({
      baseURL: process.env.LIFE_E2E_URL,
      viewport: { width: 320, height: 780 },
      isMobile: true,
      hasTouch: true,
    });
    await mobile.addCookies(cookies);
    const page = await mobile.newPage();
    await page.goto("/vault?view=all");
    const row = page.locator(".vault-document-open").first();
    const rect = (await row.boundingBox())!;
    const session = await mobile.newCDPSession(page);
    const x = rect.x + 25,
      y = rect.y + 25;
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await page.waitForTimeout(650);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.getByRole("menu")).toBeVisible();
    const bounds = (await page.locator(".vault-context-menu").boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    await page.getByRole("button", { name: "Fermer", exact: true }).tap();
    // A fresh tap must work immediately; the previous release guard is gesture-scoped.
    await row.tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Fermer", exact: true })
      .tap();
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y - 45 }],
    });
    await page.waitForTimeout(650);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.getByRole("menu")).toHaveCount(0);
    await row.tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await mobile.close();
  });
});
