import { expect, test, type Page } from "@playwright/test";
import type { Task, Workspace } from "../src/apps/tasks/types";

async function seed(page: Page, locale: string) {
  const login = await page.request.post("/api/v1/auth/session", {
    data: {
      username: process.env.LIFE_E2E_USERNAME ?? "browser-test",
      password: process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password",
    },
  });
  expect(login.ok()).toBeTruthy();
  const headers = { "X-CSRF-Token": (await login.json()).csrf_token };
  const write = async <T>(
    path: string,
    data: unknown,
    method = "POST",
  ): Promise<T> => {
    const response = await page.request.fetch(`/api/v1${path}`, {
      method,
      headers,
      data,
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return response.json();
  };
  await write("/preferences", { locale, theme: "light" }, "PUT");
  const space = await write<Workspace>("/workspaces", {
    name: `Atelier Dots ${Date.now()}`,
  });
  const task = await write<Task>("/tasks", {
    workspace_id: space.id,
    title: `Préparer le CV Dots ${Date.now()}`,
    description: "Façade à Noël",
    due_date: "2090-07-14",
  });
  await page.goto(`/tasks?space=${space.id}`);
  await expect(page.locator(`[data-task-id="${task.id}"]`)).toBeVisible();
  return { space, task, write };
}

for (const locale of ["fr", "en"]) {
  for (const width of [1440, 390, 320]) {
    test.describe(`Dots ${locale} ${width}`, () => {
      test.use({
        viewport: { width, height: 900 },
        isMobile: width < 800,
        hasTouch: width < 800,
      });
      const t = (fr: string, en: string) => (locale === "fr" ? fr : en);

      test("recherche sans accents : titre original, description et vues", async ({
        page,
      }) => {
        const { task, space, write } = await seed(page, locale);
        const row = page.locator(`[data-task-id="${task.id}"]`);
        if (width < 800)
          await page
            .getByRole("button", {
              name: t("Ouvrir la navigation", "Open navigation"),
              exact: true,
            })
            .click();
        await page
          .getByRole("button", { name: /(?:Rechercher|Search).*K/ })
          .click();
        const search = page.locator("#global-task-search");
        await expect(search).toBeFocused();
        for (const query of [
          task.title,
          task.title.replace("Préparer", "Preparer"),
          task.title.toUpperCase().normalize("NFD"),
          "facade a noel",
        ]) {
          await search.fill(query);
          await expect(row).toBeVisible();
          await expect(row).toContainText(task.title);
          const response = await page.request.get("/api/v1/tasks", {
            params: { search: query, workspace_id: space.id },
          });
          expect(
            (await response.json()).items.map((item: Task) => item.title),
          ).toEqual([task.title]);
        }
        await search.fill("aucun résultat Dots");
        await expect(row).toHaveCount(0);
        for (const layout of ["list", "board"]) {
          await write(
            `/workspaces/${space.id}/view`,
            { layout, search: "preparer le cv dots" },
            "PUT",
          );
          await page.goto(`/tasks?space=${space.id}`);
          await expect(row).toBeVisible();
        }
        await write(
          "/agenda/view",
          {
            period: "custom",
            custom_days: 30,
            search: "facade a noel",
            workspace_id: space.id,
          },
          "PUT",
        );
        // Move only the synthetic task into today's agenda, without changing its text.
        await write(
          `/tasks/${task.id}`,
          {
            expected_version: task.version,
            due_date: new Date().toISOString().slice(0, 10),
          },
          "PATCH",
        );
        await page.goto("/tasks?view=agenda");
        await expect(row).toBeVisible();
      });

      test("archivage espace : annulation, confirmation et restauration", async ({
        page,
      }) => {
        const { space, task, write } = await seed(page, locale);
        const taskPath = `/api/v1/tasks/${task.id}`;
        const original = await (await page.request.get(taskPath)).json();
        const events = await (
          await page.request.get(`${taskPath}/events`)
        ).json();
        let archiveRequests = 0;
        page.on("request", (request) => {
          if (
            request.method() === "PATCH" &&
            request.url().endsWith(`/workspaces/${space.id}`) &&
            request.postDataJSON()?.archived === true
          )
            archiveRequests++;
        });
        for (const theme of ["light", "dark", "system"]) {
          await write("/preferences", { theme }, "PUT");
          await page.reload();
          await page
            .getByRole("button", {
              name: t("Configurer l’espace", "Configure workspace"),
              exact: true,
            })
            .click();
          const dialog = page.getByRole("dialog");
          const archive = dialog.getByRole("button", {
            name: t("Archiver", "Archive"),
            exact: true,
          });
          // A manual scroll releases mobile keyboard focus tracking before
          // Playwright scrolls the below-fold archive button into view.
          if (width < 800) await dialog.dispatchEvent("touchmove");
          const prompt = page.waitForEvent("dialog");
          const click = width < 800 ? archive.tap() : archive.press("Enter");
          const confirmation = await prompt;
          expect(confirmation.type()).toBe("confirm");
          expect(confirmation.message()).toContain(space.name);
          expect(confirmation.message()).toContain(
            t("masquées des vues actives", "hidden from active views"),
          );
          await confirmation.dismiss();
          await click;
          await expect(dialog).toBeVisible();
          await expect(archive).toBeFocused();
          expect(archiveRequests).toBe(0);
          expect(
            (
              await (
                await page.request.get(`/api/v1/workspaces/${space.id}`)
              ).json()
            ).archived_at,
          ).toBeNull();
          expect(await (await page.request.get(taskPath)).json()).toEqual(
            original,
          );
          await page.keyboard.press("Escape");
          await expect(
            page.locator(`[data-task-id="${task.id}"]`),
          ).toBeVisible();
        }
        await page
          .getByRole("button", {
            name: t("Configurer l’espace", "Configure workspace"),
            exact: true,
          })
          .click();
        page.once("dialog", (prompt) => prompt.accept());
        if (width < 800)
          await page.getByRole("dialog").dispatchEvent("touchmove");
        await page
          .getByRole("dialog")
          .getByRole("button", { name: t("Archiver", "Archive"), exact: true })
          .click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(page.locator(".task-sync-status")).toHaveAttribute(
          "data-pending",
          "0",
        );
        expect(archiveRequests).toBe(1);
        await expect(page.locator(`[data-task-id="${task.id}"]`)).toHaveCount(
          0,
        );
        expect(
          (
            await (
              await page.request.get(`/api/v1/tasks?workspace_id=${space.id}`)
            ).json()
          ).total,
        ).toBe(0);
        expect(
          await (await page.request.get(`${taskPath}/events`)).json(),
        ).toEqual(events);
        if (width < 800)
          await page
            .getByRole("button", {
              name: t("Ouvrir la navigation", "Open navigation"),
              exact: true,
            })
            .click();
        await page
          .getByRole("button", {
            name: t("Archives des espaces", "Workspace archives"),
            exact: true,
          })
          .click();
        await page
          .getByRole("dialog")
          .locator(".archive-row")
          .filter({ hasText: space.name })
          .getByRole("button", { name: t("Restaurer", "Restore"), exact: true })
          .click();
        await expect(page.locator(".task-sync-status")).toHaveAttribute(
          "data-pending",
          "0",
        );
        await page.keyboard.press("Escape");
        await page.goto(`/tasks?space=${space.id}`);
        await expect(page.locator(`[data-task-id="${task.id}"]`)).toBeVisible();
        expect(await (await page.request.get(taskPath)).json()).toEqual(
          original,
        );
        expect(
          await (await page.request.get(`${taskPath}/events`)).json(),
        ).toEqual(events);
      });
    });
  }
}
