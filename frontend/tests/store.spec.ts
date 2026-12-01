import { test, expect } from "@playwright/test";

for (const locale of ["fr", "en"] as const) {
  test(`store ${locale}: recherche, filtres, activation API, clavier et thèmes à 320 px`, async ({
    page,
  }, testInfo) => {
    const login = await page.request.post("/api/v1/auth/session", {
      data: {
        username: process.env.LIFE_E2E_USERNAME ?? "browser-test",
        password: process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password",
      },
    });
    expect(login.ok()).toBeTruthy();
    const headers = { "X-CSRF-Token": (await login.json()).csrf_token };
    await page.request.put("/api/v1/preferences", {
      headers,
      data: { locale, theme: "light" },
    });
    for (const id of ["tracking", "recipes"]) {
      expect(
        (
          await page.request.put(`/api/v1/applications/${id}`, {
            headers,
            data: { enabled: false },
          })
        ).ok(),
      ).toBeTruthy();
    }
    const fr = locale === "fr",
      t = (a: string, b: string) => (fr ? a : b);
    await page.goto("/applications");
    const apps = await (await page.request.get("/api/v1/applications")).json();
    await expect(page.getByRole("article")).toHaveCount(apps.length);
    for (const app of apps) {
      const card = page.getByRole("article", { name: app.name, exact: true });
      await expect(
        card.getByRole("heading", { name: app.name, exact: true }),
      ).toBeVisible();
      await expect(
        card.locator(".application-card-top > .application-mark"),
      ).toHaveAttribute("data-mark", app.icon);
    }
    await page.screenshot({
      path: testInfo.outputPath(`store-${locale}-desktop.png`),
      fullPage: true,
    });
    const search = page.getByRole("searchbox", {
      name: t("Rechercher une application", "Search apps"),
    });
    await search.fill(t("RECETTES", "SHOPPING"));
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(
      page.getByRole("article", {
        name: t("Cuisine", "Cooking Planner"),
        exact: true,
      }),
    ).toBeVisible();
    await search.fill(t("taches", "tasks"));
    await expect(
      page.getByRole("article", { name: t("Tâches", "Tasks"), exact: true }),
    ).toBeVisible();
    await search.fill("no-app-found-124");
    await expect(page.getByRole("article")).toHaveCount(0);
    await page
      .getByRole("button", {
        name: t("Voir toutes les applications", "Show all apps"),
        exact: true,
      })
      .click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    const discover = page.getByRole("button", {
      name: t("À découvrir", "Discover"),
      exact: true,
    });
    await discover.click();
    const toggle = page.getByRole("switch", {
      name: t("Activer Habitudes", "Enable Habit Tracker"),
      exact: true,
    });
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("article", {
        name: t("Habitudes", "Habit Tracker"),
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(discover).toBeFocused();
    expect(
      (await (await page.request.get("/api/v1/applications")).json()).find(
        (a: { id: string }) => a.id === "tracking",
      ).enabled,
    ).toBe(true);
    await page
      .getByRole("button", { name: t("Activées", "Enabled"), exact: true })
      .click();
    await expect(
      page.getByRole("link", {
        name: t("Ouvrir Habitudes", "Open Habit Tracker"),
        exact: true,
      }),
    ).toHaveAttribute("href", "/tracking");
    await page
      .getByRole("button", { name: t("Toutes", "All apps"), exact: true })
      .click();
    await page.goto("/");
    const enabledApps = (
      await (await page.request.get("/api/v1/applications")).json()
    ).filter((app: { enabled: boolean }) => app.enabled);
    const dashboardMarks = page.locator(
      ".application-carousel .application-mark",
    );
    await expect(dashboardMarks).toHaveCount(enabledApps.length);
    expect(
      await dashboardMarks.evaluateAll((marks) =>
        marks.map((mark) => mark.getAttribute("data-mark")),
      ),
    ).toEqual(enabledApps.map((app: { icon: string }) => app.icon));
    await page.goto("/applications");
    await page.setViewportSize({ width: 320, height: 844 });
    for (const theme of ["light", "dark", "system"]) {
      await page
        .getByRole("combobox", {
          name: t("Apparence", "Appearance"),
          exact: true,
        })
        .selectOption(theme);
      if (theme === "system")
        await page.emulateMedia({
          colorScheme: "dark",
          reducedMotion: "reduce",
        });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      for (const button of await page
        .locator(
          ".store-filters button, .store-card button, .store-card .application-open",
        )
        .all()) {
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({
        path: testInfo.outputPath(`store-${locale}-${theme}-320.png`),
        fullPage: true,
      });
    }
    await page
      .getByRole("link", {
        name: t("Ouvrir Habitudes", "Open Habit Tracker"),
        exact: true,
      })
      .click();
    await expect(page.locator(".application-breadcrumb-name")).toHaveText(
      t("Habitudes", "Habit Tracker"),
    );
    await page
      .getByRole("button", {
        name: t("Ouvrir la navigation", "Open navigation"),
        exact: true,
      })
      .click();
    await expect(
      page.locator(".application-sidebar-label .application-mark"),
    ).toHaveAttribute("data-mark", "calendar");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", {
        name: t("Ouvrir la navigation", "Open navigation"),
        exact: true,
      }),
    ).toBeFocused();
    await page.request.put("/api/v1/preferences", {
      headers,
      data: { locale: "fr", theme: "light" },
    });
    await page.request.put("/api/v1/applications/tracking", {
      headers,
      data: { enabled: false },
    });
  });
}
