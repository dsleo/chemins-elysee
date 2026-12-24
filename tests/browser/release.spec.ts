import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const prefix = process.env.TEST_BASE_PATH ?? "";
for (const theme of ["light", "dark"] as const) {
  for (const route of ["/", "/trajectoires/", "/methode/", "/about/", "/missing-page/"]) {
    test(`${theme} mobile accessibility ${route}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.goto(prefix + route);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await page.evaluate(() => document.querySelectorAll("details").forEach((item) => (item.open = true))); // folded text counts too
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
  }
}
