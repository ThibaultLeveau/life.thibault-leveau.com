import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import type { Horizon, Objective, ObjectiveInput } from "../src/apps/okr/types";

let auth: BrowserContext,
  cookies: Awaited<ReturnType<BrowserContext["cookies"]>>,
  headers: Record<string, string>,
  today: string;
let vision: Objective,
  direction: Objective,
  annual: Objective,
  action: Objective,
  archivedParent: Objective,
  archivedChild: Objective,
  standalone: Objective;
const visionTitle = "Une vie active et équilibrée";
const actionTitle = "Installer une routine de marche régulière";
const longTitle =
  "Développer une activité indépendante durable, avec du temps pour apprendre, créer et accompagner chaque client dans la réalisation de ses projets";
test.describe.configure({ mode: "serial" });

async function api(method: string, path: string, data?: unknown) {
  const response = await auth.request.fetch("/api/v1" + path, {
    method,
    headers,
    data,
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function create(
  title: string,
  horizon: Horizon,
  parent?: Objective,
  extra?: Partial<ObjectiveInput>,
) {
  return (await api("POST", "/okr/objectives", {
    title,
    horizon,
    domain: parent?.domain ?? "personal",
    parent_id: parent?.id ?? null,
    why: "Préserver mon énergie",
    outcome: "Une avancée concrète",
    first_action: "Réserver un créneau",
    ...(horizon === "quarterly"
      ? {
          start_date: today,
          due_date: today,
          key_results: [
            {
              title: "Sorties",
              start: 0,
              target: 8,
              current: 3,
              unit: "sorties",
            },
          ],
        }
      : {}),
    ...extra,
  })) as Objective;
}
function card(page: Page, title: string, locale = "fr") {
  return page.locator(".okr-tree-node").filter({
    has: page.getByRole("button", {
      name: (locale === "fr" ? "Ouvrir " : "Open ") + title,
      exact: true,
    }),
  });
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
}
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
  await api("PUT", "/applications/okr", { enabled: true });
  await api("PUT", "/preferences", { locale: "fr", theme: "light" });
  for (const o of await api("GET", "/okr/objectives"))
    await api("PUT", "/okr/objectives/" + o.id + "/archive", {
      expected_version: o.version,
      archived: true,
    });
  today = (await api("GET", "/okr/settings")).today;
});
test.beforeEach(async ({ page }) => {
  await page.context().addCookies(cookies);
});
test.afterAll(async () => {
  await auth?.close();
});

test("tree: empty state, UI creation and four-horizon API hierarchy", async ({
  page,
}) => {
  await page.goto("/okr?tab=tree");
  await expect(
    page.getByRole("heading", { name: "Arbre des objectifs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Donnez une première branche à votre avenir",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Nouvel objectif", exact: true })
    .last()
    .click();
  await page.getByLabel(/Votre objectif/).fill(visionTitle);
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page).toHaveURL(/tab=tree$/);
  await expect(card(page, visionTitle)).toBeVisible();
  vision = (await api("GET", "/okr/objectives")).find(
    (o: Objective) => o.title === visionTitle,
  );
  direction = await create(
    "Construire des habitudes durables",
    "three_year",
    vision,
  );
  annual = await create("Bouger toute l’année", "annual", direction);
  action = await create(actionTitle, "quarterly", annual);
  await create("Retrouver le plaisir de courir", "quarterly", annual);
  archivedParent = await create(
    "Prendre soin de mon équilibre",
    "three_year",
    vision,
  );
  archivedChild = await create(
    "Mieux dormir au quotidien",
    "annual",
    archivedParent,
  );
  archivedParent = await api(
    "PUT",
    "/okr/objectives/" + archivedParent.id + "/archive",
    {
      expected_version: archivedParent.version,
      archived: true,
    },
  );
  standalone = await create("Apprendre l’italien", "annual");
  await create(longTitle, "ten_year", undefined, { domain: "professional" });
  const unrelated = await create("Une archive sans enfant actif", "ten_year");
  await api("PUT", "/okr/objectives/" + unrelated.id + "/archive", {
    expected_version: unrelated.version,
    archived: true,
  });
  await page.reload();
  await expect(page.locator(".okr-tree-node")).toHaveCount(9);
  await expect(card(page, unrelated.title)).toHaveCount(0);
});
test("tree: exact links, archived context, keyboard disclosure and detail focus", async ({
  page,
}, info) => {
  await page.goto("/okr?tab=tree");
  await expect(
    card(page, vision.title)
      .locator("..")
      .locator(":scope > .okr-tree-children > .okr-tree-branch > article"),
  ).toHaveCount(2);
  await expect(
    card(page, annual.title)
      .locator("..")
      .locator(":scope > .okr-tree-children > .okr-tree-branch > article"),
  ).toHaveCount(2);
  await expect(
    card(page, archivedParent.title).locator(".okr-title-button"),
  ).toHaveAccessibleDescription(/Parent archivé/);
  await expect(
    page
      .locator(".okr-tree-roots > .okr-tree-branch > article")
      .filter({ hasText: standalone.title }),
  ).toHaveCount(1);
  await expect(card(page, action.title)).toHaveText(action.title);
  await expect(card(page, action.title).getByRole("progressbar")).toHaveCount(
    0,
  );
  const before = await api("GET", "/okr/objectives");
  const collapse = card(page, direction.title).locator(".okr-tree-toggle");
  await collapse.focus();
  await page.keyboard.press("Enter");
  await expect(collapse).toBeFocused();
  await expect(collapse).toHaveAttribute("aria-expanded", "false");
  await expect(card(page, action.title)).toHaveCount(0);
  await expect(card(page, archivedChild.title)).toBeVisible();
  await page.keyboard.press("Space");
  await expect(card(page, action.title)).toBeVisible();
  const open = card(page, action.title).getByRole("button", {
    name: "Ouvrir " + action.title,
  });
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: action.title })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  expect(await api("GET", "/okr/objectives")).toEqual(before);
  await page.getByRole("button", { name: "Tout replier", exact: true }).click();
  await expect(page.locator(".okr-tree-node")).toHaveCount(3);
  await page.getByRole("button", { name: "Tout déplier", exact: true }).click();
  await expect(page.locator(".okr-tree-node")).toHaveCount(9);
  await noOverflow(page);
  const rootBox = await card(page, vision.title).boundingBox(),
    leafBox = await card(page, action.title).boundingBox();
  expect(leafBox!.x).toBeGreaterThan(rootBox!.x + rootBox!.width);
  await page.screenshot({
    path: info.outputPath("okr-tree-desktop.png"),
    fullPage: true,
  });
});
test("tree: accent-insensitive search preserves ancestors, filters and no-results recovery", async ({
  page,
}) => {
  await page.goto("/okr?tab=tree");
  await page.getByRole("button", { name: "Tout replier" }).click();
  await page
    .getByRole("searchbox", { name: "Rechercher un objectif" })
    .fill("REGULIERE");
  await expect(page.locator(".okr-tree-node")).toHaveCount(4);
  await expect(
    card(page, vision.title).locator(".okr-title-button"),
  ).toHaveAccessibleDescription(/Parent conservé pour contexte/);
  await expect(card(page, action.title)).toBeVisible();
  await expect(page.locator(".okr-tree-summary")).toContainText("1 objectif");
  await page.getByRole("searchbox").fill("introuvable");
  await expect(
    page.getByRole("heading", { name: "Aucun objectif dans cette sélection" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await page
    .getByRole("combobox", { name: "Domaine", exact: true })
    .selectOption("professional");
  await expect(page.locator(".okr-tree-node")).toHaveCount(1);
  await expect(card(page, longTitle)).toBeVisible();
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await expect(card(page, archivedChild.title)).toBeVisible();
  await page.getByRole("searchbox").fill("Mieux dormir");
  await expect(page.locator(".okr-tree-node")).toHaveCount(3);
  await expect(
    card(page, archivedParent.title).locator(".okr-title-button"),
  ).toHaveAccessibleDescription(/Parent archivé/);
  await page.setViewportSize({ width: 320, height: 812 });
  await page.getByRole("searchbox").fill(standalone.title);
  await expect(card(page, standalone.title)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("searchbox")).toBeFocused();
  expect(
    await page.locator(".okr-tree-scroll").evaluate((el) => el.scrollLeft),
  ).toBeGreaterThan(300);
});
test("tree: edit stays in tree, draft protection, browser navigation and request recovery", async ({
  page,
}) => {
  await page.goto("/okr?tab=tree");
  await card(page, action.title)
    .getByRole("button", { name: "Ouvrir " + action.title })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Modifier", exact: true })
    .click();
  await page.getByLabel(/Votre objectif/).fill(action.title + " test");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .locator(".application-sidebar")
    .getByRole("button", { name: "Votre cap", exact: true })
    .click();
  await expect(page.getByLabel(/Votre objectif/)).toHaveValue(
    action.title + " test",
  );
  await page.getByLabel(/Votre objectif/).fill(action.title);
  await page
    .getByRole("combobox", { name: /Au service de quel objectif/ })
    .selectOption(standalone.id);
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page).toHaveURL(/tab=tree$/);
  await expect(card(page, action.title)).toBeVisible();
  await expect(
    card(page, standalone.title)
      .locator("..")
      .locator(":scope > .okr-tree-children"),
  ).toContainText(action.title);
  const changed: Objective = await api("GET", "/okr/objectives/" + action.id);
  expect(changed.parent_id).toBe(standalone.id);
  await api("PUT", "/okr/objectives/" + action.id, {
    expected_version: changed.version,
    title: changed.title,
    domain: changed.domain,
    horizon: changed.horizon,
    parent_id: annual.id,
    why: changed.why,
    outcome: changed.outcome,
    first_action: changed.first_action,
    start_date: changed.start_date,
    due_date: changed.due_date,
    key_results: changed.key_results,
  });
  await page
    .locator(".application-sidebar")
    .getByRole("button", { name: "Ce trimestre", exact: true })
    .click();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Arbre des objectifs", exact: true }),
  ).toBeFocused();
  await page.route("**/api/v1/okr/objectives?archived=true", (route) =>
    route.abort(),
  );
  await page.reload();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.unroute("**/api/v1/okr/objectives?archived=true");
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(card(page, archivedChild.title)).toBeVisible();
});
test("tree: FR/EN, light/dark/system, 320 px touch targets and reduced motion", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  for (const locale of ["fr", "en"]) {
    for (const theme of ["light", "dark", "system"]) {
      await api("PUT", "/preferences", { locale, theme });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await page.setViewportSize({ width: 320, height: 812 });
      await page.goto("/okr?tab=tree");
      await expect(card(page, action.title, locale)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await noOverflow(page);
      const cards = await page
        .locator(".okr-tree-node")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().width),
        );
      expect(Math.max(...cards)).toBeLessThanOrEqual(190);
      const heights = await page
        .locator(".okr-tree-node")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().height),
        );
      expect(Math.max(...heights)).toBeLessThanOrEqual(60);
      const smallTargets = await page
        .locator(".okr-tree-view button:visible")
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const r = node.getBoundingClientRect();
              return r.width < 44 || r.height < 44;
            })
            .map((node) => node.textContent),
        );
      expect(smallTargets).toEqual([]);
      const rootBox = await card(page, vision.title, locale).boundingBox(),
        leafBox = await card(page, action.title, locale).boundingBox();
      expect(leafBox!.x - rootBox!.x).toBeGreaterThan(600);
      const canvas = page.getByRole("region", {
        name: locale === "fr" ? "Carte des objectifs" : "Objective map",
        exact: true,
      });
      expect(
        await canvas.evaluate((el) => el.scrollWidth > el.clientWidth),
      ).toBeTruthy();
      await canvas.focus();
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => canvas.evaluate((el) => el.scrollLeft))
        .toBeGreaterThan(0);
      await card(page, longTitle, locale).getByRole("button").click();
      await expect(page.getByRole("dialog", { name: longTitle })).toBeVisible();
      await page.keyboard.press("Escape");
      await canvas.evaluate((el) => {
        el.scrollLeft = 0;
      });
      await page.screenshot({
        path: info.outputPath("okr-tree-" + locale + "-" + theme + "-320.png"),
        fullPage: true,
      });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/okr?tab=tree");
  await expect(card(page, action.title, "en")).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("okr-tree-en-dark-desktop.png"),
    fullPage: true,
  });
  await api("PUT", "/preferences", { locale: "fr", theme: "light" });
});
test("tree: real touch interaction, responsive widths and session teardown", async ({
  browser,
  page,
}) => {
  const touch = await browser.newContext({
    baseURL: process.env.LIFE_E2E_URL ?? "http://127.0.0.1:18106",
    viewport: { width: 320, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  await touch.addCookies(cookies);
  const mobile = await touch.newPage();
  await mobile.goto("/okr?tab=tree");
  const canvas = mobile.locator(".okr-tree-scroll");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const client = await touch.newCDPSession(mobile);
  const y = box.y + 80;
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 270, y }],
  });
  for (const x of [230, 190, 150, 110, 70])
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y }],
    });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(() => canvas.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  await client.detach();
  const toggle = card(mobile, vision.title).locator(".okr-tree-toggle");
  await toggle.tap();
  await expect(card(mobile, action.title)).toHaveCount(0);
  await toggle.tap();
  await card(mobile, action.title)
    .getByRole("button", { name: "Ouvrir " + action.title })
    .tap();
  await expect(
    mobile.getByRole("dialog", { name: action.title }),
  ).toBeVisible();
  await mobile
    .getByRole("dialog")
    .getByRole("button", { name: "Fermer", exact: true })
    .tap();
  await noOverflow(mobile);
  await mobile.goto("/okr");
  await mobile.getByRole("button", { name: "Kanban", exact: true }).tap();
  const board = mobile.locator(".okr-board");
  await board.scrollIntoViewIfNeeded();
  const boardBox = (await board.boundingBox())!;
  const boardClient = await touch.newCDPSession(mobile);
  const boardY = Math.max(80, boardBox.y + 60);
  await boardClient.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 270, y: boardY }],
  });
  for (const x of [230, 190, 150, 110, 70])
    await boardClient.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: boardY }],
    });
  await boardClient.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(() => board.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  await noOverflow(mobile);
  await boardClient.detach();
  await touch.close();
  for (const width of [390, 768, 800, 1024, 1280, 1360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/okr?tab=tree");
    await expect(card(page, action.title)).toBeVisible();
    await noOverflow(page);
  }
  await api("PUT", "/applications/okr", { enabled: false });
  await page.reload();
  await expect(page.getByRole("heading", { name: /désactivée/ })).toBeVisible();
  await expect(page.locator(".okr-tree-node")).toHaveCount(0);
  await api("PUT", "/applications/okr", { enabled: true });
  await page.reload();
  await expect(card(page, action.title)).toBeVisible();
});

