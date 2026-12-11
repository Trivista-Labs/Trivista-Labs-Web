#!/usr/bin/env node
// Draws the Christmas theme's flat artwork as small SVG files: icicles, strings of lights, snow
// caps, the footer's snowbank and pines, the sleigh, and the snowflake beside section labels.
// The solid objects (Santa, the tree, gifts and baubles) are rendered in 3D: see render.py.
// Deterministic: the same seeds always draw the same thing.
//   npm run christmas
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { ASSETS, between, crystal, fixed, random, svg } from "./lib.mjs";

const RED = "#d62839";
const GOLD = "#f4c95d";
const TEAL = "#00d1b2";
const WARM = "#ffdc9a";

// ---------- Icicles ----------

/** Slender, uneven icicles in loose groups, hanging from the top edge. Tiles sideways. */
function icicles() {
  const [width, height] = [620, 26];
  const rand = random(12);
  const shapes = [];
  const glints = [];
  for (let x = 3; x < width - 8; ) {
    const long = rand() < 0.28;
    const w = between(rand, long ? [5, 7.5] : [3.4, 5.6]);
    const h = between(rand, long ? [15, 25] : [5, 13]);
    const lean = between(rand, [-0.6, 0.6]);
    const middle = x + w / 2;
    shapes.push(
      `M${fixed(x - 1.5)} 0C${fixed(x + w * 0.2)} ${fixed(h * 0.2)} ${fixed(middle - 0.8)} ${fixed(h * 0.55)} ${fixed(middle + lean)} ${fixed(h)}` +
        `C${fixed(middle + 1)} ${fixed(h * 0.5)} ${fixed(x + w * 0.85)} ${fixed(h * 0.2)} ${fixed(x + w + 1.5)} 0Z`
    );
    if (h > 9) glints.push(`M${fixed(x + w * 0.42)} 1.5L${fixed(middle + lean * 0.6)} ${fixed(h * 0.72)}`);
    x += w + (rand() < 0.16 ? between(rand, [12, 34]) : between(rand, [0.5, 5]));
  }
  return svg(
    width,
    height,
    `<defs><linearGradient id="i" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop stop-color="#f3fbff" stop-opacity=".95"/>` +
      `<stop offset=".5" stop-color="#a6d3e3" stop-opacity=".9"/><stop offset="1" stop-color="#7db6cc" stop-opacity=".8"/></linearGradient></defs>` +
      `<path d="${shapes.join("")}" fill="url(#i)" stroke="#5f9db6" stroke-opacity=".6" stroke-width=".5"/>` +
      `<path d="${glints.join("")}" stroke="#fff" stroke-width=".8" stroke-linecap="round" fill="none"/>`
  );
}

// ---------- Strings of lights ----------

const BULBS = [
  { name: "teal", glass: TEAL, dim: "#0a9c88" },
  { name: "gold", glass: GOLD, dim: "#cf9f35" },
  { name: "red", glass: RED, dim: "#b3202f" },
  { name: "warm", glass: WARM, dim: "#d3a75c" },
];

/** A wire hung between points: each span sags in the middle. Returns its path and evenly spaced sockets. */
function wire(spans, spacing) {
  const points = [];
  for (const { from, to, sag } of spans) {
    for (let i = 0; i <= 60; i += 1) {
      const t = i / 60;
      points.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + sag * 4 * t * (1 - t)]);
    }
  }
  const sockets = [];
  let travelled = spacing / 2;
  for (let i = 1; i < points.length; i += 1) {
    const [[x1, y1], [x2, y2]] = [points[i - 1], points[i]];
    const length = Math.hypot(x2 - x1, y2 - y1);
    travelled += length;
    if (travelled < spacing) continue;
    travelled -= spacing;
    const back = length === 0 ? 0 : travelled / length;
    sockets.push([x2 - (x2 - x1) * back, y2 - (y2 - y1) * back]);
  }
  return { d: `M${points.map(([x, y]) => `${fixed(x)} ${fixed(y)}`).join("L")}`, sockets };
}

