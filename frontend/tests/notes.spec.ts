import { expect, test, type BrowserContext } from "@playwright/test";
let auth: BrowserContext,
  cookies: Awaited<ReturnType<BrowserContext["cookies"]>>,
  headers: Record<string, string>;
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
  await auth.request.put("/api/v1/applications/notes", {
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
const noteDocument = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const create = async (title: string, extra = {}) => {
  const response = await auth.request.post("/api/v1/notes/pages", {
    headers,
    data: { id: crypto.randomUUID(), title, ...extra },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
};
const read = async (id: string) =>
  (await auth.request.get(`/api/v1/notes/pages/${id}`)).json();
const boardDocument = () => ({
  type: "doc",
  content: [
    {
      type: "kanban",
      attrs: {
        columns: [
          {
            id: "todo",
            title: "À faire",
            cards: [
              { id: "first", text: "Première idée" },
              { id: "second", text: "Deuxième idée" },
            ],
          },
          { id: "doing", title: "En cours", cards: [] },
          { id: "done", title: "Terminé", cards: [] },
        ],
      },
    },
  ],
});
function fields(p: Record<string, unknown>) {
  return Object.fromEntries(
    [
      "title",
      "icon",
      "cover",
      "content",
      "tags",
      "favorite",
      "is_template",
      "locked",
      "font",
      "full_width",
    ].map((k) => [k, p[k]]),
  );
}

test("kanban: insert, edit, drag between columns and reorder with API persistence", async ({
  page,
}) => {
  const note = await create("Kanban interactions", { full_width: true });
  await page.goto(`/notes?page=${note.id}`);
  await page.getByRole("textbox", { name: "Contenu de la page" }).click();
  await page.keyboard.type("/kanban");
  await page.keyboard.press("Enter");
  const board = page.getByRole("region", { name: "Tableau Kanban" });
  await expect(board.locator(".notes-kanban-column")).toHaveCount(3);
  const todo = board.getByRole("region", { name: "À faire", exact: true });
  const doing = board.getByRole("region", { name: "En cours", exact: true });
  for (const text of ["Plan the weekend", "Book the train"]) {
    await todo
      .getByRole("button", { name: "Ajouter une carte", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Texte de la carte" }).fill(text);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Ajouter une carte", exact: true })
      .click();
  }
  const source = await todo
    .getByRole("button", { name: "Plan the weekend", exact: true })
    .boundingBox();
  const target = await doing.locator(".notes-kanban-cards").boundingBox();
  await page.mouse.move(source!.x + 25, source!.y + 22);
  await page.mouse.down();
  await page.mouse.move(source!.x + 40, source!.y + 24, { steps: 4 });
  await page.mouse.move(target!.x + 60, target!.y + 25, { steps: 18 });
  await page.mouse.up();
  await expect(
    doing.getByRole("button", { name: "Plan the weekend", exact: true }),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await read(note.id)).content.content.find(
          (node: { type: string }) => node.type === "kanban",
        ).attrs.columns[1].cards[0]?.text,
    )
    .toBe("Plan the weekend");
  await doing
    .getByRole("button", { name: "Plan the weekend", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Texte de la carte" })
    .fill("Plan the weekend\nOne text field");
  await page
    .getByRole("combobox", { name: "Colonne", exact: true })
    .selectOption({ label: "À faire" });
  await page
    .getByRole("combobox", { name: "Position", exact: true })
    .selectOption({ label: "Avant Book the train" });
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(todo.locator(".notes-kanban-text").first()).toHaveText(
    "Plan the weekend\nOne text field",
  );
  const from = await todo.locator(".notes-kanban-grip").last().boundingBox();
  const to = await todo.locator(".notes-kanban-card").first().boundingBox();
  await page.mouse.move(from!.x + 22, from!.y + 22);
  await page.mouse.down();
  await page.mouse.move(from!.x + 30, from!.y + 22, { steps: 4 });
  await page.mouse.move(to!.x + 50, to!.y + 3, { steps: 15 });
  await page.mouse.up();
  await expect(todo.locator(".notes-kanban-text").first()).toHaveText(
    "Book the train",
  );
  await expect(page.locator(".notes-save-status")).toHaveText("Enregistré");
  await page.reload();
  await expect(todo.locator(".notes-kanban-text").first()).toHaveText(
    "Book the train",
  );
  await board.getByRole("button", { name: "Ajouter une colonne" }).click();
  await page.getByRole("textbox", { name: "Nom de la colonne" }).fill("Ideas");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(board.locator(".notes-kanban-column")).toHaveCount(4);
  await board
    .getByRole("button", { name: "Actions de la colonne : Ideas" })
    .click();
  await page
    .getByRole("textbox", { name: "Nom de la colonne" })
    .fill("Someday");
  await page
    .getByRole("combobox", { name: "Position", exact: true })
    .selectOption({ label: "Avant À faire" });
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(board.locator(".notes-kanban-column").first()).toHaveAttribute(
    "aria-label",
    "Someday",
  );
  await expect(page.locator(".notes-save-status")).toHaveText("Enregistré");
  const saved = await read(note.id);
  expect(
    saved.content.content
      .find((node: { type: string }) => node.type === "kanban")
      .attrs.columns[1].cards.map((card: { text: string }) => card.text),
  ).toEqual(["Book the train", "Plan the weekend\nOne text field"]);
});

test("kanban: keyboard controls, draft protection, failure recovery, deletion and locked view", async ({
  page,
}) => {
  const note = await create("Kanban recovery", { content: boardDocument() });
  await page.goto(`/notes?page=${note.id}`);
  const grip = page.getByRole("button", {
    name: "Déplacer la carte : Première idée",
    exact: true,
  });
  await grip.focus();
  await page.keyboard.press("Enter");
  const text = page.getByRole("textbox", { name: "Texte de la carte" });
  await expect(text).toBeFocused();
  await text.fill("Brouillon conservé");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Escape");
  await expect(text).toHaveValue("Brouillon conservé");
  await page.route(`**/api/v1/notes/pages/${note.id}`, async (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({
          status: 503,
          json: { detail: "Temporary board failure" },
        })
      : route.continue(),
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Déplacer la carte : Brouillon conservé",
      exact: true,
    }),
  ).toBeFocused();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Le service est momentanément indisponible" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Brouillon conservé", exact: true }),
  ).toBeVisible();
  await page.unroute(`**/api/v1/notes/pages/${note.id}`);
  await page.keyboard.press("Control+s");
  await expect(page.locator(".notes-save-status")).toHaveText("Enregistré");
  await page
    .getByRole("button", { name: "Brouillon conservé", exact: true })
    .click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Supprimer la carte", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Brouillon conservé", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Annuler la modification", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Brouillon conservé", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".notes-save-status")).toHaveText("Enregistré");
  const fresh = await read(note.id);
  await auth.request.put(`/api/v1/notes/pages/${note.id}`, {
    headers,
    data: { ...fields(fresh), expected_version: fresh.version, locked: true },
  });
  await page.reload();
  await expect(page.locator(".notes-kanban-text").first()).toHaveText(
    "Brouillon conservé",
  );
  await expect(page.locator(".notes-kanban button")).toHaveCount(0);
});

