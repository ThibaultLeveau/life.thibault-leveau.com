import { test, expect, type Page } from "@playwright/test";

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(
    await page
      .locator(".tasks-main")
      .evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBeLessThanOrEqual(1);
}

for (const locale of ["fr", "en"]) {
  test(`Tâches : identité, densité et actions PC/mobile ${locale}`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const fr = locale === "fr";
    const login = await page.request.post("/api/v1/auth/session", {
      data: {
        username: process.env.LIFE_E2E_USERNAME ?? "browser-test",
        password: process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password",
      },
    });
    expect(login.ok()).toBeTruthy();
    const headers = { "X-CSRF-Token": (await login.json()).csrf_token };
    const api = async (method: string, path: string, data?: unknown) => {
      const response = await page.request.fetch(`/api/v1${path}`, {
        method,
        headers,
        data,
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      return response.json();
    };
    await api("PUT", "/preferences", { locale, theme: "light" });
    const space = await api("POST", "/workspaces", {
      name: fr ? "Mon quotidien" : "My everyday life",
      color: "#398b78",
    });
    const section = await api("POST", `/workspaces/${space.id}/sections`, {
      name: fr ? "Cette semaine" : "This week",
    });
    const today = new Date().toLocaleDateString("en-CA");
    const tasks: { id: string }[] = [];
    for (const title of fr
      ? ["Lire vingt pages", "Planifier la semaine", "Préparer le week-end"]
      : ["Read twenty pages", "Plan the week", "Plan the weekend"])
      tasks.push(
        await api("POST", "/tasks", {
          workspace_id: space.id,
          section_id: section.id,
          title,
          due_date: today,
        }),
      );
    await api("PUT", "/agenda/view", {
      period: "today",
      workspace_id: space.id,
      search: "",
      priority: null,
      label_id: null,
      include_overdue: true,
      show_completed: false,
    });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
    for (const [width, height, theme] of [
      [1440, 1000, "light"],
      [320, 568, "light"],
      [390, 760, "dark"],
      [800, 900, "system"],
    ] as const) {
      await api("PUT", "/preferences", { theme });
      await page.setViewportSize({ width, height });
      for (const view of ["agenda", "list", "board"]) {
        if (view !== "agenda")
          await api("PUT", `/workspaces/${space.id}/view`, {
            layout: view,
            density: "comfortable",
          });
        await page.goto(
          view === "agenda" ? "/tasks?view=agenda" : `/tasks?space=${space.id}`,
        );
        const first = page.locator(`[data-task-id="${tasks[0].id}"]`);
        await expect(first).toBeVisible();
        await expect(
          page.locator(".task-heading .application-mark"),
        ).toHaveAttribute("data-mark", "check");
        await noOverflow(page);
        const firstBounds = (await first.boundingBox())!;
        if (width <= 390) {
          expect(firstBounds.y).toBeLessThan(view === "board" ? 390 : 330);
          const second = (await page
            .locator(`[data-task-id="${tasks[1].id}"]`)
            .boundingBox())!;
          expect(second.y + second.height).toBeLessThanOrEqual(height);
          expect(firstBounds.height).toBeLessThanOrEqual(120);
        }
        // Every direct action retains an independent target, including the drag grip.
        for (const control of await first.locator("button").all()) {
          if (!(await control.isVisible()) || !(await control.isEnabled()))
            continue;
          const bounds = (await control.boundingBox())!;
          expect(bounds.width).toBeGreaterThanOrEqual(44);
          expect(bounds.height).toBeGreaterThanOrEqual(44);
          await control.scrollIntoViewIfNeeded();
          expect(
            await control.evaluate((node) => {
              const r = node.getBoundingClientRect();
              return node.contains(
                document.elementFromPoint(
                  r.x + r.width / 2,
                  r.y + r.height / 2,
                ),
              );
            }),
          ).toBeTruthy();
        }
        await page
          .locator(".tasks-main")
          .evaluate((node) => (node.scrollTop = 0));
        await page.screenshot({
          path: test
            .info()
            .outputPath(`${view}-${locale}-${width}-${theme}.png`),
        });
      }
    }
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto("/tasks?view=agenda");
    const filter = page.getByRole("button", {
      name: /Rechercher et filtrer|Search and filter/,
    });
    await filter.click();
    const completed = page.getByLabel(
      fr ? "Afficher les tâches terminées" : "Show completed tasks",
    );
    await completed.check();
    await expect
      .poll(
        async () =>
          (await (await page.request.get("/api/v1/agenda/view")).json())
            .show_completed,
      )
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(filter).toBeFocused();
    const first = page.locator(`[data-task-id="${tasks[0].id}"]`);
    await first.locator(".task-more").click();
    await page
      .getByRole("menuitem", { name: fr ? "Modifier" : "Edit", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await first.getByRole("checkbox").click();
    await expect
      .poll(
        async () =>
          (
            await (
              await page.request.get(`/api/v1/tasks/${tasks[0].id}`)
            ).json()
          ).completed_at,
      )
      .not.toBeNull();
    // A persisted archive notice must not cover the heading actions.
    await page.setViewportSize({ width: fr ? 1440 : 320, height: 900 });
    await api("PUT", `/workspaces/${space.id}/view`, {
      layout: "list",
    });
    await page.goto(`/tasks?space=${space.id}`);
    await page.locator(`[data-task-id="${tasks[1].id}"] .task-more`).click();
    await page
      .getByRole("menuitem", { name: fr ? "Archiver" : "Archive", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: fr ? "Archiver" : "Archive", exact: true })
      .click();
    await expect(page.locator(".task-sync-status")).toHaveAttribute(
      "data-pending", "0",
    );
    await expect(
      page.locator(".task-sync-status").getByRole("button", {
        name: fr ? "Fermer le message" : "Close message",
      }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: fr ? "Configurer l’espace" : "Configure workspace",
        exact: true,
      })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await api("PUT", "/preferences", { locale: "fr", theme: "system" });
  });
}