/** A string of lights as five drawings: the wire with its unlit bulbs, and the glow of each colour. */
function lights(name, width, height, spans, spacing) {
  const rand = random(width);
  const { d, sockets } = wire(spans, spacing);
  const bulbs = sockets.map(([x, y], i) => ({ x: fixed(x), y: fixed(y), tilt: Math.round(between(rand, [-16, 16])), kind: BULBS[i % BULBS.length] }));
  const unlit = bulbs
    .map(
      ({ x, y, tilt, kind }) =>
        `<g transform="translate(${x} ${y})rotate(${tilt})"><path d="M-1.5 -.6h3v3.4h-3z" fill="#26423a"/>` +
        `<path d="M0 2.4C2.9 3.6 3.2 7 0 11.4C-3.2 7 -2.9 3.6 0 2.4Z" fill="${kind.dim}"/></g>`
    )
    .join("");
  const files = {
    [`lights-${name}.svg`]: svg(width, height, `<path d="${d}" fill="none" stroke="#2b4a41" stroke-width="1.1"/>${unlit}`),
  };
  for (const kind of BULBS) {
    const glow = bulbs
      .filter((bulb) => bulb.kind === kind)
      .map(
        ({ x, y, tilt }) =>
          `<g transform="translate(${x} ${y})rotate(${tilt})"><circle cy="6.6" r="11" fill="url(#g)"/>` +
          `<path d="M0 2.4C2.9 3.6 3.2 7 0 11.4C-3.2 7 -2.9 3.6 0 2.4Z" fill="${kind.glass}"/><ellipse cx="-.5" cy="6" rx="1.1" ry="2" fill="#fff" opacity=".85"/></g>`
      )
      .join("");
    files[`lights-${name}-${kind.name}.svg`] = svg(
      width,
      height,
      `<defs><radialGradient id="g"><stop stop-color="${kind.glass}" stop-opacity=".6"/><stop offset=".45" stop-color="${kind.glass}" stop-opacity=".2"/>` +
        `<stop offset="1" stop-color="${kind.glass}" stop-opacity="0"/></radialGradient></defs>${glow}`
    );
  }
  return files;
}

// ---------- Snow resting on edges ----------

/**
 * Snow lying along the top of buttons and cards, drawn for `border-image`: the first and last 44
 * pixels are the ends, clear of the 60-degree cuts, and the middle repeats.
 */
function snowCap() {
  const [width, height, end] = [308, 16, 44];
  const rand = random(8);
  const top = [];
  for (let x = end; x < width - end; x += 22) top.push([x, x === end ? 6 : between(rand, [2.5, 8])]);
  // The middle starts and ends at the same height, so it repeats without a step.
  const points = [[8, height], [16, 12], [28, 7.5], ...top, [width - end, 6], [width - 36, 7.5], [width - 30, 11], [width - 26, height]];
  let d = `M${points[0].join(" ")}`;
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    const middle = fixed((x1 + x2) / 2);
    d += `C${middle} ${fixed(y1)} ${middle} ${fixed(y2)} ${x2} ${fixed(y2)}`;
  }
  return svg(
    width,
    height,
    `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#eff7fa"/><stop offset="1" stop-color="#c3d9e3"/></linearGradient></defs>` +
      `<path d="${d}Z" fill="url(#s)"/><path d="${d}" fill="none" stroke="#a9c6d4" stroke-opacity=".75" stroke-width=".8"/>`
  );
}

const sparkle = () =>
  svg(24, 24, `<path d="M12 1C12.6 8.6 15.4 11.4 23 12C15.4 12.6 12.6 15.4 12 23C11.4 15.4 8.6 12.6 1 12C8.6 11.4 11.4 8.6 12 1Z" fill="#fff"/>`);

const snowflake = () =>
  svg(
    24,
    24,
    `<path transform="translate(12 12)" d="${crystal(10.5, [[0.42, 0.24], [0.7, 0.2]])}" fill="none" stroke="#00a58c" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`
  );

// ---------- The footer's winter ground ----------

