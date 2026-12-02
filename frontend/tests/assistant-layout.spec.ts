import { expect, test, type Page } from "@playwright/test";
import { fixture } from "./assistant-fixture";

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
}

for (const locale of ["fr", "en"] as const)
  for (const theme of ["light", "dark", "system"] as const)
    test(`Life AI : accueil et lecture ${locale}/${theme}`, async ({
      page,
    }, info) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
      const data = await fixture(page);
      data.session.locale = locale;
      data.session.theme = theme;
      data.seed("conversation-1", []);
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [1440, 1000],
      ]) {
        await page.setViewportSize({ width, height });
        await page.goto("/ai");
        const welcome = page.locator(".assistant-welcome");
        await expect(welcome.locator("h1")).toBeInViewport({ ratio: 1 });
        await expect(welcome.locator('[data-mark="sparkles"]')).toBeInViewport({
          ratio: 1,
        });
        await expect(welcome.getByRole("button")).toHaveCount(3);
        for (const button of await welcome.getByRole("button").all()) {
          await expect(button).toBeInViewport({ ratio: 1 });
          expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(
            44,
          );
        }
        await expect(page.locator("#assistant-message")).toBeInViewport({
          ratio: 1,
        });
        expect(
          await page
            .locator(".assistant-scroll")
            .evaluate((el) => el.scrollTop),
        ).toBe(0);
        await noOverflow(page);
        if (theme !== "system")
          await page.screenshot({
            path: info.outputPath(`welcome-${width}.png`),
          });
        await welcome.getByRole("button").first().click();
        await expect(page.locator("#assistant-message")).toBeFocused();
        await expect(page.locator("#assistant-message")).toHaveValue(
          locale === "fr"
            ? "Aide-moi à organiser ma journée"
            : "Help me organise my day",
        );
        expect(
          data.requests.filter(
            (r) => r.method === "POST" && r.path.endsWith("/messages"),
          ),
        ).toHaveLength(0);
        await page.locator("#assistant-message").fill("");
        await page.goto("/ai?conversation=conversation-1");
        await expect(page.locator(".assistant-message-author")).toHaveText(
          "Life AI",
        );
        await expect(
          page.locator(
            ".assistant-message.is-assistant .assistant-message-text",
          ),
        ).toHaveCSS("font-size", "16px");
        await expect(page.locator(".assistant-composer-tools")).toBeInViewport({
          ratio: 1,
        });
        await noOverflow(page);
        if (theme !== "system")
          await page.screenshot({ path: info.outputPath(`chat-${width}.png`) });
      }
    });

test.describe("Life AI avec clavier mobile", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 568 },
  });
  test("quatre pièces jointes et long brouillon gardent les commandes accessibles", async ({
    page,
  }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const data = await fixture(page);
    data.seed("conversation-1", []);
    await page.goto("/ai?conversation=conversation-1");
    const draft = Array.from(
      { length: 20 },
      (_, i) => `Ligne ${i + 1} de mon message`,
    ).join("\n");
    await page.locator("#assistant-message").fill(draft);
    await page.locator('input[type="file"]').setInputFiles(
      Array.from({ length: 4 }, (_, i) => ({
        name: `Document de préparation très long ${i + 1}.txt`,
        mimeType: "text/plain",
        buffer: Buffer.from("Document synthétique"),
      })),
    );
    await expect(page.locator(".assistant-source")).toHaveCount(4);
    await expect(
      page.getByRole("button", { name: "Envoyer le message", exact: true }),
    ).toBeEnabled();
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport!, "height", {
        configurable: true,
        get: () => 360,
      });
      window.visualViewport!.dispatchEvent(new Event("resize"));
    });
    await expect(page.locator(".assistant-main")).toHaveCSS("height", "360px");
    const send = page.getByRole("button", {
      name: "Envoyer le message",
      exact: true,
    });
    const bounds = (await send.boundingBox())!;
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(360);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(
      (await page.locator(".assistant-scroll").boundingBox())!.height,
    ).toBeGreaterThan(60);
    await page.locator(".assistant-source button").last().focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-source")).toHaveCount(3);
    await expect(page.locator("#assistant-message")).toHaveValue(draft);
    await noOverflow(page);
    await page.screenshot({ path: info.outputPath("keyboard-sources.png") });
    await send.click();
    await expect(page.locator("#assistant-message")).toHaveValue("");
    expect(
      data.requests.find((r) => r.path.endsWith("/messages"))!.body.source_ids,
    ).toHaveLength(3);
  });

  test("configuration absente : saisie et brouillon accessibles à 320 px", async ({
    page,
  }) => {
    const data = await fixture(page);
    data.setConfigured(false);
    await page.goto("/ai");
    await expect(
      page.locator(".assistant-scroll .assistant-setup"),
    ).toBeAttached();
    await page.locator("#assistant-message").fill("Mon idée à conserver");
    await expect(page.locator("#assistant-message")).toBeInViewport({
      ratio: 1,
    });
    await expect(
      page.getByRole("button", { name: "Envoyer le message", exact: true }),
    ).toBeDisabled();
    await page.locator(".assistant-setup a").focus();
    await expect(page.locator(".assistant-setup a")).toBeInViewport({
      ratio: 1,
    });
    await page.locator("#assistant-message").focus();
    await expect(page.locator("#assistant-message")).toHaveValue(
      "Mon idée à conserver",
    );
    await noOverflow(page);
  });
});
