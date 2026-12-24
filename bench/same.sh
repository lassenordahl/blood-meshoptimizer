#!/bin/sh
# Compares every number that blood-meshoptimizer returns with meshoptimizer 1.3 in C++. Takes about two minutes. The
# argument is how many random meshes to try. The second round makes blood-meshoptimizer sort every mesh inside, which
# it otherwise only does with large meshes in a scattered order.
set -eu
cd "$(dirname "$0")/.."
node bench/data.mjs
sh bench/build.sh
node bench/cases.mjs "${1:-12000}"
./bench/bin/cpp same
./bench/bin/blood same
node bench/compare.mjs
sorting=$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/meshopt.XXXXXX")
trap "chmod -R u+w \"$sorting\"; rm -rf \"$sorting\"" EXIT
cp -r package.blood package.lock src "$sorting"
echo "Workspace { members: [\".\", \"bench/blood\"] }" > "$sorting/workspace.blood"
mkdir "$sorting/bench"
cp -r bench/blood "$sorting/bench"
ln -s "$PWD/bench/data" "$sorting/bench/data"
sed -i "s/priv sorting: Sorting = .Auto/priv sorting: Sorting = .Always/" "$sorting/src/blood_meshoptimizer.blood"
grep -q "Sorting = .Always" "$sorting/src/blood_meshoptimizer.blood"
(cd "$sorting" && blood pkg fetch && blood build bench.main --release --opt=3 --lto=full -o same && ./same same)
node bench/compare.mjs
