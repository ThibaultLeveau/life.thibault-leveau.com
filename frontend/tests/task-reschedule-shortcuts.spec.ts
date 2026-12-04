import { test, expect } from "@playwright/test";
import type { Task, Workspace } from "../src/apps/tasks/types";

test.use({ timezoneId: "Europe/Paris" });
test.setTimeout(180_000);

for (const [locale, width, theme] of [
  ["fr", 1440, "light"], ["en", 1440, "dark"],
  ["fr", 320, "dark"], ["en", 320, "system"],
] as const) {
  test(`rescheduling shortcuts API parity ${locale} ${width} ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date("2027-01-27T12:00:00+01:00"));
    const t = (fr: string, en: string) => locale === "fr" ? fr : en;
    const login = await page.request.post("/api/v1/auth/session", { data: {
      username: process.env.LIFE_E2E_USERNAME ?? "browser-test",
      password: process.env.LIFE_E2E_PASSWORD ?? "synthetic-browser-password",
    } });
    expect(login.ok()).toBeTruthy();
    const { csrf_token } = await login.json();
    async function mutate<T>(path: string, data: unknown, method = "POST"): Promise<T> {
      const response = await page.request.fetch(`/api/v1${path}`, {
        method, data, headers: { "X-CSRF-Token": csrf_token },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      return response.json();
    }
    const preferences = await (await page.request.get("/api/v1/preferences")).json();
    await mutate("/preferences", { locale, theme }, "PUT");
    const space = await mutate<Workspace>("/workspaces", { name: `Reschedule ${locale} ${width} ${Date.now()}` });
    const plain = await mutate<Task>("/tasks", { workspace_id: space.id, title: "Ordinary task" });
    const recurring = await mutate<Task>("/tasks", {
      workspace_id: space.id, title: "Daily task", due_date: "2027-01-27",
      recurrence: { rrule: "FREQ=DAILY", start_date: "2027-01-27", excluded_dates: ["2027-01-28"], max_occurrences: 3 },
    });
    const weekly = await mutate<Task>("/tasks", {
      workspace_id: space.id, title: "Weekly task", due_date: "2027-01-27",
      recurrence: { rrule: "FREQ=WEEKLY;BYDAY=WE", start_date: "2027-01-27" },
    });
    const row = (task: Task) => page.locator(`[data-task-id="${task.id}"]`);
    const getTask = async (task: Task): Promise<Task> => {
      await expect(page.locator(".task-sync-status")).toHaveAttribute("data-pending", "0");
      return (await page.request.get(`/api/v1/tasks/${task.id}`)).json();
    };
    const dialog = page.getByRole("dialog");
    const reschedule = t("Replanifier", "Reschedule");
    const next = t("Prochaine occurrence", "Next occurrence");
    const open = async (task: Task) => {
      await row(task).getByRole("button", { name: `${t("Actions :", "Actions:")} ${task.title}`, exact: true }).click();
      await page.getByRole("menuitem", { name: reschedule, exact: true }).click();
    };
    try {
      await page.goto(`/tasks?space=${space.id}`);
      if (locale === "fr" && width === 1440) {
        for (const [today, saturday, monday] of [
          ["2026-12-04", "2026-12-05", "2026-12-07"],
          ["2026-12-05", "2026-12-05", "2026-12-07"],
          ["2026-12-06", "2026-12-12", "2026-12-07"],
          ["2026-12-07", "2026-12-12", "2026-12-14"],
          ["2026-12-08", "2026-12-12", "2026-12-14"],
          ["2026-12-09", "2026-12-12", "2026-12-14"],
          ["2026-12-10", "2026-12-12", "2026-12-14"],
          ["2026-12-31", "2027-01-02", "2027-01-04"],
          ["2027-03-28", "2027-04-03", "2027-03-29"],
        ]) {
          await page.clock.setFixedTime(new Date(`${today}T12:00:00+01:00`));
          await page.reload();
          await open(plain);
          await expect(dialog.getByRole("button", { name: "Ce week-end", exact: true }).locator("time")).toHaveAttribute("datetime", saturday);
          await expect(dialog.getByRole("button", { name: "Semaine prochaine", exact: true }).locator("time")).toHaveAttribute("datetime", monday);
          await page.keyboard.press("Escape");
          await expect(row(plain).getByRole("button", { name: `Actions : ${plain.title}`, exact: true })).toBeFocused();
        }
        await page.clock.setFixedTime(new Date("2027-01-27T12:00:00+01:00"));
        await page.reload();
      }
      await open(plain);
      await expect(dialog.getByRole("button", { name: next, exact: true })).toHaveCount(0);
      const weekend = dialog.getByRole("button", { name: t("Ce week-end", "This weekend"), exact: true });
      await expect(weekend.locator("time")).toHaveAttribute("datetime", "2027-01-30");
      await weekend.focus();
      await page.keyboard.press("Enter");
      await dialog.getByRole("button", { name: reschedule, exact: true }).click();
      expect((await getTask(plain)).due_date).toBe("2027-01-30");
      await open(plain);
      await dialog.getByRole("button", { name: t("Semaine prochaine", "Next week"), exact: true }).click();
      await dialog.getByRole("button", { name: reschedule, exact: true }).click();
      expect((await getTask(plain)).due_date).toBe("2027-02-01");
      // Each recurring task in a batch receives its own calendar date.
      await page.getByRole("button", { name: t("Sélectionner", "Select"), exact: true }).click();
      for (const task of [recurring, weekly]) await row(task).getByRole("checkbox").click();
      await page.getByRole("button", { name: reschedule, exact: true }).click();
      await dialog.getByRole("button", { name: next, exact: true }).click();
      await expect(dialog.getByRole("button", { name: next, exact: true })).toHaveAttribute("aria-pressed", "true");
      expect(await dialog.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(false);
      for (const button of await dialog.locator(".bulk-date-shortcuts button").all())
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await dialog.getByRole("button", { name: reschedule, exact: true }).click();
      const moved = await getTask(recurring);
      expect(moved.due_date).toBe("2027-01-29");
      expect((await getTask(weekly)).due_date).toBe("2027-02-03");
      expect(moved.recurrence).toEqual(recurring.recurrence);
      expect(moved.recurrence_completed).toBe(0);
      expect(moved.completed_at).toBeNull();
      // The editor uses the same server calculation and preserves the rule.
      await row(recurring).getByRole("button", { name: recurring.title, exact: true }).click();
      await dialog.locator(".schedule-trigger").click();
      await dialog.getByRole("button", { name: next, exact: true }).click();
      await expect(dialog.locator(".schedule-panel")).toHaveCount(0);
      await dialog.getByRole("button", { name: t("Enregistrer", "Save"), exact: true }).click();
      expect((await getTask(recurring)).due_date).toBe("2027-01-30");
      await page.reload();
      await expect(row(recurring)).toBeVisible();
      expect((await getTask(recurring)).recurrence).toEqual(recurring.recurrence);
      // An exhausted series is rejected without changing its last due date.
      const ended = await mutate<Task>("/tasks", {
        workspace_id: space.id, title: "Last occurrence", due_date: "2027-01-27",
        recurrence: { rrule: "FREQ=DAILY", start_date: "2027-01-27", end_date: "2027-01-27" },
      });
      await page.reload();
      await open(ended);
      await dialog.getByRole("button", { name: next, exact: true }).click();
      await dialog.getByRole("button", { name: reschedule, exact: true }).click();
      await expect(page.getByRole("alert").filter({ hasText: t("Aucune prochaine occurrence", "No next occurrence") })).toBeVisible();
      expect((await getTask(ended)).due_date).toBe(ended.due_date);
    } finally {
      await mutate("/preferences", preferences, "PUT");
      await mutate(`/workspaces/${space.id}`, { archived: true }, "PATCH");
    }
  });
}
