// The seasonal winter layer: snowfall, frost and cold light over the normal site.
// Everything about it is set here. Turn it off with `enabled: false`: the layout then renders
// nothing of it, and the site is exactly as it is the rest of the year.

/** A day of the year as "MM-DD", such as "12-01" for 1 December. */
export type MonthDay = `${number}-${number}`;

export type WinterIntensity = "subtle" | "moderate";

export interface WinterSeason {
  /** The master switch. False removes the whole layer from every page. */
  readonly enabled: boolean;
  /**
   * Show the layer only between these days, inclusive, judged by each visitor's own clock, so it
   * switches itself on and off without a new deploy. The range may cross the new year.
   * Set to null to show it whenever `enabled` is true.
   */
  readonly activeBetween: { readonly from: MonthDay; readonly until: MonthDay } | null;
  /** Falling snow. Never shown to visitors who ask for reduced motion. */
  readonly snowfall: boolean;
  /** Frost on the dark panels' corners, icy hairlines and cold light in the page openings. */
  readonly frostEffects: boolean;
  /**
   * How much snow falls and how strongly the frost shows. "moderate" adds about half as many flakes
   * again (scripts/winter-snow.mjs) and strengthens the frost (src/styles/winter.css).
   */
  readonly intensity: WinterIntensity;
}

export const christmasTheme: WinterSeason = {
  enabled: true,
  activeBetween: { from: "12-01", until: "01-05" },
  snowfall: true,
  frostEffects: true,
  intensity: "subtle",
};
