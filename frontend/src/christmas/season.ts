import type { MonthDay } from "./theme";

// Days in each month, February in a leap year: a season may start or end on 29 February.
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Reads "MM-DD" as a number that sorts by date: "12-01" is 1201, "01-06" is 106. */
export function monthDayNumber(value: MonthDay): number {
  const match = /^(\d{2})-(\d{2})$/.exec(value);
  const month = Number(match?.[1]);
  const date = Number(match?.[2]);
  if (!match || month < 1 || month > 12 || date < 1 || date > DAYS_IN_MONTH[month - 1]) {
    throw new Error(`Christmas season: "${value}" is not a day of the year written as MM-DD.`);
  }
  return month * 100 + date;
}

// The two functions below are sent to the browser as source text (see startScript), so each must
// stand alone: no imports, and no names from outside it. They count towards the home page's 10 KB
// JavaScript budget, so they stay small.

/**
 * The new year a season leads into, or 0 when the date is out of season. `from` and `until` are
 * month-day numbers, both included; when `from` is the later of the two, the season crosses the
 * new year. December 2026 and early January 2027 both give 2027.
 */
export function seasonYear(from: number, until: number, date: Date): number {
  const today = (date.getMonth() + 1) * 100 + date.getDate();
  const started = today >= from;
  const inSeason = from > until ? started || today <= until : started && today <= until;
  return inSeason ? date.getFullYear() + Number(started) : 0;
}

/**
 * Turns the theme on for a season by putting its year on <html>, which every style is keyed on,
 * and shows the greeting unless this browser has already dismissed it this season. A browser that
 * blocks storage throws when it is read: the greeting then stays up, and can still be closed.
 */
export function startChristmas(year: number, page: Document, store: () => Storage): void {
  const greeting = page.getElementById("christmas-greeting");
  if (!year || !greeting) return;
  const key = "christmas-greeting-dismissed";
  const value = String(year);
  page.documentElement.dataset.christmas = value;
  greeting.querySelector("b")!.textContent = value;
  greeting.querySelector("button")!.onclick = () => {
    greeting.hidden = true;
    store().setItem(key, value);
  };
  try {
    greeting.hidden = store().getItem(key) === value;
  } catch {
    greeting.hidden = false;
  }
}

/** The inline script that starts the theme. It runs before the page is first painted. */
export function startScript(from: number, until: number): string {
  return `(${startChristmas})((${seasonYear})(${from},${until},new Date()),document,()=>localStorage)`;
}
