import { expect, test } from "@playwright/test";
import { fixture } from "./assistant-fixture";

for (const locale of ["fr", "en"] as const) {
  for (const theme of ["light", "dark", "system"] as const) {
    for (const width of [1440, 320]) {
      test(`Dashboard ${locale} ${theme} ${width}: une ligne, clavier et navigation commune`, async ({
        page,
      }, info) => {
        const data = await fixture(page);
        data.session.locale = locale;
        data.session.theme = theme;
        await page.setViewportSize({ width, height: 1000 });
        await page.emulateMedia({
          colorScheme: "dark",
          reducedMotion: "reduce",
        });
        await page.goto("/");
        const carousel = page.locator(".application-carousel");
        await expect(carousel.locator(".application-shortcut")).toHaveCount(6);
        const bounds = await carousel
          .locator(".application-shortcut")
          .evaluateAll((nodes) =>
            nodes.map((node) => Math.round(node.getBoundingClientRect().top)),
          );
        expect(new Set(bounds).size).toBe(1);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await carousel.focus();
        await page.keyboard.press("End");
        await expect(
          carousel.locator(".application-open").last(),
        ).toBeFocused();
        await expect(
          carousel.locator(".application-open").last(),
        ).toBeInViewport();
        await page.keyboard.press("Home");
        await expect(
          carousel.locator(".application-open").first(),
        ).toBeFocused();
        await expect(
          carousel.locator(".application-open").first(),
        ).toBeInViewport();
        if (width === 320) {
          const menu = page.locator("#dashboard-main-menu");
          await menu.click();
          await expect(page.locator("#dashboard-main")).toHaveAttribute(
            "inert",
            "",
          );
          await expect(
            page.locator('.application-sidebar a[href="/tasks"]'),
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(menu).toBeFocused();
        }
        await page.screenshot({
          path: info.outputPath("dashboard.png"),
          fullPage: true,
        });
        expect(
          data.requests.some((r) => r.path.startsWith("/assistant/")),
        ).toBe(false);
        const navigation = page.locator(".application-sidebar-links");
        const paths = [
          "/tasks",
          "/sport",
          "/tracking",
          "/okr",
          "/recipes",
          "/ai",
        ];
        const names =
          locale === "fr"
            ? [
                "Tâches",
                "Sport",
                "Suivi",
                "Objectifs OKR",
                "Recettes & Liste de courses",
                "Life AI",
              ]
            : [
                "Tasks",
                "Sport",
                "Tracking",
                "OKR Goals",
                "Recipes & Shopping lists",
                "Life AI",
              ];
        for (const [index, path] of paths.entries()) {
          await expect(navigation.locator(`a[href="${path}"]`)).toHaveText(
            names[index],
          );
        }
        const pickerTrigger = page.locator(".application-picker-trigger");
        await pickerTrigger.click();
        const picker = page.getByRole("dialog");
        await expect(
          picker.locator(".application-picker-result").first(),
        ).toHaveAttribute("href", "/ai");
        await expect(picker.getByRole("searchbox")).toBeFocused();
        expect(
          await picker.evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath("picker.png"),
          fullPage: true,
        });
        await page.keyboard.press("Escape");
        await expect(pickerTrigger).toBeFocused();
        await page.goto("/ai");
        if (width === 320) await page.locator("#assistant-main-menu").click();
        for (const path of paths) {
          await expect(navigation.locator(`a[href="${path}"]`)).toHaveCount(0);
        }
        await expect(
          navigation.getByRole("button", {
            name:
              locale === "fr" ? "Nouvelle conversation" : "New conversation",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          navigation.getByRole("button", {
            name: locale === "fr" ? "Mémoire" : "Memory",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          navigation.locator('a[href="/settings?application=life_ai"]'),
        ).toBeVisible();
        await expect(
          page.locator('.application-sidebar-footer a[href="/applications"]'),
        ).toBeVisible();
        if (width === 320) {
          await page.keyboard.press("Escape");
          await expect(page.locator("#assistant-main-menu")).toBeFocused();
        }
      });
    }
  }
}

test("démarrage : message envoyé une fois, historique sans texte privé et ancien lien", async ({
  page,
}) => {
  const data = await fixture(page);
  await page.goto("/");
  const text = "Prépare mon projet confidentiel 104.";
  await page.locator("#dashboard-message").fill(text);
  await page.locator("#dashboard-message").press("Enter");
  await expect(page).toHaveURL(/\/ai\?conversation=new-1$/);
  await expect(page.locator(".assistant-message")).toHaveCount(2);
  const sends = () =>
    data.requests.filter(
      (r) => r.path.endsWith("/messages") && r.method === "POST",
    );
  expect(sends()).toHaveLength(1);
  expect(sends()[0].body.content).toBe(text);
  expect(sends()[0].body.request_id).toMatch(/^[\da-f-]{36}$/);
  expect(
    await page.evaluate(() =>
      JSON.stringify({
        url: location.href,
        state: history.state,
        local: { ...localStorage },
        session: { ...sessionStorage },
      }),
    ),
  ).not.toContain(text);
  await page.goBack();
  await expect(page.locator("#dashboard-message")).toHaveValue("");
  await page.goForward();
  await expect(page.locator(".assistant-message")).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".assistant-message")).toHaveCount(2);
  expect(sends()).toHaveLength(1);
  await page.goto("/?conversation=new-1");
  await expect(page).toHaveURL(/\/ai\?conversation=new-1$/);
  await expect(page.locator(".assistant-message")).toHaveCount(2);
  expect(sends()).toHaveLength(1);
});

test("configuration absente : brouillon conservé, retour protégé, aucun envoi automatique ultérieur", async ({
  page,
}) => {
  const data = await fixture(page);
  data.setConfigured(false);
  await page.goto("/");
  await page.locator("#dashboard-message").fill("Une idée à conserver.");
  await page.locator("#dashboard-message").press("Enter");
  await expect(page).toHaveURL(/\/ai$/);
  const draft = page.getByLabel("Votre message", { exact: true });
  await expect(draft).toHaveValue("Une idée à conserver.");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.goBack();
  await expect(page).toHaveURL(/\/ai$/);
  await expect(draft).toHaveValue("Une idée à conserver.");
  page.once("dialog", (dialog) => dialog.accept());
  await page.goBack();
  await expect(page.locator("#dashboard-message")).toHaveValue("");
  data.setConfigured(true);
  await page.goForward();
  await expect(draft).toHaveValue("");
  expect(
    data.requests.filter((r) => r.path.endsWith("/messages")),
  ).toHaveLength(0);
});

test("réglages lents : une modification du brouillon annule l’envoi automatique", async ({
  page,
}) => {
  const data = await fixture(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/assistant/settings", async (route) => {
    await pending;
    await route.fallback();
  });
  await page.goto("/");
  await page.locator("#dashboard-message").fill("Texte initial");
  await page.locator("#dashboard-message").press("Enter");
  const draft = page.getByLabel("Votre message", { exact: true });
  await draft.fill("Texte corrigé");
  release();
  await expect(
    page.getByRole("button", { name: "Envoyer le message", exact: true }),
  ).toBeEnabled();
  await expect(draft).toHaveValue("Texte corrigé");
  expect(
    data.requests.filter((r) => r.path.endsWith("/messages")),
  ).toHaveLength(0);
  await page
    .getByRole("button", { name: "Envoyer le message", exact: true })
    .click();
  await expect(page.locator(".assistant-message")).toHaveCount(2);
  const sends = data.requests.filter((r) => r.path.endsWith("/messages"));
  expect(sends).toHaveLength(1);
  expect(sends[0].body.content).toBe("Texte corrigé");
});

test("désactivation et expiration démontent Life AI et ses données privées", async ({
  page,
}) => {
  const data = await fixture(page);
  data.seed("conversation-1", []);
  data.disabled.add("life_ai");
  await page.goto("/");
  await expect(page.locator("#dashboard-message")).toHaveCount(0);
  await expect(
    page.locator(".application-carousel .application-shortcut"),
  ).toHaveCount(5);
  await page.goto("/ai?conversation=conversation-1");
  await expect(
    page.getByRole("heading", { name: "Life AI est désactivée" }),
  ).toBeVisible();
  expect(
    data.requests.filter((r) => r.path.startsWith("/assistant/")),
  ).toHaveLength(0);
  data.disabled.delete("life_ai");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".assistant-message")).toHaveCount(2);
  data.disabled.add("life_ai");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".assistant-message")).toHaveCount(0);
  data.disabled.delete("life_ai");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".assistant-message")).toHaveCount(2);
  await page.evaluate(() =>
    window.dispatchEvent(new Event("life-session-expired")),
  );
  await expect(page.getByLabel("Mot de passe")).toBeVisible();
  await expect(page.locator(".assistant-message")).toHaveCount(0);
});

