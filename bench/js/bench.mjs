// Times the npm package meshoptimizer, which is the C++ library compiled to WebAssembly, on the files
// `bench/data.mjs` writes. It has no functions of its own for the vertex cache, overdraw or fetch.
import { readFileSync } from "node:fs";
import { MeshoptSimplifier as simplifier } from "meshoptimizer";
await simplifier.ready;

const names = process.argv.slice(2), on = (name) => !names.length || names.includes(name);
const read = (name, Kind) => { const b = readFileSync(`bench/data/${name}`); return new Kind(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const mesh = (name) => ({ vertices: read(`${name}.f32`, Float32Array), indices: read(`${name}.u32`, Uint32Array) });

function report(what, runs, run) {
  let best = Infinity, out;
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    out = run();
    best = Math.min(best, performance.now() - start);
  }
  let checksum = 0;
  out.forEach((v, i) => { checksum = (checksum + Math.imul(v, i + 1)) >>> 0; });
  console.log(JSON.stringify({ library: "meshoptimizer (npm)", what, ms: +best.toFixed(2), triangles: out.length / 3, checksum }));
}
const target = (m, divide) => Math.floor(m.indices.length / 3 / divide) * 3;
const simplify = (what, runs, m, divide) => report(what, runs, () => simplifier.simplify(m.indices, m.vertices, 3, target(m, divide), 1)[0]);

if (on("mask")) simplify("mask", 3, mesh("mask"), 10);
const terrain = mesh("terrain");
if (on("terrain")) simplify("terrain", 9, terrain, 10);
if (on("terrain-1")) simplify("terrain-1", 9, terrain, 100);
if (on("textured")) {
  const m = mesh("textured"), attributes = m.vertices.filter((_, i) => i % 8 > 2);
  report("textured", 9, () => simplifier.simplifyWithAttributes(m.indices, m.vertices, 8, attributes, 5, [0.5, 0.5, 0.5, 1, 1], null, target(m, 4), 1)[0]);
}
if (on("small")) {
  const m = mesh("small");
  report("small", 9, () => { let out; for (let i = 0; i < 1000; i++) out = simplifier.simplify(m.indices, m.vertices, 3, target(m, 2), 1)[0]; return out; });
}
