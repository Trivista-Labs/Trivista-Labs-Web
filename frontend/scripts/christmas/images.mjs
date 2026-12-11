#!/usr/bin/env node
// Prepares the 3D renders from render.py for the site: fades the shadows out before the picture
// ends, trims the empty space and saves each one at the largest size the site shows it (doubled
// for sharp screens). Astro makes the smaller AVIF and WebP files from these when it builds.
//   npm run christmas:images -- <folder with the rendered PNG files>
import { access } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ASSETS } from "./lib.mjs";

/** `shadow` marks the objects that stand on the ground; `width` is the saved width in pixels. */
const IMAGES = [
  { name: "tree", width: 760, shadow: true },
  { name: "gifts", width: 760, shadow: true },
  { name: "santa", width: 760, shadow: true },
  { name: "hat", width: 200 },
  { name: "sprig", width: 560 },
  { name: "bauble-teal", width: 180 },
  { name: "bauble-red", width: 180 },
  { name: "bauble-gold", width: 180 },
];
/** How much of the shadow is kept: the renders' own is heavier than the site's soft shadows. */
const SHADOW_STRENGTH = 0.62;
/** The band along the left, right and bottom edges where shadows fade to nothing, as a share of the width. */
const FADE = 0.22;
/** Shadow fainter than this (0-255) is dropped, or it shows as a pale box around the object. */
const FAINT = 9;

const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Lightens the cast shadow and fades it towards the edges, leaving the solid objects as they are. */
function softenShadow({ data, info }) {
  const { width, height, channels } = info;
  const pixels = Buffer.from(data);
  const band = width * FADE;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * channels;
      const alpha = pixels[i + 3];
      // The shadow is the only part that is both see-through and black.
      if (alpha === 0 || alpha > 235 || Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 40) continue;
      const edge = smooth((x - 2) / band) * smooth((width - x - 2) / band) * smooth((height - y - 2) / (band * 0.7));
      pixels[i + 3] = Math.max(0, Math.round(alpha * SHADOW_STRENGTH * edge) - FAINT);
    }
  }
  return sharp(pixels, { raw: { width, height, channels } });
}

const folder = process.argv[2];
if (!folder) throw new Error("Say which folder holds the renders: npm run christmas:images -- <folder>");

for (const { name, width, shadow } of IMAGES) {
  const source = path.join(folder, `${name}.png`);
  await access(source);
  const render = sharp(source).ensureAlpha();
  const picture = shadow ? softenShadow(await render.raw().toBuffer({ resolveWithObject: true })) : render;
  const trimmed = await picture.png().toBuffer();
  const { size, width: w, height: h } = await sharp(trimmed)
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 6 })
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 92, alphaQuality: 95, effort: 6 })
    .toFile(path.join(ASSETS, `${name}.webp`));
  console.log(`${name}.webp: ${w} x ${h}, ${Math.round(size / 1024)} KB`);
}