for (const width of [1440, 320]) {
  test(`menu Dashboard ${width} : activation et protection du brouillon`, async ({
    page,
  }) => {
    const data = await fixture(page);
    data.disabled.add("sport");
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    const navigation = page.locator(".application-sidebar-links");
    await expect(navigation.locator('a[href="/sport"]')).toHaveCount(0);
    await expect(
      page.locator('.application-carousel a[href="/sport"]'),
    ).toHaveCount(0);
    data.disabled.delete("sport");
    await page.reload();
    await expect(navigation.locator('a[href="/sport"]')).toHaveCount(1);
    await page.locator("#dashboard-message").fill("Brouillon à conserver");
    if (width === 320) await page.locator("#dashboard-main-menu").click();
    page.once("dialog", (dialog) => dialog.dismiss());
    await navigation.locator('a[href="/ai"]').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#dashboard-message")).toHaveValue(
      "Brouillon à conserver",
    );
    page.once("dialog", (dialog) => dialog.accept());
    await navigation.locator('a[href="/ai"]').click();
    await expect(page).toHaveURL(/\/ai$/);
    await expect(page.locator(".assistant-composer textarea")).toHaveValue("");
  });
}

for (const width of [1440, 320]) {
  for (const locale of ["fr", "en"] as const) {
    test(`sélecteur ${locale} ${width} : grand catalogue, recherche, clavier et brouillon`, async ({
      page,
    }, info) => {
      const data = await fixture(page);
      data.session.locale = locale;
      data.session.theme = "dark";
      await page.setViewportSize({ width, height: 820 });
      await page.route("**/api/v1/applications", async (route) => {
        const names =
          locale === "fr"
            ? [
                "Life AI",
                "Tâches",
                "Sport",
                "Suivi",
                "Objectifs OKR",
                "Recettes & Liste de courses",
              ]
            : [
                "Life AI",
                "Tasks",
                "Sport",
                "Tracking",
                "OKR Goals",
                "Recipes & Shopping lists",
              ];
        await route.fulfill({
          json: ["life_ai", "tasks", "sport", "tracking", "okr", "recipes"]
            .map((id, i) => ({
              id,
              name: names[i],
              description: "",
              icon: "grid",
              path: id === "life_ai" ? "/ai" : `/${id}`,
              enabled: !data.disabled.has(id),
              updated_at: null,
            }))
            .concat(
              Array.from({ length: 60 }, (_, i) => ({
                id: `example_${i}`,
                name: `Équilibre ${i}`,
                description: "Une description détaillée de mon quotidien",
                icon: "grid",
                path: `/example-${i}`,
                enabled: true,
                updated_at: null,
              })),
            ),
        });
      });
      await page.goto("/");
      const trigger = page.locator(".application-picker-trigger");
      await expect(
        page.locator(".application-shortcut").first(),
      ).toHaveAttribute("href", "/ai");
      await expect(
        page.locator(".application-sidebar-links a").nth(1),
      ).toHaveAttribute("href", "/ai");
      await trigger.click();
      const picker = page.getByRole("dialog");
      const search = picker.getByRole("searchbox");
      await expect(search).toBeFocused();
      await expect(picker.locator(".application-picker-result")).toHaveCount(
        66,
      );
      await search.fill("  EQUILIBRE   59 ");
      await expect(picker.locator(".application-picker-result")).toHaveCount(1);
      await expect(picker.getByRole("status")).toHaveText("1 application");
      await search.press("ArrowDown");
      await expect(picker.locator(".application-picker-result")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await expect(search).toBeFocused();
      await search.fill("dEtAiLlEe");
      await expect(picker.locator(".application-picker-result")).toHaveCount(
        60,
      );
      await search.fill("nothing-matches");
      await expect(picker.locator(".application-picker-empty")).toBeVisible();
      await search.press("Enter");
      await expect(page).toHaveURL(/\/$/);
      await picker
        .getByRole("button", {
          name: locale === "fr" ? "Effacer la recherche" : "Clear search",
        })
        .click();
      await expect(search).toBeFocused();
      await expect(picker.locator(".application-picker-result")).toHaveCount(
        66,
      );
      // The end of a long catalogue stays reachable inside the bounded results list.
      await picker.locator(".application-picker-result").last().focus();
      await expect(
        picker.locator(".application-picker-result").last(),
      ).toBeInViewport();
      await expect(picker).toBeInViewport();
      expect(
        await picker.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.keyboard.press("Control+k");
      await expect(search).toBeFocused();
      await expect(search).toHaveValue("");
      await page.screenshot({
        path: info.outputPath("application-picker.png"),
        fullPage: true,
      });
      // Browser focus refreshes the API catalogue while the picker is open.
      data.disabled.add("sport");
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(picker.locator('a[href="/sport"]')).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page.locator("#dashboard-message").fill("Keep this private draft");
      await page.locator("#dashboard-message").press("Control+k");
      await expect(picker).toHaveCount(0);
      await trigger.click();
      await search.fill("life ai");
      page.once("dialog", (dialog) => dialog.dismiss());
      await search.press("Enter");
      await expect(picker).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("#dashboard-message")).toHaveValue(
        "Keep this private draft",
      );
      await trigger.click();
      await search.fill("life ai");
      page.once("dialog", (dialog) => dialog.accept());
      await search.press("Enter");
      await expect(page).toHaveURL(/\/ai$/);
      await expect(picker).toHaveCount(0);
    });
  }
}

test("sélecteur : aucune activation, focus contenu et expiration", async ({
  page,
}) => {
  const data = await fixture(page);
  for (const id of ["life_ai", "tasks", "sport", "tracking", "okr", "recipes"])
    data.disabled.add(id);
  await page.goto("/");
  await page.locator(".application-picker-trigger").click();
  const picker = page.getByRole("dialog");
  await expect(picker.locator(".application-picker-empty")).toBeVisible();
  await expect(picker.locator(".application-picker-result")).toHaveCount(0);
  const close = picker.getByRole("button", { name: "Fermer", exact: true });
  const search = picker.getByRole("searchbox");
  await search.focus();
  await page.keyboard.press("Tab");
  await expect(picker.locator('a[href="/applications"]')).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(search).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(close).toBeFocused();
  // Native modal inertness prevents focus returning to the background.
  await page
    .locator(".application-picker-trigger")
    .evaluate((element: HTMLElement) => element.focus());
  await expect(close).toBeFocused();
  await picker.locator('a[href="/applications"]').click();
  await expect(page).toHaveURL(/\/applications$/);
  await page.goto("/");
  await page.locator(".application-picker-trigger").click();
  await page.evaluate(() =>
    window.dispatchEvent(new Event("life-session-expired")),
  );
  await expect(picker).toHaveCount(0);
  await expect(page.getByLabel("Mot de passe")).toBeVisible();
});
