import { test, expect, type BrowserContext, type Page } from "@playwright/test";

let auth: BrowserContext;
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>>;
let headers: Record<string, string>;
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
}).format(new Date());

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
  expect(
    (
      await auth.request.put("/api/v1/applications/tracking", {
        headers,
        data: { enabled: true },
      })
    ).ok(),
  ).toBeTruthy();
  for (const tracker of await (
    await auth.request.get("/api/v1/tracking/trackers")
  ).json())
    expect(
      (
        await auth.request.put(
          `/api/v1/tracking/trackers/${tracker.id}/archive`,
          {
            headers,
            data: { archived: true, expected_version: tracker.version },
          },
        )
      ).ok(),
    ).toBeTruthy();
  for (const name of [
    "Mon équilibre",
    "Lire & apprendre",
    "Une habitude avec un intitulé très long pour vérifier la lisibilité sans couper le contenu",
  ])
    expect(
      (
        await auth.request.post("/api/v1/tracking/trackers", {
          headers,
          data: {
            name,
            frequency: "daily",
            start_date: today,
            fields: [
              {
                id: "water",
                label: "Eau bue",
                unit: "L",
                goal: { target: 2, tolerance: 2 },
              },
              { id: "walk", label: "Prendre l’air", kind: "boolean" },
            ],
          },
        })
      ).ok(),
    ).toBeTruthy();
});
test.afterAll(async () => {
  await auth?.close();
});
async function contained(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
}
for (const locale of ["fr", "en"] as const) {
  for (const theme of ["light", "dark", "system"] as const) {
    test(`Habitudes branding : ${locale}, ${theme}, bureau/tablette/mobile`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.context().addCookies(cookies);
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      expect(
        (
          await page.request.put("/api/v1/preferences", {
            headers,
            data: { locale, theme },
          })
        ).ok(),
      ).toBeTruthy();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (const width of [320, 390, 800, 1024, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto("/tracking");
        await expect(page.locator(".tracking-occurrence")).toHaveCount(3, {
          timeout: 30_000,
        });
        await expect(
          page.locator('.tracking-heading-identity [data-mark="calendar"]'),
        ).toBeVisible();
        await contained(page);
        const summaryColors = await page
          .locator(".tracking-today-summary")
          .evaluate((element) => ({
            text: getComputedStyle(element.querySelector("div > strong")!)
              .color,
            background:
              getComputedStyle(element).backgroundImage.match(
                /rgba?\([^)]*\)/g,
              )![0],
          }));
        const luminance = (color: string) => {
          const channels = color
            .match(/[\d.]+/g)!
            .slice(0, 3)
            .map((value) => {
              const n = Number(value) / 255;
              return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
            });
          return (
            channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
          );
        };
        const foreground = luminance(summaryColors.text),
          background = luminance(summaryColors.background);
        expect(
          (Math.max(foreground, background) + 0.05) /
            (Math.min(foreground, background) + 0.05),
        ).toBeGreaterThanOrEqual(4.5);

        const first = await page
          .locator(".tracking-occurrence")
          .first()
          .boundingBox();
        if (width <= 560) expect(first!.height).toBeLessThan(200);
        if (width <= 560) {
          const second = await page
            .locator(".tracking-occurrence")
            .nth(1)
            .boundingBox();
          expect(second!.y + second!.height).toBeLessThan(844);
          const create = page.getByRole("button", {
            name: locale === "fr" ? "Créer un suivi" : "Create a tracker",
            exact: true,
          });
          const box = await create.boundingBox();
          expect(box!.width).toBeGreaterThanOrEqual(44);
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
        await page.goto("/tracking?tab=calendar");
        await expect(page.locator(".tracking-day").first()).toBeVisible();
        await contained(page);
        const days = await page
          .locator(".tracking-day")
          .evaluateAll((elements) =>
            elements.map((element) => {
              const r = element.getBoundingClientRect();
              return { width: r.width, height: r.height };
            }),
          );
        expect(
          days.every((r) => r.width >= 43.9 && r.height >= 44),
        ).toBeTruthy();
        if (width <= 560) {
          expect(
            (await page.locator(".tracking-month-grid").boundingBox())!.height,
          ).toBeLessThan(360);
          await expect(
            page.locator(".tracking-calendar-score-key"),
          ).toBeVisible();
        }
        const selected = page.locator('.tracking-day[aria-pressed="true"]');
        await selected.focus();
        await page.keyboard.press("ArrowLeft");
        await expect(
          page.locator('.tracking-day[aria-pressed="true"]'),
        ).toBeFocused();
        await expect(page.locator(".tracking-day-detail")).toBeVisible();
        for (const tab of ["trackers", "statistics", "achievements"]) {
          await page.goto(`/tracking?tab=${tab}`);
          await expect(page.locator(".tracking-page-heading h1")).toBeVisible();
          const content =
            tab === "trackers"
              ? ".tracking-tracker-list"
              : tab === "statistics"
                ? ".tracking-stats-summary"
                : ".progression-hero";
          await expect(page.locator(content)).toBeVisible();
          await contained(page);
          if (tab === "achievements" && width <= 560) {
            expect(
              (await page.locator(".progression-hero").boundingBox())!.height,
            ).toBeLessThan(280);
            const selectedApp = await page
              .locator('.progression-app-picker [aria-pressed="true"]')
              .boundingBox();
            expect(selectedApp!.x).toBeGreaterThanOrEqual(0);
            expect(selectedApp!.x + selectedApp!.width).toBeLessThanOrEqual(
              width,
            );
          }
        }
      }
      expect(errors).toEqual([]);
    });
  }
}

test("Habitudes : création au clavier, saisie mobile et conservation API", async ({
  page,
}) => {
  await page.context().addCookies(cookies);
  await page.request.put("/api/v1/preferences", {
    headers,
    data: { locale: "fr", theme: "light" },
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/tracking");
  const create = page.getByRole("button", {
    name: "Créer un suivi",
    exact: true,
  });
  await create.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Créer un suivi", exact: true }),
  ).toBeVisible();
  await contained(page);
  await page.goto("/tracking");
  await page
    .locator(".tracking-occurrence")
    .first()
    .getByRole("button", { name: "Commencer", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("spinbutton", { name: "Eau bue" }),
  ).toBeVisible();
  const step = await dialog
    .locator(".tracking-step-progress button")
    .first()
    .boundingBox();
  expect(step!.height).toBeGreaterThanOrEqual(44);
  await dialog.getByRole("spinbutton", { name: "Eau bue" }).fill("0");
  await dialog
    .getByRole("button", { name: "Enregistrer et continuer", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Non", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Terminer le suivi", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".tracking-occurrence.is-complete")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".tracking-occurrence.is-complete")).toHaveCount(1);
  const occurrences = await (
    await page.request.get("/api/v1/tracking/current")
  ).json();
  const completed = occurrences.find(
    (item: { entry: { status: string } | null }) =>
      item.entry?.status === "complete",
  );
  expect(completed.entry.values).toEqual({ water: 0, walk: false });
});
