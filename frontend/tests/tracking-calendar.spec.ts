import { test, expect, type BrowserContext } from "@playwright/test";
import type { Tracker } from "../src/apps/tracking/types";

let auth: BrowserContext;
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>>;
let headers: Record<string, string>;
const trackers: Tracker[] = [];
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const addDays = (value: string, offset: number) => {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};
const fortnight = addDays(today, -14);
const reference = addDays(fortnight, 2 - (new Date(`${fortnight}T12:00:00Z`).getUTCDay() + 6) % 7);
const frequencies = ["daily", "weekly", "monthly", "yearly"] as const;

test.beforeAll(async ({ browser }) => {
  auth = await browser.newContext({ baseURL: process.env.LIFE_E2E_URL ?? "http://127.0.0.1:18106" });
  const login = await auth.request.post("/api/v1/auth/session", { data: {
    username: process.env.LIFE_E2E_USERNAME ?? "browser-test",
    password: process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password",
  } });
  expect(login.ok()).toBeTruthy();
  headers = { "X-CSRF-Token": (await login.json()).csrf_token };
  cookies = await auth.cookies();
  expect((await auth.request.put("/api/v1/applications/tracking", {
    headers, data: { enabled: true },
  })).ok()).toBeTruthy();
  for (const frequency of frequencies) {
    const response = await auth.request.post("/api/v1/tracking/trackers", { headers, data: {
      name: `Calendar ${frequency} ${Date.now()}`, frequency, start_date: reference,
      timezone: "Europe/Paris", fields: [{ id: "goal", label: "Goal", goal: { target: 2, tolerance: 2 } }],
    } });
    expect(response.ok()).toBeTruthy();
    const tracker: Tracker = await response.json();
    trackers.push(tracker);
    expect((await auth.request.put(`/api/v1/tracking/trackers/${tracker.id}/entries/${reference}`, {
      headers, data: { complete: true, values: { goal: 2 } },
    })).ok()).toBeTruthy();
  }
});
test.afterAll(async () => { await auth?.close(); });

for (const locale of ["fr", "en"] as const) {
  for (const theme of ["light", "dark", "system"] as const) {
    test(`calendar includes all frequencies: ${locale}, ${theme}`, async ({ page }, info) => {
      const fr = locale === "fr";
      const width = theme === "light" ? 1360 : 320;
      await auth.request.put("/api/v1/preferences", { headers, data: { locale, theme } });
      await page.context().addCookies(cookies);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/tracking?tab=calendar");
      for (let i = 0; i < 2 && !(await page.locator(`[data-day="${reference}"]`).count()); i++) {
        await page.getByRole("button", { name: fr ? "Mois précédent" : "Previous month", exact: true }).click();
        await expect(page.locator(".tracking-loading")).toHaveCount(0);
      }
      const selected = page.locator(`[data-day="${reference}"]`);
      await selected.click();
      for (const tracker of trackers) {
        await expect(page.locator(".tracking-detail-trackers")).toContainText(tracker.name);
      }
      for (const [index, tracker] of trackers.entries()) {
        await page.locator(".tracking-calendar-filter select").selectOption(tracker.id);
        await expect(selected).toHaveClass(/state-complete/);
        await expect(selected.locator("strong")).toHaveText("10");
        const detail = page.locator(".tracking-detail-trackers > button");
        await expect(detail).toHaveCount(1);
        await expect(detail).toContainText(tracker.name);
        await expect(detail.locator(".tracking-detail-period")).toContainText(
          (fr ? ["Quotidien", "Hebdomadaire", "Mensuel", "Annuel"] : ["Daily", "Weekly", "Monthly", "Yearly"])[index],
          { ignoreCase: true },
        );
        const previous = page.locator(`[data-day="${addDays(reference, -1)}"]`);
        await expect(previous).toHaveClass(/state-rest/);
        await detail.click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(page.getByRole("dialog").getByRole("heading").first()).toContainText(tracker.name);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await selected.focus();
        await page.keyboard.press("ArrowRight");
        await expect(page.locator(`[data-day="${addDays(reference, 1)}"]`)).toBeFocused();
        await page.keyboard.press("ArrowLeft");
        await expect(selected).toBeFocused();
        await page.getByRole("button", { name: fr ? "Année" : "Year", exact: true }).click();
        await expect(page.locator(".tracking-mini-month")).toHaveCount(12);
        const month = page.locator(".tracking-mini-month").nth(Number(reference.slice(5, 7)) - 1);
        await expect(month.locator(".state-complete").first()).toBeVisible();
        await month.click();
        await selected.click();
      }
      await page.locator(".tracking-calendar-filter select").selectOption("");
      await selected.click();
      await expect(page.locator(".tracking-detail-trackers")).toContainText(trackers[3].name);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
      await page.screenshot({ path: info.outputPath(`all-frequencies-${locale}-${theme}.png`), fullPage: true });
    });
  }
}

test("calendar future periods are visible without allowing a future entry", async ({ page }) => {
  await auth.request.put("/api/v1/preferences", { headers, data: { locale: "en", theme: "light" } });
  await page.context().addCookies(cookies);
  await page.goto("/tracking?tab=calendar");
  await page.locator(".tracking-calendar-filter select").selectOption(trackers[1].id);
  await page.getByRole("button", { name: "Next month", exact: true }).click();
  await page.locator(".tracking-day").nth(14).click();
  await expect(page.locator(".tracking-day-detail .state-future")).toBeVisible();
  const detail = page.locator(".tracking-detail-trackers > button");
  await expect(detail).toContainText(trackers[1].name);
  await expect(detail).toBeDisabled();
});

test("correcting a weekly entry from the calendar updates its whole period once", async ({ page }) => {
  const tracker = trackers[1];
  await auth.request.put("/api/v1/preferences", { headers, data: { locale: "en" } });
  await page.context().addCookies(cookies);
  await page.goto("/tracking?tab=calendar");
  await page.locator(".tracking-calendar-filter select").selectOption(tracker.id);
  for (let i = 0; i < 2 && !(await page.locator(`[data-day="${reference}"]`).count()); i++) {
    await page.getByRole("button", { name: "Previous month", exact: true }).click();
    await expect(page.locator(".tracking-loading")).toHaveCount(0);
  }
  await page.locator(`[data-day="${reference}"]`).click();
  await page.locator(".tracking-detail-trackers > button").click();
  await page.getByRole("dialog").getByRole("spinbutton", { name: "Goal", exact: true }).fill("1");
  await page.getByRole("button", { name: "Complete tracker", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(`[data-day="${reference}"] strong`)).toHaveText("5");
  const next = addDays(reference, 1);
  if (next.slice(0, 7) === reference.slice(0, 7)) {
    await expect(page.locator(`[data-day="${next}"] strong`)).toHaveText("5");
  }
  const entries = [];
  for (const date of [reference, next]) {
    const response = await page.request.get(`/api/v1/tracking/trackers/${tracker.id}/entries/${date}`);
    expect(response.ok()).toBeTruthy();
    entries.push((await response.json()).entry);
  }
  expect(entries[0].id).toBe(entries[1].id);
  expect(entries[0].version).toBe(2);
  expect(entries[1].score).toBe(5);
});