/** A pine silhouette: ragged tiers that lengthen downwards, with snow on their upper edges. */
function pine(rand, x, base, height, shade) {
  const tiers = Math.round(height / 13) + 2;
  const half = height * 0.25;
  const branches = [];
  const snow = [];
  for (let i = tiers - 1; i >= 0; i -= 1) {
    const t = (i + 1) / tiers;
    const top = base - height + (height * 0.86 * i) / tiers;
    const bottom = top + (height / tiers) * 1.75;
    const reach = half * t ** 0.85 + 2;
    const edge = [];
    const teeth = 5 + i;
    for (let k = 0; k <= teeth; k += 1) {
      const u = (k / teeth) * 2 - 1;
      const droop = bottom - Math.abs(u) ** 1.6 * 1.5 + (k % 2 ? -height * 0.035 : 0) + between(rand, [-1, 1]);
      edge.push(`${fixed(x + u * reach * between(rand, [0.93, 1.06]))} ${fixed(droop)}`);
    }
    branches.push(`M${fixed(x)} ${fixed(top)}L${edge.join("L")}Z`);
    const side = i % 2 ? 1 : -1;
    snow.push(
      `M${fixed(x + side * reach * 0.12)} ${fixed(top + (bottom - top) * 0.3)}Q${fixed(x + side * reach * 0.5)} ${fixed(top + (bottom - top) * 0.52)} ${fixed(x + side * reach * 0.86)} ${fixed(bottom - 2.4)}`
    );
  }
  return (
    `<path d="M${fixed(x - 1.6)} ${base}h3.2v-${fixed(height * 0.2)}h-3.2z" fill="#2a211b"/>` +
    `<path d="${branches.join("")}" fill="${shade}"/>` +
    `<path d="${snow.join("")}" fill="none" stroke="#eef7fa" stroke-width="${fixed(1.1 + height / 70)}" stroke-linecap="round" stroke-opacity=".92"/>`
  );
}

/** A small stand of pines, with a few warm and teal lights among them. */
function pines(seed, width, height, trees) {
  const rand = random(seed);
  const shades = ["#2b5d4b", "#1f4b3c", "#173d31"];
  const drawn = trees.map(([x, size, depth]) => pine(rand, x, height, size, shades[depth]));
  const bulbs = trees.flatMap(([x, size, depth]) =>
    depth === 2
      ? [0.3, 0.48, 0.66, 0.8].map((t, i) => {
          const cx = fixed(x + (i % 2 ? 1 : -1) * size * 0.25 * t * between(rand, [0.2, 0.7]));
          const cy = fixed(height - size + size * 0.92 * t);
          const colour = [GOLD, TEAL, RED, WARM][i];
          return `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${colour}" opacity=".28"/><circle cx="${cx}" cy="${cy}" r="1.5" fill="${colour}"/>`;
        })
      : []
  );
  return svg(width, height, drawn.join("") + bulbs.join(""));
}

/** A drift of snow from edge to edge. It may be stretched sideways, so it holds no detail. */
function drift(points, height, top, bottom) {
  const width = 1600;
  let d = `M0 ${points[0][1]}`;
  for (let i = 1; i < points.length; i += 1) {
    const middle = (points[i - 1][0] + points[i][0]) / 2;
    d += `C${middle} ${points[i - 1][1]} ${middle} ${points[i][1]} ${points[i].join(" ")}`;
  }
  return svg(
    width,
    height,
    `<defs><linearGradient id="d" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".5" stop-color="${bottom}"/><stop offset="1" stop-color="${bottom}" stop-opacity="0"/></linearGradient></defs>` +
      `<path d="${d}V${height}H0Z" fill="url(#d)"/>`,
    ' preserveAspectRatio="none"'
  );
}

// ---------- Santa's sleigh ----------

/** A reindeer in mid-leap, about 34 wide, facing right, its body at 0,0. `kick` varies the stride. */
function reindeer(x, y, kick) {
  const legs = [
    `M8 2Q13 ${4 - kick} 17 ${1 - kick}L20 ${4 - kick}`,
    `M7 2Q11 ${6 + kick} 15 ${6 + kick}L17 ${9 + kick}`,
    `M-8 1Q-13 ${6 - kick} -17 ${5 - kick}L-20 ${8 - kick}`,
    `M-7 2Q-10 ${8 + kick} -15 ${8 + kick}L-18 ${11 + kick}`,
  ];
  return (
    `<g transform="translate(${x} ${y})"><path d="M-9.5 -2.6C-5 -4.6 4 -4.4 8 -3.6C10.4 -5.6 11.4 -8.4 12.6 -10.6C13 -12 14.4 -12.8 15.8 -12.2C17.4 -11.6 19.4 -10.2 20.4 -9C20.8 -8 19.8 -7.2 18.6 -7.4L15.6 -7.8C14.4 -4.6 12.6 -.4 10.2 2.2C6 4 -5 3.6 -9 2.6C-11 1.8 -11 -1.6 -9.5 -2.6Z"/>` +
    `<path d="M-10 -2.4L-12.6 -4.4L-11.6 -1Z"/>` +
    `<path d="${legs.join("")}" fill="none" stroke-width="1.7"/>` +
    `<path d="M13.6 -12C12.6 -15 10 -16.4 8.6 -19.6M11.8 -15.4L8 -15.4M14.8 -12.2C15.4 -15.2 14 -17.4 14.6 -20.6M14.7 -16.2L17.4 -18.2" fill="none" stroke-width="1"/></g>`
  );
}

