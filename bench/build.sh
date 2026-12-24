#!/bin/sh
# Builds the benchmarks for blood-meshoptimizer and for meshoptimizer in C++. Needs Blood, Clang and Git.
set -eu
cd "$(dirname "$0")/.."
mkdir -p bench/bin bench/data
source=bench/data/meshoptimizer-1.3
[ -d $source ] || git clone -q --depth 1 --branch v1.3 https://github.com/zeux/meshoptimizer $source
arch=
[ "$(uname -m)" = x86_64 ] && arch=-march=x86-64-v3 # The same as Blood.
# Without -ffp-contract=off, the rounding, and so a few triangles, would depend on the compiler. It is no faster.
clang++ -std=c++17 -O3 -DNDEBUG $arch -ffp-contract=off bench/cpp/main.cpp $source/src/*.cpp -o bench/bin/cpp
blood build bench.main --release --opt=3 --lto=full -o bench/bin/blood
