// Redraws the pictures in this folder from site/dist, so run site/build.sh first. They're committed,
// so the site's build doesn't need a browser. Needs Playwright: `node site/preview/render.mjs`, or
// PLAYWRIGHT=/folder/that/has/it if it isn't installed here.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(process.env.PLAYWRIGHT ? `${process.env.PLAYWRIGHT}/` : import.meta.url)("playwright");
const site = new URL("../", import.meta.url);
const version = readdirSync(new URL("dist/", site)).find((name) => /^\d+$/.test(name));
const base64 = (path) => readFileSync(new URL(path, site)).toString("base64");
const font = (weight, name) => `@font-face { font-family: OpenMono; font-weight: ${weight}; src: url(data:font/woff2;base64,${base64(`fonts/OpenMono-${name}.woff2`)}); }`;
const style = `<style>${font(400, "Regular")}${font(700, "Bold")}
  * { margin: 0; } body { background: #000; color: #fff; font: 26px/1.4 OpenMono; }
  canvas { position: absolute; bottom: 0; image-rendering: pixelated; } svg { display: block; }</style>`;

// Paints the heart with 14,000 triangles, as on the front page.
async function paint(page, width, height, triangles = 14000) {
  await page.evaluate(async ({ wasm, file, width, height, triangles }) => {
    const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const blood = (await WebAssembly.instantiate(bytes(wasm), {})).instance.exports;
    blood.__wasm_call_ctors?.();
    const mesh = bytes(file), at = blood.blood_alloc(mesh.length, 16) >>> 0;
    new Uint8Array(blood.memory.buffer).set(mesh, at);
    const view = blood.heart_new(at, mesh.length);
    blood.heart_want(view, triangles);
    blood.heart_cut(view);
    blood.heart_resize(view, width, height, 2);
    const size = width * height * 4, out = blood.blood_alloc(size, 16) >>> 0;
    blood.heart_paint(view, out, size);
    const canvas = Object.assign(document.querySelector("canvas"), { width, height });
    canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(blood.memory.buffer.slice(out, out + size)), width, height), 0, 0);
  }, { wasm: base64(`dist/${version}/viewer.wasm`), file: base64("data/heart.bin"), width, height, triangles });
}

const browser = await chromium.launch();
const shoot = async (name, width, height, html, scene, transparent = false) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(style + html);
  await page.evaluate(() => document.fonts.ready);
  if (scene) await paint(page, ...scene);
  await page.screenshot({ path: fileURLToPath(new URL(name, import.meta.url)), omitBackground: transparent });
  await page.close();
};
const words = (size) => `<header style="position:absolute;z-index:1;left:56px;top:50%;transform:translateY(-50%)">
  <b style="display:block;font-size:${size}px;line-height:1.1">blood-<br>meshoptimizer</b><p style="margin-top:24px">Mesh simplification<br>in Blood</p></header><canvas></canvas>`;
await shoot("card.png", 1200, 560, words(64), [1200, 560]);
await shoot("link.png", 1200, 630, words(64), [1200, 630]);

// A triangle split into four, as in a mesh.
const icon = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 32 32" stroke="#fff" stroke-width="2" stroke-linejoin="round">
  <path fill="#ff4258" d="M16 3 L30 28 L2 28 Z"/><path fill="none" d="M9 15.5 L23 15.5 L16 28 Z"/></svg>`;
for (const size of [16, 32]) await shoot(`icon-${size}.png`, size, size, `<style>body { background: none; }</style>${icon(size)}`, undefined, true);
await shoot("apple-touch-icon.png", 180, 180, `<div style="padding:22px">${icon(136)}</div>`);
await browser.close();
