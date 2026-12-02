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
  await page.goto("/vault");
  await expect(
    page.getByRole("heading", { name: "Vos essentiels, au même endroit." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Ajouter des documents", exact: true })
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
  await page.goto("/vault");
  await page
    .getByRole("button", { name: "Nouveau dossier", exact: true })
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
    .getByRole("combobox", { name: "Dossier", exact: true })
    .selectOption({ label: "Maison" });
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

test("rename and delete a root folder without a self-parent or navigation guard conflict", async ({ page }) => {
  const response = await auth.request.post("/api/v1/vault/folders", {
    headers, data: { name: "Dossier temporaire" },
  });
  expect(response.status()).toBe(201);
  const folder = await response.json();
  await page.goto(`/vault?folder=${folder.id}`);
  await page.getByRole("button", { name: "Modifier le dossier", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox")).toHaveValue("");
  await dialog.getByLabel("Nom du dossier", { exact: true }).fill("Dossier renommé");
  await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Dossier renommé", exact: true })).toBeVisible();
  page.once("dialog", (confirmation) => confirmation.accept());
  await page.getByRole("button", { name: "Supprimer le dossier", exact: true }).click();
  await expect(page).toHaveURL(/\/vault$/);
  await expect(page.getByRole("heading", { name: "Tous les documents", exact: true })).toBeVisible();
  const overview = await (await auth.request.get("/api/v1/vault/overview")).json();
  expect(overview.folders.some((item: { id: string }) => item.id === folder.id)).toBe(false);
});

test("PDF remains readable without a built-in viewer, including on mobile", async ({ page }) => {
  const original = await readFile(new URL("./fixtures/vault-preview.pdf", import.meta.url));
  const response = await auth.request.post("/api/v1/vault/files?filename=preview.pdf", {
    headers: { ...headers, "Content-Type": "application/octet-stream" }, data: original,
  });
  expect(response.status()).toBe(201);
  const doc = await response.json();
  await page.addInitScript(() => Object.defineProperty(navigator, "pdfViewerEnabled", { get: () => false }));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`/vault?document=${doc.id}`);
  await expect(page.locator(".vault-preview pre")).toContainText("Vault preview fixture");
  await expect(page.locator(".vault-preview iframe")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const download = await auth.request.get(`/api/v1/vault/documents/${doc.id}/content`);
  expect(await download.body()).toEqual(original);
  for (const action of ["trash", "delete"]) {
    const current = await (await auth.request.get(`/api/v1/vault/documents/${doc.id}`)).json();
    const mutation = await auth.request.post("/api/v1/vault/documents/batch", {
      headers, data: { documents: [{ id: doc.id, expected_version: current.version }], action },
    });
    expect(mutation.ok()).toBeTruthy();
  }
});

test("replace a document without losing the downloadable original", async ({
  page,
}) => {
  await page.goto("/vault");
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
  await page.goto("/vault");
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
  await page.goto("/vault");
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
      await page.goto("/vault");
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
