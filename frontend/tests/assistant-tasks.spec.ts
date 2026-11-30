import { expect, test, type Page } from "@playwright/test";
import { fixture, now } from "./assistant-fixture";
import type { Task, Workspace, Section } from "../src/apps/tasks/types";
import type { Snippet } from "../src/platform/assistant/types";

const space: Workspace = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Personnel",
  description: "Vie quotidienne",
  parent_id: null,
  color: "#748b79",
  position: 0,
  archived_at: null,
  created_at: now,
};
const section: Section = {
  id: "20000000-0000-4000-8000-000000000001",
  workspace_id: space.id,
  name: "Maison",
  description: "",
  color: "#748b79",
  position: 0,
  visibility: "both",
  archived_at: null,
};
const status = {
  id: "30000000-0000-4000-8000-000000000001",
  workspace_id: space.id,
  name: "À faire",
  color: "#748b79",
  position: 0,
  is_completed: false,
};
function task(i: number): Task {
  return {
    id: `40000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    workspace_id: space.id,
    workspace_name: space.name,
    section_id: section.id,
    section_name: section.name,
    status_id: status.id,
    status_name: status.name,
    title: i === 0 ? "Lire dix pages" : `Tâche ${i + 1}`,
    description: "Une note personnelle complète",
    priority: i === 0 ? 1 : 4,
    due_date: "2026-11-30",
    recurrence: null,
    recurrence_completed: 0,
    label_ids: [],
    position: i,
    version: 1,
    created_at: now,
    updated_at: now,
    completed_at: null,
    archived_at: null,
    parent_archived: false,
  };
}
async function setup(page: Page, locale = "fr", theme = "light", count = 23) {
  const data = await fixture(page);
  data.session.locale = locale;
  data.session.theme = theme;
  const tasks = Array.from({ length: count }, (_, i) => task(i));
  const workspaces = [{ ...space }];
  const sections = [{ ...section }];
  const writes: {
    path: string;
    body: Record<string, unknown>;
    csrf?: string;
  }[] = [];
  const state = {
    failRead: false,
    conflict: false,
    requests: 0,
    completedStatusFirst: false,
  };
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/v1", "");
    const method = request.method();
    if (
      !path.startsWith("/tasks") &&
      !path.startsWith("/workspaces") &&
      !path.startsWith("/scheduling")
    )
      return route.fallback();
    const body = method === "GET" ? {} : (request.postDataJSON() ?? {});
    const json = (value: unknown, status = 200) =>
      route.fulfill({ json: value, status });
    if (method !== "GET")
      writes.push({ path, body, csrf: request.headers()["x-csrf-token"] });
    if (path === "/scheduling/parse")
      return json({
        status: "none",
        title: body.text,
        matched_text: null,
        due_date: null,
        recurrence: null,
        dates: [],
      });
    if (method === "GET" && state.failRead)
      return json({ detail: "Lecture indisponible" }, 503);
    if (path === "/tasks/context") {
      const id = url.searchParams.get("workspace_id");
      const list = workspaces.filter((w) =>
        id
          ? w.id === id
          : !!w.archived_at === (url.searchParams.get("archived") === "true"),
      );
      const offset = Number(url.searchParams.get("offset") || 0);
      const items = list.slice(offset, offset + 20);
      return json({
        workspaces: items,
        sections: sections.filter((s) =>
          items.some((w) => w.id === s.workspace_id),
        ),
        statuses: state.completedStatusFirst
          ? [
              {
                ...status,
                id: "done-status",
                is_completed: true,
                name: "Fait",
              },
              status,
            ]
          : [status],
        labels: [],
        total: list.length,
        offset,
        limit: 20,
      });
    }
    if (path === "/workspaces" && method === "GET")
      return json(
        workspaces.filter(
          (w) =>
            !!w.archived_at === (url.searchParams.get("archived") === "true"),
        ),
      );
    if (path === "/workspaces" && method === "POST") {
      const value = { ...space, ...body, id: "new-space" };
      workspaces.push(value);
      return json(value, 201);
    }
    if (path.startsWith("/workspaces/")) {
      const parts = path.split("/");
      const item =
        parts[3] === "sections"
          ? sections.find((s) => s.id === parts[4])
          : workspaces.find((w) => w.id === parts[2]);
      if (method === "POST" && parts[3] === "sections") {
        const value = {
          ...section,
          ...body,
          id: "new-section",
          workspace_id: parts[2],
        };
        sections.push(value);
        return json(value, 201);
      }
      if (method === "PATCH" && item) {
        Object.assign(
          item,
          body,
          "archived" in body ? { archived_at: body.archived ? now : null } : {},
        );
        return json(item);
      }
    }
    if (path === "/tasks" && method === "GET") {
      state.requests++;
      const ids = url.searchParams.getAll("ids");
      let rows = tasks.filter((t) => !ids.length || ids.includes(t.id));
      if (url.searchParams.get("include_archived") !== "true")
        rows = rows.filter(
          (t) =>
            !!t.archived_at === (url.searchParams.get("archived") === "true"),
        );
      if (url.searchParams.get("completed") === "false")
        rows = rows.filter((t) => !t.completed_at);
      if (url.searchParams.get("due") === "today")
        rows = rows.filter((t) => t.due_date === url.searchParams.get("today"));
      if (url.searchParams.get("due") === "overdue")
        rows = rows.filter(
          (t) => !!t.due_date && t.due_date < url.searchParams.get("today")!,
        );
      const offset = Number(url.searchParams.get("offset") || 0),
        limit = Number(url.searchParams.get("limit") || 20);
      return json({
        items: rows.slice(offset, offset + limit),
        total: rows.length,
        offset,
        limit,
      });
    }
    if (path === "/tasks" && method === "POST") {
      const value = { ...task(tasks.length), ...body };
      tasks.push(value);
      return json(value, 201);
    }
    if (path === "/tasks/bulk") {
      for (const ref of body.tasks) {
        const value = tasks.find((t) => t.id === ref.id)!;
        if (value.version !== ref.expected_version)
          return json({ detail: "Version périmée" }, 409);
      }
      const changed = body.tasks.map((ref: { id: string }) => {
        const value = tasks.find((t) => t.id === ref.id)!;
        value.version++;
        if (body.action === "archive") value.archived_at = now;
        else if (body.action === "restore") value.archived_at = null;
        else value.completed_at = now;
        return value;
      });
      return json(changed);
    }
    const [, , id, action] = path.split("/");
    const value = tasks.find((t) => t.id === id);
    if (!value) return json({ detail: "Introuvable" }, 404);
    if (method === "GET") return json(value);
    if (state.conflict) {
      state.conflict = false;
      value.version++;
      return json({ detail: "Version périmée" }, 409);
    }
    if (body.expected_version !== value.version)
      return json({ detail: "Version périmée" }, 409);
    value.version++;
    if (action === "duplicate") {
      const copy = {
        ...value,
        id: task(tasks.length).id,
        version: 1,
        completed_at: null,
      };
      tasks.push(copy);
      return json(copy);
    }
    if (action === "complete") {
      if (value.recurrence) {
        value.due_date = "2026-12-01";
        value.recurrence_completed++;
      } else value.completed_at = now;
    } else if (action === "reopen") value.completed_at = null;
    else if (action === "undo-complete") {
      value.due_date = "2026-11-30";
      value.completed_at = null;
      value.recurrence_completed = Math.max(0, value.recurrence_completed - 1);
    } else Object.assign(value, body);
    return json(value);
  });
  const card: Snippet = {
    id: "task-view",
    application_id: "tasks",
    kind: "list_tasks",
    schema_version: 1,
    phase: "result",
    data: {
      title: locale === "fr" ? "Mes tâches du jour" : "Today's tasks",
      read_only: true,
      entity: {
        items: tasks,
        total: tasks.length,
        offset: 0,
        limit: 100,
        query: { due: "today", today: "2026-11-30" },
      },
    },
  };
  const seed = (id: string, snippets: Snippet[], linked = [snippets[0].id]) =>
    data.seed(id, snippets, linked);
  seed("conversation-1", [card]);
  return { ...data, seed, tasks, workspaces, sections, writes, state, card };
}

for (const locale of ["fr", "en"])
  for (const theme of ["light", "dark", "system"])
    for (const width of [320, 1440])
      test(`tâches interactives ${locale} ${theme} ${width}px : taille, pagination et résolution`, async ({
        page,
      }, info) => {
        const data = await setup(page, locale, theme);
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({
          colorScheme: "dark",
          reducedMotion: "reduce",
        });
        await page.goto("/ai?conversation=conversation-1");
        const card = page.locator(".assistant-snippet");
        const body = card.locator(".assistant-snippet-body");
        const complete = page.getByRole("button", {
          name:
            locale === "fr"
              ? "Terminer « Lire dix pages »"
              : "Complete “Lire dix pages”",
          exact: true,
        });
        await expect(complete).toBeEnabled();
        expect((await body.boundingBox())!.height).toBeLessThanOrEqual(360);
        await expect(page.locator(".assistant-consultations")).toHaveCount(0);
        const toggle = card.getByRole("button", {
          name: locale === "fr" ? "Agrandir la carte" : "Expand card",
        });
        await toggle.focus();
        await page.keyboard.press("Enter");
        expect((await body.boundingBox())!.height).toBeGreaterThan(360);
        await card
          .getByRole("button", {
            name: locale === "fr" ? "Réduire la carte" : "Collapse card",
          })
          .click();
        await complete.dblclick();
        await expect
          .poll(
            () =>
              data.writes.filter((w) => w.path.endsWith("/complete")).length,
          )
          .toBe(1);
        const reopen = page.getByRole("button", {
          name:
            locale === "fr"
              ? "Rouvrir « Lire dix pages »"
              : "Reopen “Lire dix pages”",
          exact: true,
        });
        await expect(reopen).toBeEnabled();
        await reopen.click();
        await expect(complete).toBeEnabled();
        expect(
          data.writes.find((w) => w.path.endsWith("/complete"))?.body,
        ).toEqual({ expected_version: 1 });
        expect(data.writes[0].csrf).toBe("csrf-assistant-test");
        await card
          .getByRole("button", {
            name: locale === "fr" ? "Suivant" : "Next",
            exact: true,
          })
          .click();
        await expect(card).toContainText("Tâche 23");
        await expect(card).toContainText(
          locale === "fr" ? "21–23 sur 23" : "21–23 of 23",
        );
        await card
          .getByRole("button", {
            name: locale === "fr" ? "Précédent" : "Previous",
            exact: true,
          })
          .click();
        await expect(complete).toBeEnabled();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        expect(errors).toEqual([]);
        if (theme === "light" && width === 1440)
          await card.screenshot({
            path: info.outputPath(`tasks-${locale}.png`),
          });
      });

test("récurrence, annulation, conflit et historique rechargé", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  data.tasks[0].recurrence = {
    rrule: "FREQ=DAILY",
    start_date: "2026-11-30",
    timezone: "Europe/Paris",
    mode: "scheduled",
    end_date: null,
    max_occurrences: null,
    excluded_dates: [],
  };
  await page.goto("/ai?conversation=conversation-1");
  const complete = page.getByRole("button", {
    name: "Terminer « Lire dix pages »",
    exact: true,
  });
  await expect(complete).toBeEnabled();
  await complete.click();
  await expect(page.locator(".tasks-assistant-notice")).toContainText(
    "Prochaine échéance",
  );
  await expect(complete).toHaveCount(0);
  await page
    .getByRole("button", { name: "Annuler la résolution", exact: true })
    .click();
  await expect(complete).toBeEnabled();
  data.state.conflict = true;
  await complete.click();
  await expect(page.getByRole("alert")).toContainText("Version périmée");
  await expect(page.getByText(/aucune action n’est relancée/)).toBeVisible();
  expect(data.writes.filter((w) => w.path.endsWith("/complete"))).toHaveLength(
    2,
  );
  data.tasks[0].completed_at = now;
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Rouvrir « Lire dix pages »",
      exact: true,
    }),
  ).toBeEnabled();
});

test("éditeur, brouillon, archivage confirmé, restauration et état vide", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  await page.goto("/ai?conversation=conversation-1");
  const title = page.getByRole("button", {
    name: "Lire dix pages",
    exact: true,
  });
  await expect(title).toBeEnabled();
  await title.click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Enregistrer", exact: true }),
  ).toBeEnabled();
  await dialog.getByLabel("Titre", { exact: true }).fill("Lire vingt pages");
  page.once("dialog", (d) => d.dismiss());
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Lire vingt pages", exact: true }),
  ).toBeEnabled();
  expect(data.tasks[0].description).toBe("Une note personnelle complète");
  await page.locator(".tasks-assistant-actions > summary").click();
  await page.getByRole("button", { name: "Archiver", exact: true }).click();
  expect(data.writes.filter((w) => w.path === "/tasks/bulk")).toHaveLength(0);
  await dialog.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(
    page.getByText("Aucune tâche ne correspond à cette vue."),
  ).toBeVisible();
  data.seed("conversation-1", [
    {
      ...data.card,
      data: {
        title: "Archives",
        read_only: true,
        entity: { items: data.tasks, query: { archived: true } },
      },
    },
  ]);
  await page.reload();
  await page.locator(".tasks-assistant-actions > summary").click();
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect.poll(() => data.tasks[0].archived_at).toBeNull();
});

test("espaces et sections : création, navigation et archivage réversible", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  data.seed("conversation-1", [
    {
      ...data.card,
      kind: "get_context",
      data: { title: "Espaces et sections", read_only: true, entity: {} },
    },
  ]);
  await page.goto("/ai?conversation=conversation-1");
  const panel = page.locator(".tasks-assistant-space").first();
  await expect(panel.getByText("Personnel", { exact: true })).toBeVisible();
  await panel
    .getByRole("button", { name: "Ajouter une section", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nom", { exact: true }).fill("Projets");
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(panel.getByText("Projets", { exact: true })).toBeVisible();
  const section = panel
    .locator(".tasks-assistant-sections > li")
    .filter({ hasText: "Projets" });
  await section.getByRole("button", { name: "Archiver", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(
    section.getByRole("button", { name: "Restaurer", exact: true }),
  ).toBeVisible();
  await section.getByRole("button", { name: "Restaurer", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirmer", exact: true }).click();
  await panel
    .getByRole("button", { name: "Voir les tâches", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", {
      name: "Terminer « Lire dix pages »",
      exact: true,
    }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Retour aux espaces" }).click();
  await expect(panel.getByText("Personnel", { exact: true })).toBeVisible();
});

test("erreur de lecture et désactivation refusent les interactions", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  data.state.failRead = true;
  await page.goto("/ai?conversation=conversation-1");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Terminer « Lire dix pages »",
      exact: true,
    }),
  ).toBeDisabled();
  data.state.failRead = false;
  await page.getByRole("button", { name: "Actualiser les données" }).click();
  await expect(
    page.getByRole("button", {
      name: "Terminer « Lire dix pages »",
      exact: true,
    }),
  ).toBeEnabled();
  data.disabled.add("tasks");
  await page.reload();
  await expect(page.locator(".tasks-assistant-results")).toHaveCount(0);
  expect(data.writes).toEqual([]);
});

test("un aperçu ne peut pas exécuter les boutons d’une tâche simulée", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  data.seed("conversation-1", [
    {
      ...data.card,
      phase: "preview",
      operation_id: "operation-1",
      kind: "create_task",
      data: { title: "Créer une tâche", entity: data.tasks[0] },
    },
  ]);
  await page.goto("/ai?conversation=conversation-1");
  await expect(
    page.getByRole("button", { name: "Confirmer ce changement" }),
  ).toBeVisible();
  await expect(page.locator(".tasks-assistant-results")).toHaveCount(0);
  expect(data.writes).toEqual([]);
  expect(data.state.requests).toBe(0);
});

test("création et duplication depuis un reçu unique restent visibles", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  data.state.completedStatusFirst = true;
  data.seed("conversation-1", [
    {
      ...data.card,
      kind: "get_task",
      data: { title: "Ma tâche", read_only: true, entity: data.tasks[0] },
    },
  ]);
  await page.goto("/ai?conversation=conversation-1");
  await expect(
    page.getByRole("button", { name: "Ajouter une tâche", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Ajouter une tâche", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Titre", { exact: true }).fill("Préparer mon sac");
  await expect(
    dialog.getByRole("button", { name: "Enregistrer", exact: true }),
  ).toBeEnabled();
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Préparer mon sac", exact: true }),
  ).toBeVisible();
  await page.locator(".tasks-assistant-actions > summary").first().click();
  await page.getByRole("button", { name: "Dupliquer", exact: true }).click();
  await expect(page.locator(".tasks-assistant-list > li")).toHaveCount(3);
  await expect(page.locator(".tasks-assistant-pagination")).toHaveCount(0);
  expect(data.writes.filter((w) => w.path === "/tasks")).toHaveLength(1);
  expect(data.writes.find((w) => w.path === "/tasks")?.body.status_id).toBe(
    status.id,
  );
  expect(data.writes.filter((w) => w.path.endsWith("/duplicate"))).toHaveLength(
    1,
  );
});

test("résolution groupée exige une confirmation et conserve les versions de chaque tâche", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 2);
  await page.goto("/ai?conversation=conversation-1");
  await expect(
    page.getByRole("button", {
      name: "Terminer « Lire dix pages »",
      exact: true,
    }),
  ).toBeEnabled();
  for (const row of await page.locator(".tasks-assistant-list > li").all()) {
    await row.locator("summary").click();
    await row.getByLabel("Sélectionner", { exact: true }).check();
  }
  await page
    .getByRole("button", { name: "Terminer la sélection", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Lire dix pages");
  await expect(dialog).toContainText("Tâche 2");
  expect(data.writes).toHaveLength(0);
  await dialog.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect.poll(() => data.tasks.every((t) => !!t.completed_at)).toBe(true);
  expect(data.writes[0].body).toEqual({
    action: "complete",
    tasks: data.tasks.map((t) => ({ id: t.id, expected_version: 1 })),
  });
});

test("renommer un espace archivé conserve son parent archivé", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  data.workspaces[0].archived_at = now;
  const child = {
    ...space,
    id: "archived-child",
    name: "Ancien projet",
    parent_id: space.id,
    archived_at: now,
  };
  data.workspaces.push(child);
  data.seed("conversation-1", [
    {
      ...data.card,
      kind: "get_context",
      data: {
        title: "Espace archivé",
        read_only: true,
        entity: { workspace_id: child.id, archived: true },
      },
    },
  ]);
  await page.goto("/ai?conversation=conversation-1");
  await page
    .getByRole("button", { name: "Modifier l’espace", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("combobox", { name: "Espace parent", exact: true }),
  ).toHaveValue(space.id);
  await dialog.getByLabel("Nom", { exact: true }).fill("Projet conservé");
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  expect(
    data.writes.find((w) => w.path === `/workspaces/${child.id}`)?.body,
  ).toEqual({ name: "Projet conservé" });
  expect(child.parent_id).toBe(space.id);
});

test("résoudre la dernière tâche d’une page revient à la page précédente", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 21);
  data.seed("conversation-1", [
    {
      ...data.card,
      data: {
        title: "À terminer",
        read_only: true,
        entity: { items: data.tasks, query: { completed: false } },
      },
    },
  ]);
  await page.goto("/ai?conversation=conversation-1");
  await page.getByRole("button", { name: "Suivant", exact: true }).click();
  await page
    .getByRole("button", { name: "Terminer « Tâche 21 »", exact: true })
    .click();
  await expect(page.locator(".tasks-assistant-pagination")).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Terminer « Lire dix pages »",
      exact: true,
    }),
  ).toBeEnabled();
});

test("un ancien reçu paginé sans requête conserve ses références", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  data.seed("conversation-1", [
    {
      ...data.card,
      data: {
        title: "Ancienne consultation",
        read_only: true,
        entity: { items: data.tasks, offset: 100, total: 101, limit: 1 },
      },
    },
  ]);
  await page.goto("/ai?conversation=conversation-1");
  await expect(
    page.getByRole("button", {
      name: "Terminer « Lire dix pages »",
      exact: true,
    }),
  ).toBeEnabled();
  await expect(page.locator(".tasks-assistant-pagination")).toHaveCount(0);
});

test("archiver le dernier espace d’une page conserve une navigation utile", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  for (let i = 1; i <= 20; i++)
    data.workspaces.push({ ...space, id: `space-${i}`, name: `Espace ${i}` });
  data.seed("conversation-1", [
    {
      ...data.card,
      kind: "get_context",
      data: { title: "Espaces", read_only: true, entity: {} },
    },
  ]);
  await page.goto("/ai?conversation=conversation-1");
  await page.getByRole("button", { name: "Suivant", exact: true }).click();
  await expect(page.locator(".tasks-assistant-space")).toHaveCount(1);
  await page.getByRole("button", { name: "Archiver", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmer", exact: true })
    .click();
  await expect(page.locator(".tasks-assistant-space")).toHaveCount(20);
  await expect(page.locator(".tasks-assistant-space").first()).toContainText(
    "Personnel",
  );
});

for (const locale of ["fr", "en"])
  for (const count of [0, 1])
    test(`carte compacte ${locale} ${count} tâche sur mobile sans commandes superflues`, async ({
      page,
    }, info) => {
      await setup(page, locale, "dark", count);
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto("/ai?conversation=conversation-1");
      const card = page.locator(".assistant-snippet");
      await expect(card.locator(".tasks-assistant-results")).toHaveAttribute(
        "aria-busy",
        "false",
      );
      await expect(card.locator(".tasks-assistant-list > li")).toHaveCount(
        count,
      );
      await expect(card.locator(".tasks-assistant-pagination")).toHaveCount(0);
      await expect(card.locator(".assistant-card-expand")).toHaveCount(0);
      await expect(card.locator("footer")).toHaveCount(0);
      expect((await card.boundingBox())!.height).toBeLessThan(
        count ? 230 : 160,
      );
      await expect(
        card.getByRole("link", {
          name: locale === "fr" ? "Ouvrir Tâches" : "Open Tasks",
        }),
      ).toHaveAttribute("href", "/tasks");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await card.screenshot({
        path: info.outputPath(`compact-${locale}-${count}.png`),
      });
    });

test("une recherche des retards vide ne masque pas la tâche du jour et conserve ses propres filtres", async ({
  page,
}) => {
  const data = await setup(page, "en", "dark", 1);
  data.seed("conversation-1", [
    data.card,
    {
      ...data.card,
      id: "overdue-view",
      data: {
        title: "Search tasks",
        read_only: true,
        entity: {
          items: [],
          total: 0,
          offset: 0,
          limit: 100,
          query: { due: "overdue", today: "2026-11-30", completed: false },
        },
      },
    },
  ]);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/ai?conversation=conversation-1");
  const card = page.locator(".assistant-snippet");
  await expect(card).toHaveCount(1);
  const complete = card.getByRole("button", {
    name: "Complete “Lire dix pages”",
    exact: true,
  });
  await expect(complete).toBeEnabled();
  await expect(card).toContainText("Today");
  await expect(card.locator(".assistant-card-expand")).toHaveCount(0);
  await page.locator(".assistant-consultations > summary").click();
  const check = page.locator(".assistant-consultations .assistant-snippet");
  await expect(check).toContainText("Overdue");
  await expect(check).toContainText("No tasks match this view.");
  await expect(
    check.locator(".tasks-assistant-pagination, .assistant-card-expand"),
  ).toHaveCount(0);
  await complete.click();
  await expect(
    card.getByRole("button", { name: "Reopen “Lire dix pages”", exact: true }),
  ).toBeEnabled();
  expect(data.writes.filter((w) => w.path.endsWith("/complete"))).toHaveLength(
    1,
  );
});

test("l’agrandissement suit le contenu chargé, les actions et le redimensionnement", async ({
  page,
}) => {
  const data = await setup(page, "fr", "light", 1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ai?conversation=conversation-1");
  const card = page.locator(".assistant-snippet");
  const toggle = card.locator(".assistant-card-expand");
  await expect(card.locator(".tasks-assistant-results")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await expect(toggle).toHaveCount(0);
  data.tasks.push(
    ...Array.from({ length: 3 }, (_, i) => ({
      ...task(i + 1),
      title: `Une tâche avec un titre très long qui occupe plusieurs lignes sur un petit écran ${i}`,
    })),
  );
  await card.getByRole("button", { name: "Actualiser les données" }).click();
  await expect(card.locator(".tasks-assistant-list > li")).toHaveCount(4);
  await expect(toggle).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(toggle).toBeVisible();
  const body = card.locator(".assistant-snippet-body");
  expect((await body.boundingBox())!.height).toBeLessThanOrEqual(360);
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect((await body.boundingBox())!.height).toBeGreaterThan(360);
  await toggle.click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(toggle).toHaveCount(0);
  data.tasks.splice(1);
  await card.getByRole("button", { name: "Actualiser les données" }).click();
  await expect(card.locator(".tasks-assistant-list > li")).toHaveCount(1);
  await card.locator(".tasks-assistant-actions > summary").click();
  await expect(
    card.getByRole("button", { name: "Modifier la tâche" }),
  ).toBeVisible();
});

for (const locale of ["fr", "en"])
  test(`texte lié à la liste exacte malgré les réglages Sport ${locale}`, async ({
    page,
  }) => {
    const data = await setup(page, locale, "dark", 1);
    data.card.data = {
      title: locale === "fr" ? "Tâches du jour" : "Today's tasks",
      read_only: true,
      entity: {
        items: data.tasks,
        total: 1,
        offset: 0,
        limit: 20,
        query: { due: "today", today: "2026-11-30", completed: false },
      },
    };
    const sport: Snippet = {
      id: "sport-settings",
      application_id: "sport",
      kind: "get_settings",
      schema_version: 1,
      phase: "result",
      data: {
        title: "Sport settings",
        read_only: true,
        entity: { rest_seconds: 90 },
      },
    };
    data.seed("conversation-1", [data.card, sport], [data.card.id]);
    const message = data.conversations.get("conversation-1")!.messages[1];
    const text =
      locale === "fr"
        ? "Il reste une tâche pour cette date."
        : "One task remains for this date.";
    message.content = text;
    message.answer_blocks![0].text = text;
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/ai?conversation=conversation-1");
    const linked = page.locator(".assistant-answer-block");
    await expect(linked).toContainText(text);
    await expect(linked.locator(".assistant-snippet")).toHaveCount(1);
    await expect(linked).toContainText("Lire dix pages");
    await expect(
      page.getByRole("heading", { name: "Sport settings" }),
    ).toHaveCount(0);
    await page.reload();
    await expect(linked).toContainText("Lire dix pages");
    await linked
      .getByRole("button", {
        name:
          locale === "fr"
            ? "Terminer « Lire dix pages »"
            : "Complete “Lire dix pages”",
        exact: true,
      })
      .click();
    await expect(linked.locator(".tasks-assistant-list > li")).toHaveCount(0);
    await expect(linked).toContainText(
      locale === "fr"
        ? "Actualisée depuis cette réponse"
        : "Updated since this answer",
    );
    await expect(linked.locator(".assistant-card-expand")).toHaveCount(0);
    await page.locator(".assistant-consultations > summary").click();
    await expect(
      page.getByRole("heading", { name: "Sport settings" }),
    ).toBeVisible();
    await expect(linked).not.toContainText("Sport settings");
  });
