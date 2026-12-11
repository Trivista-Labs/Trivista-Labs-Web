import { describe, expect, it } from "vitest";
import type { WinterSeason } from "../../src/data/season";
import { isInSeason, monthDayNumber, winterLayer } from "../../src/lib/season";

const base: WinterSeason = {
  enabled: true,
  activeBetween: { from: "12-01", until: "01-05" },
  snowfall: true,
  frostEffects: true,
  intensity: "subtle",
};

// Months in Date are counted from 0.
const day = (month: number, date: number) => new Date(2026, month - 1, date, 12);

describe("monthDayNumber", () => {
  it("reads MM-DD as a sortable number", () => {
    expect(monthDayNumber("12-01")).toBe(1201);
    expect(monthDayNumber("01-05")).toBe(105);
  });

  it("rejects days that do not exist", () => {
    expect(() => monthDayNumber("13-01")).toThrow(/13-01/);
    expect(() => monthDayNumber("02-30")).toThrow(/02-30/);
    expect(() => monthDayNumber("12-1" as "12-01")).toThrow();
  });
});

describe("isInSeason", () => {
  it("covers a range that crosses the new year, both ends included", () => {
    expect(isInSeason(1201, 105, day(12, 1))).toBe(true);
    expect(isInSeason(1201, 105, day(12, 25))).toBe(true);
    expect(isInSeason(1201, 105, day(1, 1))).toBe(true);
    expect(isInSeason(1201, 105, day(1, 5))).toBe(true);
  });

  it("is off outside a range that crosses the new year", () => {
    expect(isInSeason(1201, 105, day(11, 30))).toBe(false);
    expect(isInSeason(1201, 105, day(1, 6))).toBe(false);
    expect(isInSeason(1201, 105, day(7, 15))).toBe(false);
  });

  it("covers a range within one year", () => {
    expect(isInSeason(1210, 1226, day(12, 9))).toBe(false);
    expect(isInSeason(1210, 1226, day(12, 18))).toBe(true);
    expect(isInSeason(1210, 1226, day(12, 27))).toBe(false);
  });
});

describe("winterLayer", () => {
  it("renders nothing when the season is switched off", () => {
    const layer = winterLayer({ ...base, enabled: false });
    expect(layer.render).toBe(false);
    expect(layer.rootAttributes).toEqual({});
    expect(layer.snow).toBe(false);
  });

  it("is switched on by the visitor's clock when it has dates", () => {
    const layer = winterLayer(base);
    expect(layer.render).toBe(true);
    expect(layer.dated).toBe(true);
    expect(layer.rootAttributes).toEqual({
      "data-winter-from": "1201",
      "data-winter-until": "105",
      "data-winter-level": "subtle",
      "data-winter-frost": "",
    });
  });

  it("is on from the first paint when it has no dates", () => {
    const layer = winterLayer({ ...base, activeBetween: null, intensity: "moderate" });
    expect(layer.dated).toBe(false);
    expect(layer.rootAttributes).toEqual({ "data-winter": "moderate", "data-winter-frost": "" });
  });

  it("leaves out the frost when frost is off", () => {
    const layer = winterLayer({ ...base, activeBetween: null, frostEffects: false });
    expect(layer.rootAttributes).toEqual({ "data-winter": "subtle" });
  });

  it("renders the snow only when snowfall is on", () => {
    expect(winterLayer(base).snow).toBe(true);
    expect(winterLayer({ ...base, snowfall: false }).snow).toBe(false);
  });

  it("refuses a date range that cannot be read", () => {
    expect(() => winterLayer({ ...base, activeBetween: { from: "12-41", until: "01-05" } })).toThrow(/12-41/);
  });
});
