#!/bin/sh
# Prints the numbers in src/original_tests.blood, from meshoptimizer 1.3 in C++. Run bench/build.sh first.
set -eu
cd "$(dirname "$0")/.."
node bench/cases.mjs tests
./bench/bin/cpp same
node -e "
const b = require(\"fs\").readFileSync(\"bench/data/cases.cpp\"), all = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const sum = (list) => list.reduce((s, v, i) => (s + Math.imul(v, i + 1)) >>> 0, 0);
for (let at = 0; at < all.length; ) {
  const one = () => all[at++], list = () => { const n = one(); at += n; return [n, sum(all.subarray(at - n, at))]; };
  const error = one(), [count, small] = list(), [, cache] = list(), [, overdraw] = list(), [, fetch] = list();
  one(), list(), one(), list(), one(), list();
  const [sizes] = list(), [, vertices] = list(), [, triangles] = list();
  list();
  const [, order] = list(), [, corners] = list(), [, bounds] = list();
  console.log(\`count \${count}, error \${error}, small \${small}, cache \${cache}, overdraw \${overdraw}, fetch \${fetch}, meshlets \${sizes / 4}, \${vertices}, \${triangles}, optimized \${order}, \${corners}, bounds \${bounds}\`);
}"
