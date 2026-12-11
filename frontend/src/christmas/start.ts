import { createHash } from "node:crypto";
import { monthDayNumber, startScript } from "./season";
import { SEASON } from "./theme";

/** The inline script that starts the theme, for the dates set in theme.ts. */
export const script = startScript(monthDayNumber(SEASON.from), monthDayNumber(SEASON.until));

/** Its hash, which the content security policy needs: Astro adds only those of scripts it bundles. */
export const scriptHash = `sha256-${createHash("sha256").update(script).digest("base64")}` as const;
