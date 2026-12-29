# Working on blood-meshoptimizer

A Blood port of [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3.

The name is always lowercase: blood-meshoptimizer. In code, and as a package, it's
`blood_meshoptimizer`: Blood won't install a name with a hyphen.

| Where | What |
|---|---|
| `src/blood_meshoptimizer.blood` | `simplify`, `lods`, `Simplifier`, `Options` and `Error` |
| `src/simplify.blood` | The simplifier: choosing and doing edge collapses |
| `src/topology.blood` | Which vertices share a position, and which are on borders and seams |
| `src/quadric.blood` | Error quadrics, for positions and attributes |
| `src/parts.blood` | Separate parts of a mesh, for `Options.prune` |
| `src/arrange.blood` | Sorting a scattered mesh inside the simplifier, and restoring its order |
| `src/order.blood` | `optimize_vertex_cache` and `optimize_overdraw` |
| `src/meshlets.blood` | `build_meshlets`, `Meshlets` and their bounds |
| `src/remap.blood` | `weld`, `weld_with`, `optimize_vertex_fetch` and `Remap` |
| `src/analyze.blood` | `analyze_vertex_cache` and `analyze_vertex_fetch` |
| `src/answers_tests.blood` | Hand-worked answers |
| `src/random_tests.blood` | Random meshes: nothing flipped, borders kept, sorting changes nothing, no allocation on reuse |
| `src/original_tests.blood` | Checksums of the C++ library's output, printed by `bench/expected.sh` |
| `examples/hills` | The program in the README, which must match it exactly |
| `examples/shapes` | The code on the site's front page, which copies it from here |
| `examples/shapes/docs_tests.blood` | Every example from the `///` comments, which the site's build insists on |
| `examples/pipeline` | blood-earcut, this library and bloodvh on one mesh |
| `bench/run.sh` | Times it against the C++ library, its Rust ports and its npm package, and writes `bench/results.jsonl`, which the site's bars come from |
| `bench/same.sh` | Compares every number with the C++ library |
| `site/` | The website: `site/build.sh` writes `site/dist` |
| `site/viewer` | The scenes on the front page: `heart`, `levels` and `order`, one file each |
| `site/data` | The heart. `heart.sh` makes it from BodyParts3D: `heart.py` joins the parts in Blender, and `pack` simplifies and packs the result |
| `site/llms.txt` | What a coding agent reads to decide if blood-meshoptimizer fits. The build adds the install lines |
| `site/preview/render.mjs` | Redraws the link preview, the README's picture and the icons |

- Run `blood test` as you go, then `blood check && blood lint` once at the end.
- After changing anything in `src`, also run `bench/seeds.sh`, and `bench/same.sh`.
  Nothing may differ.
- The same output as meshoptimizer 1.3, bit for bit, is a promise. A faster way that changes one index or error is a bug.
  The C++ reference is built with `-ffp-contract=off`, because fused multiply-adds change the result.
- Write docs and comments in plain technical English: standard terms, no metaphors, jokes or sales talk. Cite the
  source of anything ported, and of any data.
- Every public item has a `///` comment with its units, its edge cases and a short example. The website's docs are
  made from them. A new file with public items goes in `sources` in `site/build/main.blood`.
- A test has to be able to catch a real bug: break the code on purpose and watch it fail.
- A `Simplifier` that simplifies the same mesh again must not allocate.
- `workspace.blood` pins the version of Blood. To move to a new one, change it there and in
  `.github/workflows/ci.yml`, and run `blood pkg update`, because the lockfile is tied to it.
- 0.1.x only adds and fixes. A breaking change means 0.2.0.
- To release: update `version` in `package.blood`, `CHANGELOG.md` and the README's install line, push, try that line
  in an empty project with the commit instead of the tag, and only then push a tag such as `v0.1.1`.
