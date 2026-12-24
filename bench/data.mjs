// Writes the same meshes for every library to read.
//
// `mask` and `textured` are a cast of the life mask of Abraham Lincoln that Clark Mills made in 1865, scanned by the
// Smithsonian: https://3d.si.edu/object/3d/abraham-lincoln-mills-life-mask:c02c239d-5ebf-4a7a-a368-e2288bbf4b31
// It is listed as CC0 at https://sketchfab.com/3d-models/abraham-lincoln-mills-life-mask-a888a9926abb4691a0b91d4eee24b61e
// The full scan is a 512 MB download. The rest are generated here.
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const out = new URL("./data/", import.meta.url);
mkdirSync(new URL("src/", out), { recursive: true });
const scan = "https://3d-api.si.edu/content/document/3d_package:c02c239d-5ebf-4a7a-a368-e2288bbf4b31/resources/abraham-lincoln-mills-life-mask-";

async function download(name, from) {
  const to = new URL(`src/${name}`, out);
  if (!existsSync(to)) {
    console.log(`downloading ${from}`);
    const answer = await fetch(from);
    if (!answer.ok) throw new Error(`${from}: ${answer.status}`);
    const part = new URL(`src/${name}.part`, out);
    await pipeline(Readable.fromWeb(answer.body), createWriteStream(part));
    renameSync(part, to);
  }
  return to;
}

// A mesh is `width` floats per vertex, starting with the position, and three indices per triangle.
function save(name, width, vertices, indices) {
  writeFileSync(new URL(`${name}.f32`, out), new Uint8Array(vertices.buffer, vertices.byteOffset, vertices.byteLength));
  writeFileSync(new URL(`${name}.u32`, out), new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength));
  console.log(`${name}: ${indices.length / 3} triangles, ${vertices.length / width} vertices`);
}
const missing = (name) => !existsSync(new URL(`${name}.u32`, out));

if (missing("mask")) {
  // The positions of the scan, in the order of the file.
  const zip = await download("mask-full.zip", `${scan}full_resolution-obj.zip`);
  const unzip = spawn("unzip", ["-p", zip.pathname, "*.obj"], { stdio: ["ignore", "pipe", "inherit"] });
  const vertices = new Float32Array(3_086_849 * 3), indices = new Uint32Array(6_173_694 * 3);
  let v = 0, f = 0, rest = "";
  for await (const chunk of unzip.stdout.setEncoding("latin1")) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop();
    for (const line of lines) {
      if (line.startsWith("v ")) for (const n of line.split(" ").slice(1, 4)) vertices[v++] = +n;
      else if (line.startsWith("f ")) for (const n of line.split(" ").slice(1, 4)) indices[f++] = parseInt(n) - 1;
    }
  }
  if (v !== vertices.length || f !== indices.length) throw new Error(`mask: read ${v} and ${f} numbers`);
  save("mask", 3, vertices, indices);
}

if (missing("textured")) {
  // The version with a texture: 8 floats per vertex, which are the position, the normal and the UV. Vertices
  // are doubled along the seams of the texture.
  const glb = readFileSync(await download("mask-150k.glb", `${scan}150k-4096.glb`));
  const size = glb.readUInt32LE(12), json = JSON.parse(glb.toString("utf8", 20, 20 + size)), bin = 28 + size;
  const read = (id, Kind, parts) => {
    const a = json.accessors[id], view = json.bufferViews[a.bufferView];
    const at = bin + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new Kind(glb.buffer.slice(glb.byteOffset + at, glb.byteOffset + at + a.count * parts * 4));
  };
  const { attributes, indices } = json.meshes[0].primitives[0];
  const p = read(attributes.POSITION, Float32Array, 3), n = read(attributes.NORMAL, Float32Array, 3), t = read(attributes.TEXCOORD_0, Float32Array, 2);
  const vertices = new Float32Array((p.length / 3) * 8);
  for (let i = 0; i < p.length / 3; i++) {
    vertices.set(p.subarray(i * 3, i * 3 + 3), i * 8);
    vertices.set(n.subarray(i * 3, i * 3 + 3), i * 8 + 3);
    vertices.set(t.subarray(i * 2, i * 2 + 2), i * 8 + 6);
  }
  save("textured", 8, vertices, read(indices, Uint32Array, 1));
}

// Hills on a square grid, with four open borders: a million triangles.
if (missing("terrain")) {
  const [vertices, indices] = grid(707, (x, y) => 0.09 * Math.sin(x * 9) * Math.cos(y * 7) + 0.02 * Math.sin(x * 41 + y * 23) + 0.004 * Math.sin(x * 171) * Math.sin(y * 193));
  save("terrain", 3, vertices, indices);
}

// One mesh with 12 by 12 squares, for timing many small ones.
if (missing("small")) {
  const [vertices, indices] = grid(12, (x, y) => 0.2 * Math.sin(x * 5) * Math.cos(y * 4));
  save("small", 3, vertices, indices);
}

function grid(side, height) {
  const vertices = new Float32Array((side + 1) ** 2 * 3), indices = new Uint32Array(side * side * 6);
  for (let y = 0, at = 0; y <= side; y++) for (let x = 0; x <= side; x++) {
    vertices[at++] = x / side;
    vertices[at++] = y / side;
    vertices[at++] = height(x / side, y / side);
  }
  for (let y = 0, at = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const a = y * (side + 1) + x, b = a + 1, c = a + side + 1, d = c + 1;
    for (const i of [a, b, c, b, d, c]) indices[at++] = i;
  }
  return [vertices, indices];
}
