# Changelog

## 0.1.1

Adds meshlets. Nothing that was in 0.1.0 changed. Tested with Blood 0.0.22 and 0.0.26.

- `build_meshlets`, with `MeshletOptions`: the same meshlets as `meshopt_buildMeshlets` and
  `meshopt_buildMeshletsFlex`
- `Meshlets.optimize` and `Meshlets.bounds`: the same as `meshopt_optimizeMeshlet` and
  `meshopt_computeMeshletBounds`
- The repository is built with Blood 0.0.26, pinned in `workspace.blood`. Projects that use the
  package choose their own version.

## 0.1.0

First release: a port of [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3. Tested with Blood 0.0.19.

- `simplify`, and `lods` for levels of detail
- `Simplifier`, which reuses its memory, and `Simplifier.simplify_with` for any layout of vertices, with
  attributes and locks
- `Options`: `max_error`, `absolute_error`, `lock_border`, `prune` and `permissive`
- `optimize_vertex_cache`, `optimize_overdraw` and `optimize_vertex_fetch`
- `weld` and `weld_with`, for duplicate vertices
- `analyze_vertex_cache` and `analyze_vertex_fetch`