test("tree: wide branches remain reachable beyond the first twenty objectives", async ({
  page,
}) => {
  for (let i = 1; i <= 21; i++)
    await create("Étape supplémentaire " + i, "quarterly", annual);
  await page.goto("/okr?tab=tree");
  const children = card(page, annual.title)
    .locator("..")
    .locator(":scope > .okr-tree-children");
  await expect(children.locator(":scope > .okr-tree-branch")).toHaveCount(20);
  await children
    .getByRole("button", {
      name: "Afficher la suite (3 restants)",
      exact: true,
    })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    children
      .locator(":scope > .okr-tree-branch")
      .nth(20)
      .locator(".okr-title-button")
      .first(),
  ).toBeFocused();
  await expect(card(page, "Étape supplémentaire 21")).toBeVisible();
  await expect(children.locator(":scope > .okr-tree-branch")).toHaveCount(23);
  await page.getByRole("searchbox").fill("Étape supplémentaire 21");
  await expect(page.locator(".okr-tree-node")).toHaveCount(4);
  await expect(card(page, "Étape supplémentaire 21")).toBeVisible();
});

test("home: compact list, horizontal kanban, filters and API moves on all horizons", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/okr");
  await expect(
    page.getByRole("button", { name: "Liste", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".okr-list-row")).toHaveCount(2);
  const rows = await page
    .locator(".okr-list-row")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().height),
    );
  expect(Math.max(...rows)).toBeLessThanOrEqual(90);
  const open = page.getByRole("button", {
    name: "Ouvrir " + vision.title,
    exact: true,
  });
  await expect(open).toHaveAccessibleDescription("Personnel · À préparer");
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: vision.title })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await page.getByRole("button", { name: "Kanban", exact: true }).click();
  const board = page.getByRole("region", { name: "Kanban", exact: true });
  expect(
    await board.evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBeTruthy();
  const before = await api("GET", "/okr/objectives");
  await page
    .getByRole("combobox", { name: "Domaine", exact: true })
    .selectOption("professional");
  await expect(page.locator(".okr-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Liste", exact: true }).click();
  await expect(page.locator(".okr-list-row")).toHaveCount(1);
  await expect(page.locator(".okr-list-row")).toContainText(longTitle);
  expect(await api("GET", "/okr/objectives")).toEqual(before);
  await page
    .getByRole("combobox", { name: "Domaine", exact: true })
    .selectOption("all");
  await page.getByRole("button", { name: "Kanban", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Déplacer " + vision.title, exact: true })
    .selectOption("in_progress");
  await expect(board.locator(".is-in_progress > .okr-card")).toContainText(
    vision.title,
  );
  expect((await api("GET", "/okr/objectives/" + vision.id)).status).toBe(
    "in_progress",
  );
  await board.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => board.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  // Native arrow scrolling advances in small steps through the entire board.
  for (let i = 0; i < 18; i++)
    await page.keyboard.press("ArrowRight", { delay: 50 });
  await expect
    .poll(() => board.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(400);
  await expect(
    board.getByRole("region", { name: "Terminé", exact: true }),
  ).toBeInViewport();
  await noOverflow(page);
  await page
    .getByRole("group", { name: "Horizon", exact: true })
    .getByRole("button", { name: /Annuel/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Kanban", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    board.getByRole("button", { name: "Ouvrir " + standalone.title }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Domaine", exact: true })
    .selectOption("professional");
  await expect(
    page.getByRole("heading", { name: "Aucun objectif dans cette sélection" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Liste", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("home: list and board in both languages, themes and mobile/desktop sizes", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  for (const locale of ["fr", "en"]) {
    for (const theme of ["light", "dark", "system"]) {
      await api("PUT", "/preferences", { locale, theme });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/okr");
        await expect(page.locator(".okr-list-row")).toHaveCount(2);
        await expect(
          page.locator('.okr-brand-heading [data-mark="flag"]'),
        ).toBeVisible();
        // The text must remain readable against the lightest/darkest end of the overview.
        const contrast = await page
          .locator(".okr-overview dd")
          .first()
          .evaluate((element) => {
            const context = document.createElement("canvas").getContext("2d")!;
            const luminance = (color: string) => {
              context.fillStyle = color;
              context.fillRect(0, 0, 1, 1);
              const channels = [...context.getImageData(0, 0, 1, 1).data]
                .slice(0, 3)
                .map((value) => {
                  const channel = value / 255;
                  return channel <= 0.04045
                    ? channel / 12.92
                    : ((channel + 0.055) / 1.055) ** 2.4;
                });
              return (
                channels[0] * 0.2126 +
                channels[1] * 0.7152 +
                channels[2] * 0.0722
              );
            };
            const style = getComputedStyle(element);
            const foreground = luminance(style.color);
            return ["--ui-paper", "--ui-accent-bg"].map((token) => {
              const background = luminance(
                style.getPropertyValue(token).trim(),
              );
              return (
                (Math.max(foreground, background) + 0.05) /
                (Math.min(foreground, background) + 0.05)
              );
            });
          });
        expect(Math.min(...contrast)).toBeGreaterThanOrEqual(4.5);
        const firstRow = await page
          .locator(".okr-list-row")
          .first()
          .boundingBox();
        expect(firstRow!.y).toBeLessThan(width === 320 ? 390 : 550);
        const switchBox = await page.locator(".okr-view-switch").boundingBox();
        const filterBox = await page
          .locator(".okr-home-toolbar select")
          .boundingBox();
        expect(
          Math.abs(
            switchBox!.y +
              switchBox!.height / 2 -
              filterBox!.y -
              filterBox!.height / 2,
          ),
        ).toBeLessThan(8);
        await noOverflow(page);
        await page.screenshot({
          path: info.outputPath(`home-list-${locale}-${theme}-${width}.png`),
        });
        await page.getByRole("button", { name: "Kanban", exact: true }).click();
        await expect(page.locator(".okr-column")).toHaveCount(3);
        const targets = await page
          .locator(".okr-home button:visible, .okr-home select:visible")
          .evaluateAll((nodes) =>
            nodes
              .filter((node) => {
                const box = node.getBoundingClientRect();
                return box.width < 44 || box.height < 44;
              })
              .map(
                (node) => node.getAttribute("aria-label") ?? node.textContent,
              ),
          );
        expect(targets).toEqual([]);
        await noOverflow(page);
        await page.screenshot({
          path: info.outputPath(`home-kanban-${locale}-${theme}-${width}.png`),
        });
      }
    }
  }
  await api("PUT", "/preferences", { locale: "fr", theme: "light" });
});
