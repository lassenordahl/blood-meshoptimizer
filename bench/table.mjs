// Turns the lines of JSON from bench/run.sh into a Markdown table, and checks that the libraries agree.
import { readFileSync } from "node:fs";
const rows = readFileSync(0, "utf8").trim().split("\n").map((line) => JSON.parse(line));
const libraries = [...new Set(rows.map((row) => row.library))];
console.log(`| | ${libraries.join(" | ")} |\n|---|${"---:|".repeat(libraries.length)}`);
for (const what of new Set(rows.map((row) => row.what))) {
  const same = rows.filter((row) => row.what === what);
  if (new Set(same.map((row) => `${row.triangles} ${row.checksum}`)).size > 1) {
    console.error(`${what}: the libraries disagree`, same);
    process.exitCode = 1;
  }
  const best = Math.min(...same.map((row) => row.ms)), show = (ms) => (ms < 10 ? ms.toFixed(1) : Math.round(ms).toLocaleString("en"));
  console.log(`| ${what} | ${libraries.map((l) => same.find((row) => row.library === l)?.ms).map((ms) => (ms === undefined ? "–" : ms === best ? `**${show(ms)}**` : show(ms))).join(" | ")} |`);
}
