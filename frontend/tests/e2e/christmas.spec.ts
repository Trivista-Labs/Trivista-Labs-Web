import { gzipSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CHRISTMAS_THEME } from "../../src/christmas/theme";
import { stubDmcaBadge } from "./outside-services";

// The Christmas theme (src/christmas/theme.ts). The tests set the visitor's clock themselves, so
// they mean the same on any day of the year.
const CHRISTMAS = new Date(2026, 11, 20, 12);
const NEXT_CHRISTMAS = new Date(2027, 11, 20, 12);

test.skip(!CHRISTMAS_THEME, "The Christmas theme is switched off in src/christmas/theme.ts");
test.use({ reducedMotion: "no-preference" });

test.beforeEach(async ({ page }) => {
  await page.route("https://trivista-labs-api.onrender.com/**", (route) =>
    route.fulfill({ status: 200, json: { status: "ok" } })
  );
  await stubDmcaBadge(page);
});

async function open(page: Page, path = "/", date = CHRISTMAS) {
  await page.clock.setFixedTime(date);
  await page.goto(path);
}

const html = (page: Page) => page.locator("html");
const greeting = (page: Page) => page.locator("#christmas-greeting");

test.describe("the dates", () => {
  for (const [name, date, year] of [
    ["30 November 2026, its last minute", new Date(2026, 10, 30, 23, 59), null],
    ["1 December 2026, its first minute", new Date(2026, 11, 1, 0, 1), "2027"],
    ["New Year's Day 2027", new Date(2027, 0, 1, 12), "2027"],
    ["6 January 2027, its last minute", new Date(2027, 0, 6, 23, 59), "2027"],
    ["7 January 2027, its first minute", new Date(2027, 0, 7, 0, 1), null],
    ["25 December 2027", new Date(2027, 11, 25, 12), "2028"],
  ] as const) {
    test(`${name}: ${year ? "on" : "off"}`, async ({ page }) => {
      await open(page, "/privacy/", date);
      if (year) {
        await expect(html(page)).toHaveAttribute("data-christmas", year);
        await expect(greeting(page)).toContainText(`into ${year}`);
        await expect(page.locator(".christmas-icicles")).toBeVisible();
      } else {
        await expect(html(page)).not.toHaveAttribute("data-christmas", /.*/);
        await expect(greeting(page)).toBeHidden();
        await expect(page.locator(".christmas-icicles")).toBeHidden();
      }
    });
  }
});

test("out of season nothing shows, and no decoration is downloaded", async ({ page }) => {
  const images: string[] = [];
  page.on("request", (request) => {
    if (/(santa|tree|gifts|sprig|hat|bauble|snow-|lights-|icicles|pines|drift|sleigh)/.test(request.url())) images.push(request.url());
  });
  await open(page, "/", new Date(2026, 6, 1, 12));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState("networkidle");
  expect(images).toEqual([]);
  const visible = await page
    .locator("[class*=christmas]")
    .evaluateAll((elements) => elements.filter((element) => element.getClientRects().length > 0).length);
  expect(visible).toBe(0);
  expect(await page.locator(".hero").evaluate((element) => getComputedStyle(element, "::after").content)).toBe("none");
});

test("the greeting can be dismissed for the season, and the theme stays", async ({ page }) => {
  await open(page);
  await expect(greeting(page)).toBeVisible();
  await expect(greeting(page)).toContainText("Season’s Greetings from Trivista Labs");
  await page.getByRole("button", { name: "Dismiss the season's greeting" }).click();
  await expect(greeting(page)).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-christmas", "2027");

  await page.goto("/work/");
  await expect(greeting(page)).toBeHidden();
  await expect(page.locator(".christmas-icicles")).toBeVisible();

  // A new season greets everyone again.
  await open(page, "/work/", NEXT_CHRISTMAS);
  await expect(greeting(page)).toBeVisible();
});

test("the skip link still comes first, before the greeting's button", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Dismiss the season's greeting" })).toBeFocused();
});

test("the theme starts before the first paint, without moving the page", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { shifts: number }).shifts = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!entry.hadRecentInput) (window as unknown as { shifts: number }).shifts += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await open(page, "/", CHRISTMAS);
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => (window as unknown as { shifts: number }).shifts)).toBeLessThan(0.02);
});

test("decorations are hidden from assistive technology and never take a click", async ({ page }) => {
  for (const path of ["/", "/work/", "/contact/"]) {
    await open(page, path);
    const wrong = await page.locator(".christmas-decor, .christmas-snow").evaluateAll((elements) =>
      elements
        .filter((element) => element.getAttribute("aria-hidden") !== "true" || getComputedStyle(element).pointerEvents !== "none")
        .map((element) => element.className)
    );
    expect(wrong, path).toEqual([]);
  }
});

