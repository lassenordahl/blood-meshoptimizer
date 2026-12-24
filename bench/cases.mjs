// Writes bench/data/cases.bin: meshes and settings for `bench/same.sh`. The number of random ones is the argument.
import { closeSync, openSync, readFileSync, writeSync } from "node:fs";

const out = openSync(new URL("./data/cases.bin", import.meta.url), "w");
const float = new Float32Array(1), bits = new Uint32Array(float.buffer);
const f32 = (x) => { float[0] = x; return bits[0]; };
const LOCK_BORDER = 1, ABSOLUTE = 4, PRUNE = 8, PERMISSIVE = 32;
let count = 0;

function add(width, vertices, indices, target, limit = 1, options = 0, weights = [], locks = null) {
  const v = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  writeSync(out, new Uint8Array(new Uint32Array([vertices.length / width, width - 3, indices.length, target * 3, f32(limit), options, +!!locks, ...weights.map(f32)]).buffer));
  writeSync(out, new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  if (locks) writeSync(out, new Uint8Array(Uint32Array.from(locks).buffer));
  writeSync(out, new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength));
  count++;
}

// The mesh in src/original_tests.blood: a bumpy sheet with a seam down the middle, and a small triangle beside it.
const forTests = process.argv[2] === "tests";
if (forTests) {
  const n = 25, vertices = [], indices = [];
  const vertex = (x, y) => vertices.push(x, y, ((x * x * 3 + y * 7 + x * y) % 11) / 8, ((x * 5 + y * 3) % 7) / 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) vertex(x, y);
  for (let y = 0; y < n; y++) vertex(12, y);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const at = (x2, y2) => (x >= 12 && x2 === 12 ? n * n + y2 : y2 * n + x2);
    indices.push(at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1));
  }
  const last = vertices.length / 4;
  vertices.push(40, 0, 0, 0, 40.25, 0, 0, 0, 40, 0.25, 0, 0);
  indices.push(last, last + 1, last + 2);
  const mesh = [Float32Array.from(vertices), Uint32Array.from(indices)], locks = Array.from({ length: last + 3 }, (_, i) => +(i % 9 === 0));
  for (const [target, limit, options, weights, locked] of [[500, 1, 0, [0]], [60, 1, 0, [0]], [300, 1, LOCK_BORDER, [0.5]], [60, 0.05, PRUNE, [0.5]], [100, 1, PERMISSIVE, [0.5]], [0, 0.02, ABSOLUTE, [0]], [200, 1, 0, [0], locks]]) add(4, ...mesh, target, limit, options, weights, locked);
}

