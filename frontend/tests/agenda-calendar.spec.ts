import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.use({ timezoneId: "Europe/Paris" });
let cleanupHeaders: Record<string, string> | undefined;
test.afterEach(async ({ page }) => {
  if (cleanupHeaders) {
    await page.request.put("/api/v1/applications/agenda", {
      headers: cleanupHeaders,
      data: { enabled: false },
    });
  }
  cleanupHeaders = undefined;
});
async function setup(page: Page) {
  const login = await page.request.post("/api/v1/auth/session", {
    data: {
      username: process.env.LIFE_E2E_USERNAME ?? "browser-test",
      password: process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password",
    },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  const headers = { "X-CSRF-Token": (await login.json()).csrf_token };
  cleanupHeaders = headers;
  const api = async (
    path: string,
    data?: unknown,
    method = data ? "POST" : "GET",
  ) => {
    const result = await page.request.fetch(`/api/v1${path}`, {
      method,
      headers,
      data,
    });
    expect(result.ok(), await result.text()).toBeTruthy();
    return result.json();
  };
  await api("/preferences", { locale: "fr", theme: "light" }, "PUT");
  for (const id of ["tasks", "agenda"])
    await api(`/applications/${id}`, { enabled: true }, "PUT");
  const space = await api("/workspaces", {
    name: `Agenda ${randomUUID().slice(0, 8)}`,
  });
  const tasks = [];
  for (const title of ["Préparer la présentation", "Relire les notes"])
    tasks.push(await api("/tasks", { title, workspace_id: space.id }));
  return { api, tasks, space };
}
const event = (page: Page, title: string) =>
  page
    .locator(".agenda-event")
    .filter({ has: page.getByText(title, { exact: true }) });
const dialog = (page: Page) => page.getByRole("dialog");
async function editFields(page: Page, title: string) {
  await dialog(page).getByLabel("Titre", { exact: true }).fill(title);
  await dialog(page).getByLabel("Date", { exact: true }).fill("2026-03-23");
  await dialog(page).getByLabel("Heure de début").fill("09:00");
  await dialog(page).getByLabel("Heure de fin").fill("11:00");
  await dialog(page).getByLabel("Fuseau horaire").fill("Europe/Paris");
}

test("bloc du lundi : tâches, résolution synchronisée, prochaine semaine vide, déplacement et suppression", async ({
  page,
}) => {
  const { api, tasks } = await setup(page);
  const title = `Travail ${randomUUID().slice(0, 6)}`;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/agenda?date=2026-03-23&view=week");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await editFields(page, title);
  await dialog(page)
    .getByRole("combobox", { name: "Répétition", exact: true })
    .selectOption("weekly");
  await dialog(page)
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(event(page, title)).toHaveCount(1);
  await event(page, title).click();
  for (const task of tasks) {
    await dialog(page)
      .getByLabel("Rechercher une tâche existante")
      .fill(task.title);
    // Select the exact reference when other suites have similarly named tasks.
    const result = dialog(page)
      .locator(".agenda-task-search li")
      .filter({ hasText: task.title })
      .filter({ hasText: task.workspace_name });
    await result
      .getByRole("button", { name: `Assigner ${task.title}`, exact: true })
      .click();
    await expect(
      dialog(page).getByRole("link", {
        name: `Ouvrir la tâche : ${task.title}`,
      }),
    ).toBeVisible();
  }
  await dialog(page)
    .getByRole("button", { name: `Terminer ${tasks[0].title}`, exact: true })
    .click();
  await expect(
    dialog(page).getByRole("button", { name: `Terminée ${tasks[0].title}` }),
  ).toBeDisabled();
  expect((await api(`/tasks/${tasks[0].id}`)).completed_at).toBeTruthy();
  const listing = await api(
    "/agenda/occurrences?since=2026-03-23&until=2026-03-30",
  );
  const first = listing.items.find(
    (o: any) => o.title === title && o.key === "2026-03-23",
  );
  const next = listing.items.find(
    (o: any) => o.title === title && o.key === "2026-03-30",
  );
  expect(next.assignments).toEqual([]);
  expect(first.starts_at).toContain("T08:00");
  expect(next.starts_at).toContain("T07:00");
  await dialog(page)
    .getByRole("link", { name: `Ouvrir la tâche : ${tasks[0].title}` })
    .click();
  await expect(page).toHaveURL(new RegExp(`/tasks.*task=${tasks[0].id}`));
  await expect(dialog(page).getByLabel("Titre", { exact: true })).toHaveValue(
    tasks[0].title,
  );
  await page.keyboard.press("Escape");
  const latest = await api(`/tasks/${tasks[0].id}`);
  await api(`/tasks/${tasks[0].id}/reopen`, {
    expected_version: latest.version,
  });
  await page.goto("/agenda?date=2026-03-23&view=week");
  await event(page, title).click();
  await expect(
    dialog(page).getByRole("button", {
      name: `Terminer ${tasks[0].title}`,
      exact: true,
    }),
  ).toBeEnabled();
  await dialog(page).getByRole("button", { name: "Modifier l’entrée" }).click();
  await expect(
    dialog(page).getByRole("combobox", { name: "Appliquer à", exact: true }),
  ).toHaveValue("occurrence");
  await dialog(page).getByLabel("Date", { exact: true }).fill("2026-03-24");
  await dialog(page).getByLabel("Heure de début").fill("14:00");
  await dialog(page).getByLabel("Heure de fin").fill("16:00");
  await dialog(page)
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(event(page, title)).toContainText("14:00");
  await event(page, title).click();
  await expect(
    dialog(page).locator(".agenda-assigned > .agenda-task-list li"),
  ).toHaveCount(2);
  await dialog(page)
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await dialog(page)
    .locator(".agenda-callout")
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await expect(event(page, title)).toHaveCount(0);
  await page.getByRole("button", { name: "Période suivante" }).click();
  await event(page, title).click();
  await expect(
    dialog(page).locator(".agenda-assigned > .agenda-task-list li"),
  ).toHaveCount(0);
  await dialog(page)
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await dialog(page)
    .getByRole("combobox", { name: "Appliquer à", exact: true })
    .selectOption("series");
  await dialog(page)
    .locator(".agenda-callout")
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await expect(event(page, title)).toHaveCount(0);
  expect((await api(`/tasks/${tasks[0].id}`)).title).toBe(tasks[0].title);
  expect(errors).toEqual([]);
});

test("Planifier depuis le détail et le menu Tâches : nouveau bloc puis bloc existant", async ({
  page,
}) => {
  const { api, tasks, space } = await setup(page);
  const title = `Planification ${randomUUID().slice(0, 6)}`;
  await page.goto(`/tasks?space=${space.id}&task=${tasks[0].id}`);
  await dialog(page)
    .getByRole("button", { name: "Planifier", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/agenda\\?task=${tasks[0].id}`));
  await page.getByRole("button", { name: "Nouveau bloc" }).click();
  await editFields(page, title);
  await dialog(page)
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await event(page, title).click();
  await expect(
    dialog(page).getByRole("link", {
      name: `Ouvrir la tâche : ${tasks[0].title}`,
    }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto(`/tasks?space=${space.id}`);
  await page
    .locator(`[data-task-id="${tasks[1].id}"]`)
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Planifier", exact: true }).click();
  await page.locator(".agenda-date-picker input").fill("2026-03-23");
  await event(page, title).click();
  await dialog(page)
    .getByRole("button", { name: "Assigner cette tâche au bloc" })
    .click();
  await expect(
    dialog(page).locator(".agenda-assigned > .agenda-task-list li"),
  ).toHaveCount(2);
  await page.reload();
  await event(page, title).click();
  await expect(
    dialog(page).locator(".agenda-assigned > .agenda-task-list li"),
  ).toHaveCount(2);
  await dialog(page)
    .getByRole("button", { name: `Retirer ${tasks[1].title}` })
    .click();
  await expect(
    dialog(page).locator(".agenda-assigned > .agenda-task-list li"),
  ).toHaveCount(1);
  expect((await api(`/tasks/${tasks[1].id}`)).title).toBe(tasks[1].title);
});

test("mobile 320, brouillon protégé, erreurs récupérables, FR/EN et désactivation", async ({
  page,
}) => {
  const { api } = await setup(page);
  const mobileTitle = `Rendez-vous mobile ${randomUUID().slice(0, 6)}`;
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/agenda?date=2026-04-04");
  await expect(page.locator(".application-breadcrumb")).toContainText("Jour");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await dialog(page).getByLabel("Titre", { exact: true }).fill(mobileTitle);
  await dialog(page)
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption("appointment");
  await dialog(page)
    .getByRole("combobox", { name: "Répétition", exact: true })
    .selectOption("monthly");
  page.once("dialog", (d) => d.dismiss());
  await page.keyboard.press("Escape");
  await expect(dialog(page).getByLabel("Titre", { exact: true })).toHaveValue(
    mobileTitle,
  );
  await page.route("**/api/v1/agenda/entries", (r) =>
    r.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"detail":"Essai indisponible"}',
    }),
  );
  await dialog(page)
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog(page).getByRole("alert")).toContainText(
    "Le service est momentanément indisponible",
  );
  await expect(dialog(page).getByLabel("Titre", { exact: true })).toHaveValue(
    mobileTitle,
  );
  await page.unroute("**/api/v1/agenda/entries");
  await dialog(page)
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(event(page, mobileTitle)).toHaveCount(1);
  await api("/applications/agenda", { enabled: false }, "PUT");
  await page.reload();
  await expect(page.locator(".agenda-event")).toHaveCount(0);
  await api("/applications/agenda", { enabled: true }, "PUT");
  await api("/preferences", { locale: "en", theme: "dark" }, "PUT");
  await page.goto("/agenda?date=2026-04-04");
  await expect(
    page.getByRole("heading", { name: "Your calendar" }),
  ).toBeVisible();
  await expect(event(page, mobileTitle)).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/agenda-calendar-mobile-en.png",
    fullPage: true,
  });
  await event(page, mobileTitle).focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(event(page, mobileTitle)).toBeFocused();
});

test("date de navigation bornée et référence en cours de chargement", async ({
  page,
}) => {
  const { tasks } = await setup(page);
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `**/api/v1/agenda/task-options/${tasks[0].id}`,
    async (route) => {
      await waiting;
      await route.continue();
    },
  );
  await page.goto(`/agenda?date=9999-12-31&task=${tasks[0].id}`);
  await expect(
    page.getByRole("heading", { name: "Votre agenda" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ajouter", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Nouveau bloc" }),
  ).toBeDisabled();
  release();
  await expect(
    page.getByRole("button", { name: "Nouveau bloc" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Quitter la planification" }).click();
  await page.locator(".agenda-date-picker input").fill("9998-12-31");
  await expect(page.locator(".agenda-day-heading")).toHaveCount(4);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Période suivante" }).click();
  await expect(page.locator(".agenda-date-picker input")).toHaveValue(
    "9998-12-31",
  );
});

test("Planifier attend la confirmation des modifications Tâches", async ({
  page,
}) => {
  const { tasks, space } = await setup(page);
  await page.goto(`/tasks?space=${space.id}&task=${tasks[0].id}`);
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/api/v1/tasks/${tasks[0].id}`, async (route) => {
    if (route.request().method() === "PATCH") await waiting;
    await route.continue();
  });
  await dialog(page)
    .getByLabel("Titre", { exact: true })
    .fill("Tâche enregistrée avant planification");
  await dialog(page)
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog(page)).toHaveCount(0);
  await page
    .locator(`[data-task-id="${tasks[0].id}"]`)
    .click({ button: "right" });
  await expect(
    page.getByRole("menuitem", { name: "Planifier", exact: true }),
  ).toBeDisabled();
  release();
  await expect(
    page.getByRole("menuitem", { name: "Planifier", exact: true }),
  ).toBeEnabled();
  await page.getByRole("menuitem", { name: "Planifier", exact: true }).click();
  await expect(page.locator(".agenda-planning")).toContainText(
    "Tâche enregistrée avant planification",
  );
});
