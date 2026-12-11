#!/usr/bin/env node
// Draws the frost for the seasonal winter layer (src/styles/winter.css). Ice crystals grow on a
// hexagonal lattice, so every branch leaves its stem at 60 degrees: the same angle as the mark.
// The output is white on transparent and is used as a CSS mask, so each surface colours it.
// Deterministic: the same seed always draws the same frost. Run after changing the drawing:
//   npm run frost
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(root, "src/assets/winter");
const SIZE = 400;
const BRANCH_ANGLE = Math.PI / 3;
const STEM_STEP = 7;

/** A small seeded random number generator (mulberry32). */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value) => Math.round(value * 10) / 10;
const segment = (x, y, angle, length) => {
  const dx = Math.cos(angle) * length;
  const dy = Math.sin(angle) * length;
  return { d: `M${round(x)} ${round(y)}l${round(dx)} ${round(dy)}`, end: [x + dx, y + dy] };
};

/** Short ticks along a frond, at 60 degrees to it, on alternate sides. */
function ticks(rand, x, y, angle, length) {
  const parts = [];
  let side = rand() < 0.5 ? 1 : -1;
  for (let at = 3 + rand() * 2; at < length * 0.75; at += 3.5 + rand() * 2.5) {
    const start = [x + Math.cos(angle) * at, y + Math.sin(angle) * at];
    parts.push(segment(...start, angle + side * BRANCH_ANGLE, (length - at) * 0.32 + 0.8).d);
    side = -side;
  }
  return parts;
}

/**
 * One frost fern: a gently curving stem, feathered on both sides with fronds at ±60 degrees,
 * the longer fronds carrying ticks of their own. Returns path data per depth, so finer growth
 * can be drawn thinner. The stem is one polyline, which keeps the file small.
 */
function fern(rand, start, angle, length) {
  const depths = [[], [], []];
  let [x, y] = start;
  let heading = angle;
  const curl = (rand() - 0.5) * 0.05;
  const stem = [`M${round(x)} ${round(y)}`];
  for (let travelled = STEM_STEP; travelled <= length; travelled += STEM_STEP) {
    heading += curl + (rand() - 0.5) * 0.12;
    const dx = Math.cos(heading) * STEM_STEP;
    const dy = Math.sin(heading) * STEM_STEP;
    stem.push(`l${round(dx)} ${round(dy)}`);
    x += dx;
    y += dy;
    const left = 1 - travelled / length;
    if (left <= 0.06) continue;
    // A pair of fronds at each node, shortening towards the tip like a feather.
    for (const side of [1, -1]) {
      if (rand() < 0.18) continue;
      const frondLength = length * 0.3 * left * (0.5 + rand() * 0.7);
      const frondAngle = heading + side * BRANCH_ANGLE + (rand() - 0.5) * 0.12;
      depths[1].push(segment(x, y, frondAngle, frondLength).d);
      if (frondLength >= 12 && rand() < 0.55) depths[2].push(...ticks(rand, x, y, frondAngle, frondLength));
    }
  }
  depths[0].push(stem.join(""));
  return depths;
}

/** A tiny six-armed crystal: three strokes through one point, 60 degrees apart. */
function crystal(x, y, radius) {
  return [0, 1, 2]
    .map((i) => {
      const a = (i * Math.PI) / 3;
      const dx = round(Math.cos(a) * radius * 2);
      const dy = round(Math.sin(a) * radius * 2);
      return `M${round(x - dx / 2)} ${round(y - dy / 2)}l${dx} ${dy}`;
    })
    .join("");
}

/**
 * Frost creeping in from the top-left corner along both edges, as it forms on a window pane:
 * dense in the corner, thinning out along the edges, never reaching far into the middle.
 */
function frostSvg({ seed, ferns, reach, crystals, corner }) {
  const rand = random(seed);
  const depths = [[], [], []];
  for (let i = 0; i < ferns; i += 1) {
    const alongTop = i % 2 === 0;
    // Seeds crowd towards the corner.
    const along = SIZE * reach * rand() ** 1.7;
    const start = alongTop ? [along, rand() * 3] : [rand() * 3, along];
    const inward = alongTop ? Math.PI / 2 : 0;
    // Near the corner growth leans along the diagonal; further out it heads straight in.
    const lean = (Math.PI / 4 - inward) * (1 - along / (SIZE * reach)) * 0.7;
    const angle = inward + lean + (rand() - 0.5) * 0.7;
    const length = (1 - along / (SIZE * reach * 1.1)) ** 1.6 * (30 + rand() * 95);
    fern(rand, start, angle, length).forEach((parts, depth) => depths[depth].push(...parts));
  }
  const sparkle = [];
  for (let i = 0; i < crystals; i += 1) {
    const distance = SIZE * 0.5 * rand() ** 1.4;
    const a = rand() * (Math.PI / 2);
    sparkle.push(crystal(Math.cos(a) * distance + 4, Math.sin(a) * distance + 4, 1.2 + rand() * 2.2));
  }
  const strokes = [
    { width: 1.1, opacity: 0.85 },
    { width: 0.7, opacity: 0.6 },
    { width: 0.5, opacity: 0.45 },
  ];
  const paths = depths
    .map((parts, i) => `<path d="${parts.join("")}" stroke-width="${strokes[i].width}" stroke-opacity="${strokes[i].opacity}"/>`)
    .join("");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">`,
    // A thin film of frost in the corner, under the crystals.
    `<defs><radialGradient id="f" cx="0" cy="0" r="${SIZE * 0.62}" gradientUnits="userSpaceOnUse">`,
    `<stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity=".1"/>`,
    `<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`,
    // A CSS mask layer can't be rotated, so frost for the opposite corner is drawn turned round.
    `<g${corner === "bottom-right" ? ` transform="rotate(180 ${SIZE / 2} ${SIZE / 2})"` : ""}>`,
    `<rect width="${SIZE}" height="${SIZE}" fill="url(#f)"/>`,
    `<g fill="none" stroke="#fff" stroke-linecap="round">${paths}`,
    `<path d="${sparkle.join("")}" stroke-width=".7" stroke-opacity=".75"/></g></g></svg>`,
  ].join("");
}

const DRAWINGS = [
  { file: "frost-corner.svg", seed: 1201, ferns: 44, reach: 0.95, crystals: 22, corner: "top-left" },
  { file: "frost-corner-small.svg", seed: 105, ferns: 24, reach: 0.75, crystals: 12, corner: "bottom-right" },
];

await mkdir(OUT_DIR, { recursive: true });
for (const { file, ...options } of DRAWINGS) {
  const svg = frostSvg(options);
  await writeFile(path.join(OUT_DIR, file), `${svg}\n`);
  console.log(`${file}: ${(svg.length / 1024).toFixed(1)} KB`);
}