const read = (name, Kind) => { const b = readFileSync(new URL(`./data/${name}`, import.meta.url)); return new Kind(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
if (!forTests && process.argv[3] !== "random") {
  const terrain = [read("terrain.f32", Float32Array), read("terrain.u32", Uint32Array)];
  for (const [part, limit, options] of [[0.1, 1, 0], [0.01, 1, 0], [0, 0.001, 0], [0, 0.0005, LOCK_BORDER], [0.02, 0.01, ABSOLUTE]]) add(3, ...terrain, Math.floor((terrain[1].length / 3) * part), limit, options);
  const [v, i] = [read("textured.f32", Float32Array), read("textured.u32", Uint32Array)], n = i.length / 3;
  const weights = [0.5, 0.5, 0.5, 1, 1];
  for (const options of [0, LOCK_BORDER, PRUNE, PERMISSIVE, PERMISSIVE | PRUNE]) for (const part of [0.5, 0.1, 0.01]) add(8, v, i, Math.floor(n * part), 1, options, weights);
  add(8, v, i, 0, 0.01, 0, weights);
  add(8, v, i, Math.floor(n / 4), 1, 0, [0, 0, 0, 0, 0]);
  if (process.argv[3] !== "quick") {
    const mask = [read("mask.f32", Float32Array), read("mask.u32", Uint32Array)];
    add(3, ...mask, 617369);
    add(3, ...mask, 0, 0.001, PRUNE);
  }
}

let seed = 7;
function random() { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; }
const below = (n) => Math.floor(random() * n), pick = (list) => list[below(list.length)];

for (let k = forTests ? 0 : +(process.argv[2] ?? 20000); k > 0; k--) {
  const extra = pick([0, 0, 0, 1, 1, 3, 3, 5, 5, pick([8, 9, 16, 17, 32])]), size = random() < 0.05 ? pick([1e-30, 1e-10, 1e10, 1e18]) : 1, width = 3 + extra, vertices = [], indices = [];
  // One to four patches, each a grid or a tube, with holes in it. They may touch or cross.
  for (let patches = pick([1, 1, 1, 2, 4]); patches > 0; patches--) {
    const w = 1 + below(pick([3, 8, 20])), h = 1 + below(pick([3, 8, 20])), base = vertices.length / width;
    const kind = pick(["flat", "bumpy", "tube", "coarse"]), at = [below(3), below(3), below(3)], holes = pick([0, 0, 0.1, 0.4]);
    for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
      const turn = (x / w) * 2 * Math.PI;
      const p = kind === "tube" ? [Math.cos(x === w ? 0 : turn), Math.sin(x === w ? 0 : turn), y / h] : [x / w, y / h, kind === "flat" ? 0 : kind === "coarse" ? below(2) : random() * 0.2];
      vertices.push(...p.map((c, i) => (c + at[i]) * size), ...Array.from({ length: extra }, (_, i) => (i === 0 ? x / w : random())));
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (random() < holes) continue;
      const a = base + y * (w + 1) + x, b = a + 1, c = a + w + 1, d = c + 1;
      indices.push(...(random() < 0.5 ? [a, b, c, b, d, c] : [a, b, d, a, d, c]));
    }
  }
  // Seams: some corners get their own copy of a vertex, all along a line or here and there.
  const copies = new Map(), cut = pick([null, null, "line", "line", "noise", "all"]), where = random();
  if (cut) for (let i = 0; i < indices.length; i++) {
    const v = indices[i], side = cut === "line" ? +((((i / 3) | 0) * 3) / indices.length > where) : cut === "noise" ? +(random() < 0.05) : i;
    if (!side) continue;
    const key = cut === "all" ? i : v;
    if (!copies.has(key)) {
      copies.set(key, vertices.length / width);
      const from = vertices.slice(v * width, (v + 1) * width);
      vertices.push(...from.map((c, j) => (j > 2 && random() < 0.7 ? random() : c)));
    }
    indices[i] = copies.get(key);
  }
  // Damage: turned, repeated and collapsed triangles, and ones between anything.
  const n = vertices.length / width;
  if (random() < 0.3 && indices.length) for (let i = below(6); i >= 0; i--) {
    const t = below(indices.length / 3) * 3;
    pick([
      () => { [indices[t], indices[t + 1]] = [indices[t + 1], indices[t]]; },
      () => { indices.push(...indices.slice(t, t + 3)); },
      () => { const copies = Array(300).fill(indices.slice(t, t + 3)).flat(); indices.splice(t, 0, ...copies); },
      () => { indices[t] = indices[t + 1]; },
      () => { indices.push(below(n), below(n), below(n)); },
    ])();
  }
  if (random() < 0.2) for (let t = indices.length / 3 - 1; t > 0; t--) {
    const o = below(t + 1);
    for (let j = 0; j < 3; j++) [indices[t * 3 + j], indices[o * 3 + j]] = [indices[o * 3 + j], indices[t * 3 + j]];
  }
  const options = pick([0, 0, LOCK_BORDER, ABSOLUTE, PRUNE, PERMISSIVE, PERMISSIVE | PRUNE, PERMISSIVE | LOCK_BORDER, PRUNE | ABSOLUTE]);
  const locks = random() < 0.2 ? Array.from({ length: n }, () => (random() < 0.1 ? 1 + below(3) : 0)) : null;
  const weights = Array.from({ length: extra }, () => (random() < 0.01 ? 1e18 : pick([0, 0.1, 0.5, 1, 3])));
  add(width, Float32Array.from(vertices), Uint32Array.from(indices), below(indices.length / 3 + 1) >> below(4), pick([1, 1, 0.1, 0.01, 3e38]), options, weights, locks);
}
closeSync(out);
console.log(`${count} cases`);
