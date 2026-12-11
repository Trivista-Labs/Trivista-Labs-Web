import { describe, expect, it, vi } from "vitest";
import { monthDayNumber, seasonYear, startChristmas, startScript } from "../../src/christmas/season";
import { SEASON } from "../../src/christmas/theme";

const from = monthDayNumber(SEASON.from);
const until = monthDayNumber(SEASON.until);
// Months in Date are counted from 0.
const day = (year: number, month: number, date: number, hour = 12) => new Date(year, month - 1, date, hour);

/** The parts of a page the start script touches, and a storage that remembers. */
function fakePage(stored: Record<string, string> = {}) {
  const year = { textContent: "" };
  const button: { onclick: null | (() => void) } = { onclick: null };
  const greeting = { hidden: true, querySelector: (selector: string) => (selector === "b" ? year : button) };
  const page = { documentElement: { dataset: {} as Record<string, string> }, getElementById: () => greeting };
  const storage = {
    getItem: (key: string) => stored[key] ?? null,
    setItem: vi.fn((key: string, value: string) => {
      stored[key] = value;
    }),
  };
  return { page: page as unknown as Document, storage: storage as unknown as Storage, greeting, year, button, stored };
}

describe("monthDayNumber", () => {
  it("reads MM-DD as a sortable number", () => {
    expect(monthDayNumber("12-01")).toBe(1201);
    expect(monthDayNumber("01-06")).toBe(106);
  });

  it("rejects days that do not exist", () => {
    expect(() => monthDayNumber("13-01")).toThrow(/13-01/);
    expect(() => monthDayNumber("02-30")).toThrow(/02-30/);
    expect(() => monthDayNumber("12-1" as "12-01")).toThrow();
  });
});

describe("the season", () => {
  it("runs from 1 December to 6 January", () => {
    expect([from, until]).toEqual([1201, 106]);
  });

  it.each([2026, 2027, 2031])("covers the winter of %i, both ends included, and leads into the next year", (year) => {
    expect(seasonYear(from, until, day(year, 11, 30, 23))).toBe(0);
    expect(seasonYear(from, until, day(year, 12, 1, 0))).toBe(year + 1);
    expect(seasonYear(from, until, day(year, 12, 25))).toBe(year + 1);
    expect(seasonYear(from, until, day(year, 12, 31, 23))).toBe(year + 1);
    expect(seasonYear(from, until, day(year + 1, 1, 1, 0))).toBe(year + 1);
    expect(seasonYear(from, until, day(year + 1, 1, 6, 23))).toBe(year + 1);
    expect(seasonYear(from, until, day(year + 1, 1, 7, 0))).toBe(0);
  });

  it("is off for the rest of the year", () => {
    for (let month = 2; month <= 11; month += 1) expect(seasonYear(from, until, day(2027, month, 15))).toBe(0);
  });

  it("also works within a single year", () => {
    expect(seasonYear(1210, 1226, day(2026, 12, 9))).toBe(0);
    expect(seasonYear(1210, 1226, day(2026, 12, 18))).toBe(2027);
    expect(seasonYear(1210, 1226, day(2026, 12, 27))).toBe(0);
  });
});

describe("startChristmas", () => {
  it("does nothing out of season", () => {
    const { page, storage, greeting } = fakePage();
    startChristmas(0, page, () => storage);
    expect(page.documentElement.dataset).toEqual({});
    expect(greeting.hidden).toBe(true);
  });

  it("starts the theme and shows the greeting with its year", () => {
    const { page, storage, greeting, year } = fakePage();
    startChristmas(2027, page, () => storage);
    expect(page.documentElement.dataset.christmas).toBe("2027");
    expect(year.textContent).toBe("2027");
    expect(greeting.hidden).toBe(false);
  });

  it("remembers a dismissal for that season only, and keeps the theme on", () => {
    const first = fakePage();
    startChristmas(2027, first.page, () => first.storage);
    first.button.onclick?.();
    expect(first.greeting.hidden).toBe(true);
    expect(first.page.documentElement.dataset.christmas).toBe("2027");

    const sameSeason = fakePage(first.stored);
    startChristmas(2027, sameSeason.page, () => sameSeason.storage);
    expect(sameSeason.greeting.hidden).toBe(true);
    expect(sameSeason.page.documentElement.dataset.christmas).toBe("2027");

    const nextSeason = fakePage(first.stored);
    startChristmas(2028, nextSeason.page, () => nextSeason.storage);
    expect(nextSeason.greeting.hidden).toBe(false);
  });

  it("still works in a browser that blocks storage", () => {
    const { page, greeting } = fakePage();
    startChristmas(2027, page, () => {
      throw new Error("Storage is blocked");
    });
    expect(page.documentElement.dataset.christmas).toBe("2027");
    expect(greeting.hidden).toBe(false);
  });
});

describe("startScript", () => {
  it("is self-contained: it runs as plain source text with nothing but the browser's own names", () => {
    const { page, storage, greeting } = fakePage();
    const script = startScript(101, 1231);
    new Function("document", "localStorage", script)(page, storage);
    expect(page.documentElement.dataset.christmas).toBe(String(new Date().getFullYear() + 1));
    expect(greeting.hidden).toBe(false);
  });
});