test("kanban: mobile horizontal swipe, touch drag, themes and languages at 320px", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const note = await create("Mobile Kanban", {
    content: boardDocument(),
    full_width: true,
  });
  const mobile = await browser.newContext({
    baseURL: process.env.LIFE_E2E_URL ?? "http://127.0.0.1:18106",
    viewport: { width: 320, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await mobile.addCookies(cookies);
  const page = await mobile.newPage();
  try {
    for (const locale of ["fr", "en"])
      for (const theme of ["light", "dark", "system"]) {
        await auth.request.put("/api/v1/preferences", {
          headers,
          data: { locale, theme },
        });
        await page.emulateMedia({
          colorScheme: "dark",
          reducedMotion: "reduce",
        });
        await page.goto(`/notes?page=${note.id}`);
        await expect(page.locator(".notes-kanban-card")).toHaveCount(2);
        const measures = await page.evaluate(() => {
          const board = document.querySelector<HTMLElement>(
            ".notes-kanban-scroll",
          )!;
          return {
            page: document.documentElement.scrollWidth,
            viewport: innerWidth,
            board: board.clientWidth,
            content: board.scrollWidth,
            controls: [...board.querySelectorAll("button")].map((button) => ({
              width: button.getBoundingClientRect().width,
              height: button.getBoundingClientRect().height,
            })),
          };
        });
        expect(measures.page).toBeLessThanOrEqual(measures.viewport);
        expect(measures.content).toBeGreaterThan(measures.board);
        expect(
          measures.controls.every(
            (control) => control.width >= 44 && control.height >= 44,
          ),
        ).toBeTruthy();
      }
    const cdp = await mobile.newCDPSession(page);
    const board = page.locator(".notes-kanban-scroll");
    await board.scrollIntoViewIfNeeded();
    const bounds = await board.boundingBox();
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      touchX = 0,
      touchY = 0,
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: touchX, y: touchY }],
      });
    const swipeY = bounds!.y + 25;
    await touch("touchStart", 270, swipeY);
    for (let offset = 0; offset < 190; offset += 20)
      await touch("touchMove", 270 - offset, swipeY);
    await touch("touchEnd");
    await expect
      .poll(() => board.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(80);
    await board.evaluate((element) => {
      element.scrollLeft = 0;
    });
    await page.waitForTimeout(300);
    const grip = await page.locator(".notes-kanban-grip").first().boundingBox();
    await touch("touchStart", grip!.x + 22, grip!.y + 22);
    await page.waitForTimeout(280);
    await touch("touchMove", grip!.x + 10, grip!.y + 22);
    await expect(page.locator(".notes-kanban-overlay")).toBeVisible();
    await touch("touchMove", 300, grip!.y + 25);
    await expect
      .poll(() => board.evaluate((element) => element.scrollLeft), {
        intervals: [16],
      })
      .toBeGreaterThan(200);
    await touch("touchMove", 160, grip!.y + 25);
    const destination = await board
      .locator(".notes-kanban-column")
      .nth(1)
      .boundingBox();
    await touch(
      "touchMove",
      Math.min(290, Math.max(30, destination!.x + 60)),
      destination!.y + 65,
    );
    await expect(board.locator(".notes-kanban-column").nth(1)).toHaveClass(
      /is-over/,
    );
    await touch("touchEnd");
    await expect
      .poll(
        async () =>
          (await read(note.id)).content.content[0].attrs.columns[1].cards
            .length,
      )
      .toBe(1);
  } finally {
    await mobile.close();
    await auth.request.put("/api/v1/preferences", {
      headers,
      data: { locale: "fr", theme: "light" },
    });
  }
});

