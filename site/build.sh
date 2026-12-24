#!/bin/sh
# Writes the website to site/dist. Needs Blood, and Clang with wasm-ld.
set -eu
cd "$(dirname "$0")/.."
rm -rf site/dist
mkdir -p site/dist/assets
blood build viewer.start --emit cdylib --target wasm32-unknown-unknown --release --opt=3 -o site/dist/assets/viewer.wasm
cp -R site/ld.css site/site.css site/*.js site/fonts site/data/*.bin site/dist/assets/
# These keep their names, because messages and bookmarks hold on to them.
cp site/preview/*.png site/946ade504f8eb91c78e7b16b0551a8e0.txt site/sitemap.xml site/dist/
blood run site.main
# Name the folder after what's in it, so that browsers never mix files from two versions.
version=$(cat site/dist/assets/*.* | cksum | cut -d' ' -f1)
mv site/dist/assets "site/dist/$version"
for page in site/dist/index.html site/dist/docs/index.html; do
  sed "s/{assets}/$version/g" "$page" > "$page.new"
  mv "$page.new" "$page"
done
chmod -R u=rwX,go=rX site/dist
