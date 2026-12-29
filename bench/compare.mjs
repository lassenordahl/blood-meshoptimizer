// Compares the answers of blood-meshoptimizer and meshoptimizer to every case, number by number.
import { readFileSync } from "node:fs";
const read = (name) => { const b = readFileSync(new URL(`./data/${name}`, import.meta.url)); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const ours = read("cases.blood.out"), theirs = read("cases.cpp"), different = {};
let cases = 0, shown = 0, triangles = 0;
for (let a = 0, b = 0; b < theirs.length; cases++) {
  // A list starts with its length.
  const compare = (what, list) => {
    const n = list ? ours[a++] : 1, m = list ? theirs[b++] : 1;
    let same = n === m;
    for (let i = 0; same && i < n; i++) same = ours[a + i] === theirs[b + i];
    if (what === "simplify") triangles += m / 3;
    if (!same) {
      different[what] = (different[what] ?? 0) + 1;
      if (shown++ < 8) console.log(`case ${cases}, ${what}: ${n} and ${m} numbers`, [...ours.slice(a, a + 6)], [...theirs.slice(b, b + 6)]);
    }
    a += n;
    b += m;
  };
  compare("error");
  for (const what of ["simplify", "vertex cache", "overdraw", "vertex fetch"]) compare(what, true);
  compare("vertices fetched");
  compare("weld", true);
  compare("vertices welded");
  compare("weld by position", true);
  compare("positions welded");
  compare("analysis", true);
  for (const what of ["meshlets", "meshlets, optimized"]) for (const part of ["sizes", "vertices", "triangles"]) compare(`${what}: ${part}`, true);
  compare("meshlet bounds", true);
}
console.log(`${cases} cases, ${triangles} triangles after simplifying. Different:`, Object.keys(different).length ? different : "none");
if (Object.keys(different).length || ours.length !== theirs.length) process.exitCode = 1;
