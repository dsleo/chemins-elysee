import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { existsSync, readdirSync, readFileSync } from "node:fs";
const prefix = process.env.TEST_BASE_PATH ?? "";
test("the compact poll legend reveals the remaining candidates", async ({ page }) => {
  await page.goto(`${prefix}/radar/`);
  const more = page.getByRole("button", { name: "Afficher plus de candidats" });
  await expect(more).toBeVisible();
  await more.click();
  await expect(
    page.getByRole("button", { name: "Afficher moins de candidats" }),
  ).toBeVisible();
  await expect(page.locator(".poll-event-marker").first()).toHaveAttribute(
    "href",
    /\/events\//,
  );
});
test("clicking a poll point opens its detail beside the point", async ({ page }) => {
  await page.goto(`${prefix}/radar/`);
  const point = page.locator(".poll-observation-hit").first();
  await point.click();
  const detail = page.locator(".poll-source-card");
  await expect(detail).toBeVisible();
  await expect(detail.locator("a")).toBeVisible();
  await expect(detail).toHaveAttribute("style", /left:.*top:/);
  await expect(detail).not.toHaveAttribute("style", /right:/);
});
test("archive search survives reload and provides recovery", async ({
  page,
}) => {
  await page.goto(`${prefix}/events/`);
  await page.getByRole("button", { name: "Rechercher une actualité" }).click();
  await page.getByRole("searchbox").fill("Péchier");
  await page.reload();
  await expect(page.getByRole("searchbox")).toHaveValue("Péchier");
  await page.getByRole("searchbox").fill("zzzz-no-matching-story");
  await expect(
    page.getByText("Aucune actualité ne correspond", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Réinitialiser la recherche" })
    .click();
  await expect(page.getByRole("searchbox")).toHaveValue("");
});
// ponytail: first built event page, so the check survives data pruning.
const anyEvent = readdirSync("out/events").find((id) => existsSync(`out/events/${id}/index.html`));
for (const theme of ["light", "dark"] as const) {
  for (const route of [
    "/",
    "/radar/",
    "/events/",
    `/events/${anyEvent}/`,
    "/candidates/",
    "/candidates/le-pen/",
    "/method/",
    "/about/",
    "/scenarios/",
    "/missing-page/",
  ]) {
    test(`${theme} mobile accessibility ${route}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.goto(prefix + route);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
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

test("the known source mismatches cannot reappear in published event pages", async ({
  page,
}) => {
  // Live data decides which events have a published page: only check the pinned ones that were built.
  const built = (id: string) => existsSync(`out/events/${id}/index.html`);
  if (built("google-28633")) {
    await page.goto(`${prefix}/events/google-28633/`);
    const sources = page.getByRole("region", { name: "Lire les sources" });
    await expect(sources).toContainText("Péchier");
    await expect(sources).not.toContainText("Loury");
    await expect(sources).not.toContainText("Bobigny");
  }
  if (built("google-26196")) {
    await page.goto(`${prefix}/events/google-26196/`);
    await expect(
      page.getByRole("region", { name: "Lire les sources" }),
    ).not.toContainText("Dijon");
  }
  await page.goto(`${prefix}/events/`);
  await page.getByRole("button", { name: "Rechercher une actualité" }).click();
  await page.getByRole("searchbox").fill("Volkswagen");
  await expect(
    page.getByText("Aucune actualité ne correspond", { exact: false }),
  ).toBeVisible();
  // Every built event page shows its simulated effect with an interval, and no retired alternative scenario.
  const pages = readdirSync("out/events").filter((id) => existsSync(`out/events/${id}/index.html`));
  expect(pages.length).toBeGreaterThan(0);
  for (const id of pages) {
    const html = readFileSync(`out/events/${id}/index.html`, "utf8").replaceAll("<!-- -->", ""); // React text-node separators
    expect(html, `${id} shows a simulated effect`).toContain("Intentions de vote qui bougent");
    expect(html, `${id} shows its interval`).toMatch(/\(entre [\d,]+ et [\d,]+\)/);
    expect(html, `${id} must not show the retired alternative scenario`).not.toContain("SCÉNARIO ALTERNATIF");
  }
});

test("recorded scenario exposes reach assumptions and labels simulated responses", async ({ page }) => {
  await page.goto(`${prefix}/scenarios/`);
  const reach = page.getByRole("group", { name: "Hypothèse de portée du scénario" });
  await expect(reach.getByRole("button", { name: /^50 %/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Réponses simulées par un modèle de langage.")).toBeVisible();
  const assumptions = page.getByLabel("Hypothèses et limites du scénario");
  await expect(assumptions).toContainText("graine 2027");
  await expect(assumptions).toContainText("coefficient supposé de 0,5");
  await expect(assumptions).toContainText("portée sélectionnée est de 50 %");
  await expect(assumptions).toContainText("ni un intervalle de confiance");
  const comparison = page.getByRole("region", { name: "Comparaison du parcours enregistré" });
  await expect(comparison.getByRole("columnheader", { name: "Plage des trois portées" })).toBeVisible();
  await expect(page.getByText(/ce n’est pas un intervalle de probabilité/)).toBeVisible();
  await expect(comparison.getByRole("row", { name: /Marine Le Pen/ })).toContainText("18,7 %");
  await expect(comparison.getByRole("cell", { name: "Indisponible" })).toHaveCount(0);
  await reach.getByRole("button", { name: /^0 %/ }).click();
  await expect(assumptions).toContainText("portée sélectionnée est de 0 %");
  await expect(page.getByText("Portée supposée nulle.")).toBeVisible();
  await page.getByRole("button", { name: /^Semaine 3,/ }).click();
  await expect(page.getByText("Aucune personne exposée").first()).toBeVisible();
  await reach.getByRole("button", { name: /^100 %/ }).click();
  await expect(page.getByText("Réponses simulées par un modèle de langage.")).toBeVisible();
  await expect(page.getByText("Réponse synthétique appliquée").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("scenario editor validates the matrix and replays its fixed path", async ({ page }) => {
  await page.goto(`${prefix}/scenarios/`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Rejouer le même chemin");
  await expect(page.getByRole("heading", { name: "Retrait d’Inès Laurent" })).toBeVisible();
  await page.getByLabel("Point de départ").selectOption("favorable");
  await page.getByRole("button", { name: "Appliquer au parcours" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Matrice appliquée à l’événement" })).toBeVisible();
  await page.getByLabel("Part transférée d’Inès Laurent vers Claire Martin").fill("20");
  await expect(page.getByRole("button", { name: "Appliquer au parcours" })).toBeDisabled();
  await expect(page.getByRole("alert").filter({ hasText: "totalise" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("every selectable chart line has meaningful light-theme contrast", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`${prefix}/radar/`);
  await page.getByRole("button", { name: "Afficher plus de candidats" }).click();
  const hiddenSeries = page.locator(".poll-series-key button[aria-pressed='false']");
  while (await hiddenSeries.count()) await hiddenSeries.first().click();
  const colors = await page.evaluate(() => ({
    background: getComputedStyle(document.querySelector(".radar-chart-panel")!)
      .backgroundColor,
    strokes: [...document.querySelectorAll('.poll-graphic svg path[stroke]')].map(
      (p) => getComputedStyle(p).stroke,
    ),
  }));
  const lum = (c: string) => {
    const rgb = c
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map(Number)
      .map((v) => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const bg = lum(colors.background);
  expect(colors.strokes.length).toBe(12);
  for (const color of colors.strokes) {
    const l = lum(color);
    expect(
      (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05),
    ).toBeGreaterThanOrEqual(3);
  }
});