test("write, format, slash commands, table, undo and persist across reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/notes");
  await page
    .locator("main")
    .getByRole("button", { name: "Nouvelle page", exact: true })
    .click();
  const title = page.getByRole("textbox", {
    name: "Titre de la page",
    exact: true,
  });
  await title.fill("Carnet de recherche");
  const editor = page.getByRole("textbox", { name: "Contenu de la page" });
  await editor.click();
  await page.keyboard.type("Une idee a conserver.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/heading2");
  await expect(
    page.getByRole("listbox", { name: "Insérer un bloc" }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Pistes a explorer");
  await expect(page.locator(".notes-prose h2")).toHaveText("Pistes a explorer");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await page
    .locator(".notes-slash")
    .getByRole("option", { name: "Liste à cocher", exact: true })
    .click();
  await page.keyboard.type("Lire les references");
  await expect(
    page.locator('.notes-prose input[type="checkbox"]'),
  ).toBeVisible();
  await page.locator('.notes-prose input[type="checkbox"]').check();
  const id = new URL(page.url()).searchParams.get("page")!;
  await expect
    .poll(async () => JSON.stringify((await read(id)).content))
    .toContain("Lire les references");
  await page.reload();
  await expect(title).toHaveValue("Carnet de recherche");
  await expect(
    page.locator('.notes-prose input[type="checkbox"]'),
  ).toBeChecked();
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page
    .getByRole("button", { name: "Insérer un bloc", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Tableau", exact: true })
    .click();
  await expect(page.locator(".notes-prose table")).toBeVisible();
  await page.locator(".notes-prose th").first().click();
  await page.keyboard.type("Sujet");
  await page
    .getByRole("button", { name: "Ajouter une ligne", exact: true })
    .click();
  await expect(page.locator(".notes-prose tr")).toHaveCount(4);
  await expect
    .poll(async () => JSON.stringify((await read(id)).content))
    .toContain("Sujet");
  await page
    .getByRole("button", { name: "Annuler la modification", exact: true })
    .click();
  await expect(page.locator(".notes-prose tr")).toHaveCount(3);
  await page.keyboard.press("Control+s");
  await expect(page.locator(".notes-save-status")).toHaveText("Enregistré");
  // Server JSONB normalizes key order: autosave must preserve the cursor and undo stack.
  await page
    .locator(".notes-prose > p")
    .first()
    .evaluate((paragraph) => {
      (paragraph.closest("[contenteditable]") as HTMLElement).focus();
      const range = window.document.createRange();
      range.setStart(paragraph.firstChild!, 4);
      range.collapse(true);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    });
  await page.keyboard.type("Avant ");
  await expect(page.locator(".notes-save-status")).toHaveText("Enregistré");
  await page.keyboard.type("encore ");
  await expect(page.locator(".notes-prose > p").first()).toHaveText(
    "Une Avant encore idee a conserver.",
  );
  await expect(page.locator(".notes-save-status")).toHaveText("Enregistré");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".notes-prose > p").first()).toHaveText(
    "Une Avant idee a conserver.",
  );
  expect(errors).toEqual([]);
});

