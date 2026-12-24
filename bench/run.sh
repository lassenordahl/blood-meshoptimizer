#!/bin/sh
# Times blood-meshoptimizer, meshoptimizer in C++, its two ports to Rust, and its npm package on the same meshes.
# Writes bench/results.jsonl and prints a table. Takes about five minutes. Run it on a quiet machine, from anywhere.
# Needs Blood, Clang, Rust, Node and Git.
set -eu
cd "$(dirname "$0")/.."
node bench/data.mjs
sh bench/build.sh
(cd bench/js && npm ci --silent)
[ "$(uname -m)" = x86_64 ] && export RUSTFLAGS="${RUSTFLAGS:-} -C target-cpu=x86-64-v3" # The same as Blood.
(cd bench/rust && cargo build --release --quiet)
{
  ./bench/bin/blood
  ./bench/bin/cpp time
  ./bench/rust/target/release/bench
  node bench/js/bench.mjs
} > bench/results.jsonl
node bench/table.mjs < bench/results.jsonl
