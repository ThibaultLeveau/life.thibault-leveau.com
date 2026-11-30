import { expect, test } from "@playwright/test";
import { fixture } from "./assistant-fixture";

for (const locale of ["fr", "en"])
  for (const theme of ["light", "dark", "system"])
    for (const width of [320, 1440])
      test(`Wealth Life AI details ${locale}/${theme}/${width}`, async ({
        page,
      }) => {
        const data = await fixture(page);
        data.session.locale = locale;
        data.session.theme = theme;
        await page.route("**/api/v1/applications", (route) =>
          route.fulfill({
            json: [
              {
                id: "wealth",
                name: locale === "fr" ? "Patrimoine" : "Wealth",
                description: "",
                path: "/wealth",
                icon: "wallet",
                enabled: true,
                updated_at: null,
              },
              {
                id: "life_ai",
                name: "Life AI",
                description: "",
                path: "/ai",
                icon: "sparkles",
                enabled: true,
                updated_at: null,
              },
            ],
          }),
        );
        data.seed(
          "conversation-1",
          [
            {
              id: "wealth-read",
              application_id: "wealth",
              kind: "get_report",
              schema_version: 1,
              phase: "result",
              data: {
                title: "Relevé fictif",
                read_only: true,
                entity: {
                  net_cents: -12345,
                  as_of: "2024-01-31",
                  note: "Mon contexte privé. ".repeat(100) + "FIN DU RELEVÉ",
                  entries: Array.from({ length: 12 }, (_, i) => ({
                    name: `Compte personnel ${i + 1}`,
                    kind: "account",
                    category: "cash",
                    balance_cents: 0,
                    schedule: {
                      annual_rate_bps: 125,
                      first_payment_on: "2024-02-29",
                      payment_cents: 1,
                    },
                  })),
                },
              },
            },
          ],
          ["wealth-read"],
        );
        await page.setViewportSize({ width, height: 1000 });
        await page.emulateMedia({
          colorScheme: "dark",
          reducedMotion: "reduce",
        });
        await page.goto("/ai?conversation=conversation-1");
        const toggle = page.locator(".assistant-snippet-details > summary");
        await toggle.focus();
        await page.keyboard.press("Enter");
        const details = page.locator(".assistant-snippet-details-body");
        await expect(details).toContainText("FIN DU RELEVÉ");
        await expect(details).toContainText("Compte personnel 12");
        await expect(details).toContainText(
          locale === "fr" ? "Liquidités" : "Cash",
        );
        await expect(details).toContainText(locale === "fr" ? "1,25" : "1.25");
        await expect(details).toContainText(locale === "fr" ? "0,01" : "0.01");
        await expect(details).not.toContainText("annual rate bps");
        const expand = page.locator(".assistant-card-expand");
        await expect(expand).toBeVisible();
        await expand.click();
        await expect(page.locator(".assistant-snippet-body")).toHaveClass(
          /is-expanded/,
        );
        expect(
          await details.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.reload();
        await toggle.click();
        await expect(details).toContainText("Compte personnel 12");
        expect(data.requests.filter((r) => r.method !== "GET")).toHaveLength(0);
      });
