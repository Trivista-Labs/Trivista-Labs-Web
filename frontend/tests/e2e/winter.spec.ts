import { gzipSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { christmasTheme } from "../../src/data/season";
import { stubDmcaBadge } from "./outside-services";

// The seasonal winter layer (src/data/season.ts). These tests follow its settings, so they still
// hold, or step aside, when the season is switched off or its dates change.
const season = christmasTheme;
const dated = season.activeBetween !== null;
// The first day of the configured season, and a day well outside it.
const [fromMonth, fromDay] = (season.activeBetween?.from ?? "12-01").split("-").map(Number);
const IN_SEASON = new Date(2026, fromMonth - 1, fromDay, 12);
const OFF_SEASON = new Date(2026, 6, 1, 12);

test.skip(!season.enabled, "The winter season is switched off in src/data/season.ts");
test.use({ reducedMotion: "no-preference" });

test.beforeEach(async ({ page }) => {
  await page.route("https://trivista-labs-api.onrender.com/**", (route) =>
    route.fulfill({ status: 200, json: { status: "ok" } })
  );
  await stubDmcaBadge(page);
});

async function openInSeason(page: Page, path = "/") {
  await page.clock.setFixedTime(IN_SEASON);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-winter", season.intensity);
}

const pseudoContent = (page: Page, selector: string, pseudo: "::before" | "::after") =>
  page.locator(selector).first().evaluate((element, which) => getComputedStyle(element, which).content, pseudo);

test("in season, snow falls behind the header and is hidden from assistive technology", async ({ page }) => {
  test.skip(!season.snowfall, "Snowfall is off");
  // A page without a 3D drawing: on one with a drawing, a slow machine is spared the snow (below).
  await openInSeason(page, "/privacy/");
  const snow = page.locator(".winter-snow");
  await expect(snow).toBeVisible();
  await expect(snow).toHaveAttribute("aria-hidden", "true");
  const style = await snow.evaluate((element) => {
    const s = getComputedStyle(element);
    return { position: s.position, pointerEvents: s.pointerEvents, zIndex: Number(s.zIndex) };
  });
  expect(style).toEqual({ position: "fixed", pointerEvents: "none", zIndex: 15 });
  const headerZ = await page.locator("[data-site-header]").evaluate((element) => Number(getComputedStyle(element).zIndex));
  expect(headerZ).toBeGreaterThan(style.zIndex);
  // The snow is a few sheets moved by the compositor, not many flakes or a script: so little that
  // the page has nothing to restyle as it falls, and the hero's 3D drawing keeps its frame budget.
  const animated = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === "running" && a instanceof CSSAnimation && a.effect instanceof KeyframeEffect)
      // The snowfall itself, not its one-off arrival.
      .filter((a) => a.effect?.getTiming().iterations === Infinity)
      .filter((a) => (a.effect as KeyframeEffect).target?.closest(".winter-snow"))
      .map((a) => ({
        name: (a as CSSAnimation).animationName,
        properties: (a.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame)),
      }))
  );
  expect(animated.length).toBeGreaterThan(0);
  expect(animated.length).toBeLessThanOrEqual(8);
  const compositorOnly = new Set(["transform", "opacity", "offset", "computedOffset", "easing", "composite"]);
  for (const { name, properties } of animated) {
    expect(properties.filter((property) => !compositorOnly.has(property)), name).toEqual([]);
  }
});

test("snow never takes a click: the hero's call to action still works", async ({ page }) => {
  await openInSeason(page);
  const cta = page.locator(".hero .button--primary");
  const box = await cta.boundingBox();
  if (!box) throw new Error("The hero call to action has no box");
  const hit = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href"),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  );
  expect(hit).toBe("/contact/");
  await cta.click();
  await expect(page).toHaveURL(/\/contact\/$/);
});

test("photographs, screenshots and forms stand in front of the snow", async ({ page }) => {
  await openInSeason(page);
  for (const selector of [".work-card", ".tv-cut"]) {
    const z = await page.locator(selector).first().evaluate((element) => Number(getComputedStyle(element).zIndex));
    expect(z, selector).toBeGreaterThan(15);
  }
  await page.goto("/contact/");
  const formZ = await page.locator(".tv-frame:has(form)").evaluate((element) => Number(getComputedStyle(element).zIndex));
  expect(formZ).toBeGreaterThan(15);
});

test("frost and cold light appear in season", async ({ page }) => {
  test.skip(!season.frostEffects, "Frost is off");
  await openInSeason(page);
  expect(await pseudoContent(page, ".hero", "::after")).toBe('""');
  expect(await pseudoContent(page, ".section--dark", "::after")).toBe('""');
  expect(await pseudoContent(page, ".site-footer", "::before")).toBe('""');
});

test("out of season, the site shows nothing of winter", async ({ page }) => {
  test.skip(!dated, "The season has no dates: it shows whenever it is enabled");
  await page.clock.setFixedTime(OFF_SEASON);
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveAttribute("data-winter", /.*/);
  await expect(page.locator(".winter-snow")).toBeHidden();
  expect(await pseudoContent(page, ".hero", "::after")).toBe("none");
  expect(await pseudoContent(page, ".section--dark", "::after")).toBe("none");
});

test("a device too slow for the 3D drawing is spared the snow too", async ({ page }) => {
  test.skip(!season.snowfall, "Snowfall is off");
  // As in site.spec.ts: the clock moves 20 ms on every reading, so the drawing judges the device slow.
  await page.addInitScript(() => {
    const now = performance.now.bind(performance);
    let skew = 0;
    performance.now = () => now() + (skew += 20);
  });
  await openInSeason(page);
  await expect(page.locator(".system")).toHaveAttribute("data-scene-motion", "paused");
  await expect(page.locator(".winter-snow")).toBeHidden();
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no snow falls, and only still details remain", async ({ page }) => {
    await openInSeason(page);
    await expect(page.locator(".winter-snow")).toBeHidden();
    if (season.frostEffects) expect(await pseudoContent(page, ".section--dark", "::after")).toBe('""');
  });
});

test("the falling snow adds no accessibility problems", async ({ page }) => {
  await openInSeason(page);
  const results = await new AxeBuilder({ page }).include(".winter-snow").analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test("the home page stays under 10 KB of compressed JavaScript, counting the season's inline script", async ({
  page,
  baseURL,
}) => {
  const bodies: Promise<Buffer>[] = [];
  page.on("response", (response) => {
    const ours = new URL(response.url()).origin === new URL(baseURL ?? "").origin;
    if (ours && response.request().resourceType() === "script") bodies.push(response.body());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  const inline = await page.locator("script[type=module]:not([src])").allTextContents();
  const files = await Promise.all(bodies);
  const compressed = [...files, ...inline.map((text) => Buffer.from(text))].reduce(
    (total, body) => total + gzipSync(body).length,
    0
  );
  expect(compressed).toBeLessThan(10 * 1024);
});
