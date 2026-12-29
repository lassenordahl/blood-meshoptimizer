# Plan

0.1 is a port of the simplification, reordering, vertex merging and meshlets of meshoptimizer 1.3.

## Not ported yet

- `buildMeshletsScan`, `buildMeshletsSpatial`, `optimizeMeshletLevel` above 0, bounds of clusters and spheres outside
  meshlets, the 8-bit normal cone, and partitioning into clusters
- Triangle strips
- Index, vertex and meshlet compression, vertex filters and quantization
- The options `Sparse`, `Regularize`, `RegularizeLight`, `PreserveFolds` and `ErrorClamped`, and the vertex flag
  `Priority`
- `simplifyScale`, `simplifySloppy`, `simplifyPoints`, `simplifyWithUpdate`, and `simplifyPrune` as a function of its own
- Remeshing, and generating normals and tangents
- `generatePositionRemap`, and vertex remaps from several buffers or with a callback
- Shadow, adjacency, tessellation and provoking vertex index buffers, and index filtering
- `optimizeVertexCacheFifo` and `optimizeVertexCacheStrip`
- `analyzeOverdraw` and `analyzeCoverage`
- Spatial sorting as functions of their own
- Opacity micromaps

## Next, without breaking 0.1

- Catch up with the C++ on small meshes, vertex cache, overdraw and vertex fetch optimization.
- Simplify many meshes on several threads, with one `Simplifier` each.

## Not planned

Reading model files, rendering, and repairing meshes.