function sleigh() {
  const [width, height] = [250, 78];
  const deer = [reindeer(218, 27, 1.5), reindeer(176, 33, -1), reindeer(134, 39, 1)];
  const harness = "M234 24Q200 26 188 31Q160 34 146 37Q118 42 92 45M228 27Q186 37 150 42Q116 48 88 50";
  const body =
    // The sleigh: a high curled back, a deep body and a swept front.
    `<path d="M22 34C18 30 12 31 12 35C12 38 16 39 17 36.6C21 41 22 50 30 55C40 60 66 60 78 56C86 53 90 46 91 39C92 35 97 34 98 37C99 40 95 41 94.6 39C93 47 91 54 84 59C72 66 38 66 28 60C18 54 20 42 22 34Z"/>` +
    `<path d="M22 40C26 50 34 55 50 56H74C82 54 88 48 89 42C80 46 66 47 58 46C44 45 32 44 22 40Z"/>` +
    // Runners.
    `<path d="M20 71H88Q99 71 102 62M34 62L32 71M74 62L78 71" fill="none" stroke-width="2"/>` +
    // The sack behind, and Santa in front, one arm raised.
    `<path d="M26 44C22 30 30 20 40 21C43 17 48 18 46 22C54 24 55 36 52 45Z"/>` +
    `<path d="M54 47C52 36 56 29 63 28C70 27 77 32 78 46C70 49 60 49 54 47Z"/>` +
    `<path d="M74 34Q82 33 88 29" fill="none" stroke-width="4.4"/>` +
    `<path d="M57 25C56 19 60 16.6 64.6 17C70 17.4 71.6 21 70.8 25C70.6 30 67 33.4 63.6 33C60 32.6 57.6 29.6 57 25Z"/>` +
    `<path d="M56.6 20.4C57 13.4 62 10.4 66 11.4C60 12 53 12.6 49.6 18.4C47.6 20.4 45.6 18 47.6 16.4C51.6 9.4 60 6.4 67 9.6C71.4 12 72 16.6 71.6 20.6Z"/>`;
  return svg(
    width,
    height,
    `<g fill="#1d3a36" stroke="#1d3a36" stroke-width="0" stroke-linecap="round" stroke-linejoin="round">${body}${deer.join("")}` +
      `<path d="${harness}" fill="none" stroke-width=".8"/></g><circle cx="238.6" cy="18.6" r="1.7" fill="${RED}"/>`
  );
}

const files = {
  "icicles.svg": icicles(),
  // Along the header: two shallow swags that repeat. In the open corner of the hero: one deep swag.
  ...lights("row", 560, 62, [{ from: [0, 2], to: [300, 2], sag: 24 }, { from: [300, 2], to: [560, 2], sag: 17 }], 35),
  ...lights("swag", 470, 120, [{ from: [0, 2], to: [250, 2], sag: 62 }, { from: [250, 2], to: [470, 2], sag: 96 }], 36),
  "snow-cap.svg": snowCap(),
  "sparkle.svg": sparkle(),
  "snowflake.svg": snowflake(),
  "pines-left.svg": pines(5, 250, 120, [[40, 78, 0], [196, 64, 0], [150, 92, 1], [84, 116, 2]]),
  "pines-right.svg": pines(9, 210, 104, [[170, 70, 0], [34, 54, 0], [66, 84, 1], [124, 100, 2]]),
  "drift-back.svg": drift([[0, 46], [260, 20], [560, 52], [900, 24], [1240, 54], [1600, 30]], 110, "#e3eff4", "#d5e5ec"),
  "drift-front.svg": drift([[0, 26], [340, 54], [720, 26], [1080, 56], [1380, 34], [1600, 48]], 150, "#ffffff", "#f3f8fa"),
  "sleigh.svg": sleigh(),
};
for (const [file, content] of Object.entries(files)) await writeFile(path.join(ASSETS, file), content);
console.log(`Wrote ${Object.keys(files).length} drawings, ${fixed(Object.values(files).join("").length / 1024)} KB in all`);
