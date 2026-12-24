#!/bin/sh
# Makes site/data/heart.bin, the mesh on the front page. Needs Blender 5.2, unzip and Blood:
# BLENDER=/path/to/blender site/data/heart.sh
#
# The data is BodyParts3D 4.0, (c) The Database Center for Life Science, licensed under CC Attribution 4.0
# International: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
set -eu
cd "$(dirname "$0")/../.."
from=https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST
to=bench/data/bodyparts3d
mkdir -p "$to"
# The vessels are in both sets, and the wall of the ventricles is only in `isa`.
for set in isa partof; do
  [ -d "$to/$set" ] && continue
  curl -fL "$from/${set}_BP3D_4.0_obj_99.zip" -o "$to/$set.zip"
  unzip -q "$to/$set.zip" -d "$to/$set"
done
"${BLENDER:-blender}" -b --python-exit-code 1 --python site/data/heart.py -- "$to"
blood run pack.main
