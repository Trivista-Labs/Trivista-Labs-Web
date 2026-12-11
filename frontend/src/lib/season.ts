import type { MonthDay, WinterSeason } from "../data/season";

// Days in each month, February in a leap year: a season may start or end on 29 February.
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Reads "MM-DD" as a number that sorts by date: "12-01" is 1201, "01-05" is 105. */
export function monthDayNumber(value: MonthDay): number {
  const match = /^(\d{2})-(\d{2})$/.exec(value);
  const month = Number(match?.[1]);
  const date = Number(match?.[2]);
  if (!match || month < 1 || month > 12 || date < 1 || date > DAYS_IN_MONTH[month - 1]) {
    throw new Error(`Winter season: "${value}" is not a day of the year written as MM-DD.`);
  }
  return month * 100 + date;
}

/**
 * Whether a date falls within a season, both ends included. `from` and `until` are month-day
 * numbers; when `from` is later in the year than `until`, the season crosses the new year.
 * Runs in the browser, so it stays small.
 */
export function isInSeason(from: number, until: number, date: Date): boolean {
  const today = (date.getMonth() + 1) * 100 + date.getDate();
  return from <= until ? today >= from && today <= until : today >= from || today <= until;
}

export interface WinterLayer {
  /** Whether the layout renders the layer at all. */
  readonly render: boolean;
  /** Whether the visitor's clock decides if it shows, rather than the build. */
  readonly dated: boolean;
  /** Attributes for the <html> element, which winter.css keys every effect on. */
  readonly rootAttributes: Readonly<Record<string, string>>;
  /** Whether it renders the falling snow. */
  readonly snow: boolean;
}

/** What the layout renders for a winter season setting. */
export function winterLayer(season: WinterSeason): WinterLayer {
  if (!season.enabled) return { render: false, dated: false, rootAttributes: {}, snow: false };

  const frost: Record<string, string> = season.frostEffects ? { "data-winter-frost": "" } : {};
  const window = season.activeBetween;
  // With dates, the page carries the season and a small script switches the layer on in it.
  // Without, the layer is on from the first paint and needs no script.
  const timing: Record<string, string> = window
    ? {
        "data-winter-from": String(monthDayNumber(window.from)),
        "data-winter-until": String(monthDayNumber(window.until)),
        "data-winter-level": season.intensity,
      }
    : { "data-winter": season.intensity };

  return {
    render: true,
    dated: window !== null,
    rootAttributes: { ...timing, ...frost },
    snow: season.snowfall,
  };
}