test("nested organization, appearance, favorites, search and reversible archive", async ({
  page,
}) => {
  const uniqueText = `Un carnet lie a son projet. ${crypto.randomUUID()}`;
  const parent = await create("Projet atelier");
  await page.goto(`/notes?page=${parent.id}`);
  let releaseCreation!: () => void;
  const creationGate = new Promise<void>((resolve) => {
    releaseCreation = resolve;
  });
  await page.route("**/api/v1/notes/pages", async (route) => {
    if (route.request().method() === "POST") await creationGate;
    await route.continue();
  });
  await page
    .locator("main")
    .getByRole("button", { name: "Ajouter une sous-page", exact: true })
    .click();
  await expect(
    page.getByLabel("Titre de la page", { exact: true }),
  ).toBeDisabled();
  releaseCreation();
  await expect(page).not.toHaveURL(new RegExp(`page=${parent.id}`));
  await page.unroute("**/api/v1/notes/pages");
  await page
    .getByLabel("Titre de la page", { exact: true })
    .fill("Sources du projet");
  const childId = new URL(page.url()).searchParams.get("page")!;
  await page.getByRole("textbox", { name: "Contenu de la page" }).click();
  await page.keyboard.type(uniqueText);
  await page
    .getByRole("button", { name: "Personnaliser la page", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "🌿", exact: true }).click();
  await dialog.getByRole("button", { name: "Jardin", exact: true }).click();
  await dialog
    .getByLabel("Étiquettes", { exact: true })
    .fill("Atelier, Recherche");
  await dialog.getByLabel("Typographie", { exact: true }).selectOption("serif");
  await dialog.getByRole("button", { name: "Appliquer", exact: true }).click();
  await page
    .getByRole("button", { name: "Ajouter aux favoris", exact: true })
    .click();
  await expect.poll(async () => (await read(childId)).favorite).toBe(true);
  expect((await read(childId)).parent_id).toBe(parent.id);
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Rechercher", exact: true })
    .fill(uniqueText);
  await expect(
    page.getByRole("option").filter({ hasText: uniqueText }),
  ).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Actions de la page", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Déplacer", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Page parente", { exact: true })
    .selectOption("");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Déplacer", exact: true })
    .click();
  await expect.poll(async () => (await read(childId)).parent_id).toBe(null);
  await page
    .getByRole("button", { name: "Actions de la page", exact: true })
    .click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Archiver la page", exact: true })
    .click();
  await expect(page.locator(".notes-banner")).toContainText(
    "Cette page est archivée",
  );
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(page.locator(".notes-banner")).toHaveCount(0);
  await expect(page.locator(".notes-prose")).toContainText(
    "Un carnet lie a son projet.",
  );
  await page
    .getByRole("button", { name: "Actions de la page", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Verrouiller la rédaction", exact: true })
    .click();
  await expect.poll(async () => (await read(childId)).locked).toBe(true);
  await page
    .getByRole("button", { name: "Déverrouiller la rédaction", exact: true })
    .click();
  await page
    .getByLabel("Titre de la page", { exact: true })
    .fill("Écriture après déverrouillage");
  await expect
    .poll(async () => (await read(childId)).title)
    .toBe("Écriture après déverrouillage");
  await expect(page.locator(".notes-save-error")).toHaveCount(0);
});

test("conflict preserves draft, recovery copy and append-only history restore", async ({
  page,
}) => {
  const original = await create("Conflit", {
    content: noteDocument("Texte initial"),
  });
  await page.goto(`/notes?page=${original.id}`);
  await expect(
    page.getByLabel("Titre de la page", { exact: true }),
  ).toHaveValue("Conflit");
  const remote = await auth.request.put(`/api/v1/notes/pages/${original.id}`, {
    headers,
    data: {
      ...fields(original),
      title: "Version distante",
      expected_version: original.version,
    },
  });
  expect(remote.ok()).toBeTruthy();
  await page.getByRole("textbox", { name: "Contenu de la page" }).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Mon brouillon local.");
  await expect(page.locator(".notes-save-error")).toBeVisible();
  expect((await read(original.id)).title).toBe("Version distante");
  await expect(page.locator(".notes-prose")).toContainText(
    "Mon brouillon local.",
  );
  await page
    .getByRole("button", {
      name: "Enregistrer comme nouvelle page",
      exact: true,
    })
    .click();
  await expect(page).not.toHaveURL(new RegExp(`page=${original.id}`));
  const copyId = new URL(page.url()).searchParams.get("page")!;
  await expect
    .poll(async () => JSON.stringify((await read(copyId)).content))
    .toContain("Mon brouillon local.");
  await page
    .getByLabel("Titre de la page", { exact: true })
    .fill("Version corrigee");
  await expect
    .poll(async () => (await read(copyId)).title)
    .toBe("Version corrigee");
  await page
    .getByRole("button", { name: "Historique des versions", exact: true })
    .click();
  await page
    .locator(".notes-revision-list")
    .getByRole("button")
    .filter({ hasText: "Version 1" })
    .click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Restaurer cette version", exact: true })
    .click();
  await expect(
    page.getByLabel("Titre de la page", { exact: true }),
  ).toHaveValue("Conflit");
  expect(
    (
      await (
        await auth.request.get(`/api/v1/notes/pages/${copyId}/revisions`)
      ).json()
    ).length,
  ).toBeGreaterThanOrEqual(3);
});

test("templates, import/export and private image round trip", async ({
  page,
}) => {
  await page.goto("/notes?view=templates");
  await page
    .locator(".notes-template-grid")
    .getByRole("button")
    .filter({ hasText: "Notes de réunion" })
    .click();
  await expect(
    page.getByLabel("Titre de la page", { exact: true }),
  ).toHaveValue("Notes de réunion");
  await expect(page.locator(".notes-prose h2")).toHaveCount(4);
  await page
    .getByRole("button", { name: "Insérer un bloc", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Image", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Fichier", { exact: true })
    .setInputFiles({
      name: "pixel.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGOMbs9nIAUwkaR6VMOohiGlAQA5pgFx3LAu4wAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
  await page
    .getByRole("dialog")
    .getByLabel("Description de l’image", { exact: true })
    .fill("Image de recette");
  await page
    .getByRole("button", { name: "Ajouter l’image", exact: true })
    .click();
  await expect(
    page.locator('.notes-prose img[alt="Image de recette"]'),
  ).toBeVisible();
  await expect
    .poll(async () =>
      page
        .locator(".notes-prose img")
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page
    .getByRole("button", { name: "Actions de la page", exact: true })
    .click();
  const exported = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exporter en Markdown", exact: true })
    .click();
  expect((await exported).suggestedFilename()).toMatch(/\.md$/);
  await page.goto("/notes");
  await page
    .locator("main")
    .getByRole("button", { name: "Importer", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Fichier", { exact: true })
    .setInputFiles({
      name: "recueil.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("# Carnet importe\n\nUne **idee** en Markdown."),
    });
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Importer", exact: true })
    .click();
  await expect(
    page.getByLabel("Titre de la page", { exact: true }),
  ).toHaveValue("Carnet importe");
  await expect(page.locator(".notes-prose strong")).toHaveText("idee");
});

test("French/English, light/dark/system, 320px navigation and draft guards", async ({
  page,
}) => {
  const note = await create("Mobile notebook", {
    content: noteDocument("A private thought for tomorrow."),
  });
  for (const locale of ["fr", "en"] as const)
    for (const theme of ["light", "dark", "system"] as const) {
      await auth.request.put("/api/v1/preferences", {
        headers,
        data: { locale, theme },
      });
      await page.setViewportSize({ width: 320, height: 844 });
      await page.goto(`/notes?page=${note.id}`);
      await expect(
        page.getByRole("textbox", {
          name: locale === "fr" ? "Titre de la page" : "Page title",
          exact: true,
        }),
      ).toHaveValue("Mobile notebook");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBeTruthy();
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
      await expect(
        page.getByRole("link", { name: "Documentation", exact: true }),
      ).toHaveAttribute(
        "href",
        locale === "fr" ? "/documentation/notes/" : "/documentation/en/notes/",
      );
      expect(
        await page
          .locator("#notes-main")
          .evaluate((node) => (node as HTMLElement).inert),
      ).toBeTruthy();
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", {
          name: locale === "fr" ? "Ouvrir la navigation" : "Open navigation",
          exact: true,
        }),
      ).toBeFocused();
    }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route(/\/api\/v1\/notes\/pages\/[^/]+$/, async (route) => {
    if (route.request().method() === "PUT")
      await route.fulfill({ status: 503, json: { detail: "Test offline" } });
    else await route.continue();
  });
  await page.getByLabel("Page title", { exact: true }).fill("Keep this draft");
  await expect(page.locator(".notes-save-error")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "LifeOS, home" }).click();
  await expect(page.getByLabel("Page title", { exact: true })).toHaveValue(
    "Keep this draft",
  );
  expect(new URL(page.url()).pathname).toBe("/notes");
});