for (const width of [375, 768, 1440]) {
  test(`at ${width}px the page never scrolls sideways, and every button and link can be reached`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    // The middle of each control belongs to the control, not to something laid over it.
    const covered = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("a.button, .link-arrow, .site-nav__link, .christmas-greeting button, .site-footer a")]
        .filter((element) => element.checkVisibility())
        .filter((element) => {
          element.scrollIntoView({ block: "center", behavior: "instant" });
          const box = element.getClientRects()[0];
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return !hit || !(element.contains(hit) || hit.contains(element));
        })
        .map((element) => element.textContent?.trim())
    );
    expect(covered).toEqual([]);
  });
}

test("the hero's call to action still works", async ({ page }) => {
  await open(page);
  await page.locator(".hero .button--primary").click();
  await expect(page).toHaveURL(/\/contact\/$/);
});

test("the phone menu opens over everything and reaches its last line", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page);
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.locator(".christmas-icicles")).toBeHidden();
  const meta = page.locator(".mobile-menu__meta");
  await meta.scrollIntoViewIfNeeded();
  const bottom = await meta.evaluate((element) => element.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(667);
});

test("photographs, screenshots and forms stand in front of the snow", async ({ page }) => {
  await open(page);
  const layer = (selector: string) =>
    page.locator(selector).first().evaluate((element) => Number(getComputedStyle(element).zIndex));
  const snow = await layer(".christmas-snow");
  for (const selector of [".work-card", ".tv-cut"]) expect(await layer(selector), selector).toBeGreaterThan(snow);
  expect(await layer("[data-site-header]")).toBeGreaterThan(snow);
  await page.goto("/contact/");
  expect(await layer(".tv-frame:has(form)")).toBeGreaterThan(snow);
});

test("the home page keeps its animations few, and only moves what the compositor can", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const running = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a instanceof CSSAnimation && a.animationName.startsWith("christmas"))
      .map((a) => ({
        name: (a as CSSAnimation).animationName,
        properties: (a.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame)),
      }))
  );
  expect(running.length).toBeGreaterThan(0);
  expect(running.length).toBeLessThanOrEqual(25);
  // The snow's one-off arrival is the exception: it also holds it hidden at first.
  const free = new Set(["christmas-arrive"]);
  const compositorOnly = new Set(["transform", "opacity", "offset", "computedOffset", "easing", "composite"]);
  for (const { name, properties } of running.filter((animation) => !free.has(animation.name))) {
    expect(properties.filter((property) => !compositorOnly.has(property)), name).toEqual([]);
  }
});

test("a device too slow for the 3D drawing gets still decorations, without snow or sleigh", async ({ page }) => {
  // As in site.spec.ts: the clock moves 20 ms on every reading, so the drawing judges the device slow.
  await page.addInitScript(() => {
    const now = performance.now.bind(performance);
    let skew = 0;
    performance.now = () => now() + (skew += 20);
  });
  await open(page);
  await expect(page.locator(".system")).toHaveAttribute("data-scene-motion", "paused", { timeout: 20_000 });
  await expect(page.locator(".christmas-snow")).toBeHidden();
  await expect(page.locator(".christmas-sleigh")).toBeHidden();
  await expect(page.locator(".christmas-lights")).toBeVisible();
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the decorations stay and nothing moves", async ({ page }) => {
    await open(page);
    await expect(page.locator(".christmas-snow")).toBeHidden();
    await expect(page.locator(".christmas-sleigh")).toBeHidden();
    await expect(page.locator(".christmas-lights")).toBeVisible();
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running" && a instanceof CSSAnimation && a.animationName.startsWith("christmas"))
        .map((a) => (a as CSSAnimation).animationName)
    );
    expect(moving).toEqual([]);
  });
});

for (const path of ["/", "/work/", "/contact/", "/privacy/"]) {
  test(`${path} has no accessibility problems in season`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, path);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
  });
}

test("no page reports an error in season", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  for (const path of ["/", "/work/", "/capabilities/", "/company/", "/careers/", "/contact/", "/privacy/", "/terms/"]) {
    await open(page, path);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState("networkidle");
  }
  expect(problems).toEqual([]);
});

test("the home page stays under 10 KB of compressed JavaScript, counting the theme's inline script", async ({
  page,
  baseURL,
}) => {
  const bodies: Promise<Buffer>[] = [];
  page.on("response", (response) => {
    const ours = new URL(response.url()).origin === new URL(baseURL ?? "").origin;
    if (ours && response.request().resourceType() === "script") bodies.push(response.body());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  const inline = await page.locator("script:not([src]):not([type='application/ld+json'])").allTextContents();
  const files = await Promise.all(bodies);
  const compressed = [...files, ...inline.map((text) => Buffer.from(text))].reduce(
    (total, body) => total + gzipSync(body).length,
    0
  );
  expect(compressed).toBeLessThan(10 * 1024);
});
