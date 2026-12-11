// The Christmas theme: everything about when and how it shows is set here.
//
// To switch it off, set CHRISTMAS_THEME to false and deploy. Nothing of it is then rendered, and
// the site is exactly as it is the rest of the year. Left on, it comes and goes by itself.

/** The master switch. False removes the whole theme from every page, whatever the date. */
export const CHRISTMAS_THEME: boolean = true;

/** A day of the year as "MM-DD", such as "12-01" for 1 December. */
export type MonthDay = `${number}-${number}`;

/**
 * The season, both days included, every year. Each visitor's own date decides, so the theme starts
 * and stops without a new deploy. It may cross the new year.
 */
export const SEASON: { readonly from: MonthDay; readonly until: MonthDay } = { from: "12-01", until: "01-06" };

/** The header in season: "dark" is frosted charcoal; "ivory" keeps the site's own light header. */
export const NAVBAR: "dark" | "ivory" = "dark";

/** The places on the site that can hold a decoration. Decoration.astro says what each one shows. */
export type Place =
  | "head"
  | "page-top"
  | "logo"
  | "navbar"
  | "hero"
  | "hero-text"
  | "page-hero"
  | "dark-panel"
  | "principles"
  | "closing"
  | "footer"
  | "footer-message"
  | "page-end";
