// Shared by the scripts that draw the Christmas theme's SVG files.
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ASSETS = path.join(root, "src/christmas/assets");
export const STYLES = path.join(root, "src/christmas/styles");

/** A small seeded random number generator (mulberry32), so a drawing is the same on every run. */
export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (rand, [low, high]) => low + rand() * (high - low);
export const fixed = (value, digits = 1) => Number(value.toFixed(digits));

export const svg = (width, height, body, attributes = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"${attributes}>${body}</svg>\n`;

/**
 * A six-armed snow crystal as path data, centred on 0,0. Every branch leaves its arm at 60 degrees,
 * the angle of the Trivista mark. `barbs` are pairs of branches, as [distance, length] along the arm.
 */
export function crystal(radius, barbs) {
  const at = (angle, distance) => [Math.cos(angle) * distance, Math.sin(angle) * distance];
  const parts = [];
  for (let arm = 0; arm < 6; arm += 1) {
    const angle = (arm * Math.PI) / 3 + Math.PI / 6;
    const [tipX, tipY] = at(angle, radius);
    parts.push(`M0 0L${fixed(tipX, 2)} ${fixed(tipY, 2)}`);
    for (const [distance, length] of barbs) {
      const [x, y] = at(angle, distance * radius);
      const [leftX, leftY] = at(angle - Math.PI / 3, length * radius);
      const [rightX, rightY] = at(angle + Math.PI / 3, length * radius);
      parts.push(`M${fixed(x + leftX, 2)} ${fixed(y + leftY, 2)}L${fixed(x, 2)} ${fixed(y, 2)}L${fixed(x + rightX, 2)} ${fixed(y + rightY, 2)}`);
    }
  }
  return parts.join("");
}
