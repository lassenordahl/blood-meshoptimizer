# blood-meshoptimizer

[![A human heart with its arteries and veins in red, with its triangles outlined.](site/preview/card.png)](https://lassenordahl.github.io/blood-meshoptimizer/)

A [Blood](https://blood-lang.org) port of [meshoptimizer](https://github.com/zeux/meshoptimizer),
a library that simplifies triangle meshes and reorders them for faster rendering.

It returns the same indices as meshoptimizer 1.3 ([comparison](#output-compared-with-meshoptimizer)).
Included in 0.1:

- Simplification, with normals, colors and texture coordinates taken into account
- Levels of detail (LOD)
- Vertex cache, overdraw and vertex fetch optimization
- Meshlets, with bounds for culling
- Merging of duplicate vertices
- Vertex cache and vertex fetch analysis

Triangle strips, compression and some other parts are [not included](https://github.com/lassenordahl/blood-meshoptimizer/blob/main/PLAN.md).
To decode meshes compressed with meshoptimizer, such as glTF files with `EXT_meshopt_compression`, use
[blood-meshopt](https://github.com/TON14/blood-meshopt).

[Demo](https://lassenordahl.github.io/blood-meshoptimizer/) · [API reference](https://lassenordahl.github.io/blood-meshoptimizer/docs/)

## Install

```sh
blood pkg add github:lassenordahl/blood-meshoptimizer@17a0200b8d6adb71a014f9122599f3605e8d74d7 --name=blood_meshoptimizer
blood pkg add math
```

The package is named `blood_meshoptimizer` because Blood package names can't contain hyphens.

## Use

```blood
namespace hills

pub fn main() needs { std.sys.Host } fails { std.sys.IoError, blood_meshoptimizer.Error } {
    // Hills on a 100 by 100 grid: 20,000 triangles.
    let points: Vec<math.Vec3> = []
    let indices: Vec<u32> = []
    for i in 0u64..101 * 101 {
        let (x, y) = ((i % 101).to_f32() * 0.1, (i / 101).to_f32() * 0.1)
        points.push(math.Vec3.new(x, y, std.f32.sin(x) * std.f32.cos(y)))
        if i % 101 == 100 || i / 101 == 100 { continue }
        let a = i.to_u32()
        for corner in [a, a + 1, a + 102, a, a + 102, a + 101] { indices.push(corner) }
    }

    // Down to 1,000 triangles. The indices still refer to `points`.
    let small = blood_meshoptimizer.simplify(points, indices, 1000)?
    std.sys.Stdio.write_out("${small.indices.len() / 3} triangles, error ${small.error}\n")?

    // Order the triangles for the GPU, then drop the vertices that are no longer used.
    let ordered = blood_meshoptimizer.optimize_vertex_cache(points.len(), small.indices)?
    let remap = blood_meshoptimizer.optimize_vertex_fetch(points.len(), ordered)?
    let (new_points, new_indices) = (remap.vertices(points), remap.indices(ordered))
    std.sys.Stdio.write_out("${new_points.len()} vertices, ${new_indices.len()} indices\n")?
}
```

| Task | Call |
|---|---|
| Simplify a mesh to a number of triangles | `simplify(points, indices, 1000)?` |
| As few triangles as possible, up to an error of 1% of the size | `simplify(points, indices, 0, Options { max_error: 0.01 })?` |
| As few triangles as possible, up to an error in the units of the points | `simplify(points, indices, 0, Options { max_error: 0.05, absolute_error: true })?` |
| Make levels of detail | `lods(points, indices, 5)?` |
| Simplify a part of a larger mesh | `simplify(points, indices, 1000, Options { lock_border: true })?` |
| Simplify many meshes with the same memory | `Simplifier.new()`, then `simplifier.simplify(points, indices, 1000)?` |
| Simplify with normals, colors or texture coordinates | `simplifier.simplify_with(count, indices, 1000, weights, locks, options) { vertex, k => ... }?` |
| Merge vertices with the same position | `weld(points, indices)?` |
| Merge vertices with the same position and attributes | `weld_with(count, indices, words) { vertex, k => ... }?` |
| Order triangles for the vertex cache | `optimize_vertex_cache(points.len(), indices)?` |
| Order triangles for less overdraw | `optimize_overdraw(points, indices)?` |
| Order vertices, and drop unused ones | `optimize_vertex_fetch(points.len(), indices)?` |
| Split a mesh into meshlets, for mesh shaders and cluster culling | `build_meshlets(points, indices)?`, then `meshlets.optimize()` |
| Get the sphere and normal cone of a meshlet | `meshlets.bounds(i, points)` |
| Measure the order of a mesh | `analyze_vertex_cache(points.len(), indices)?`, `analyze_vertex_fetch(points.len(), indices, size)?` |

[`examples/pipeline`](https://github.com/lassenordahl/blood-meshoptimizer/blob/main/examples/pipeline/pipeline.blood)
extrudes a polygon with [blood-earcut](https://github.com/lassenordahl/blood-earcut), simplifies it,
and builds a [bloodvh](https://github.com/lassenordahl/bloodvh) tree from the result.

## Notes

- `indices` has three indices into `points` per triangle. Simplified indices refer to the original
  `points`, so all levels of detail can share one vertex buffer.
- Use `weld` first if a mesh has separate vertices for every triangle. Separate vertices at the same
  position are a seam, and seams limit simplification.
- `simplify` can return more triangles than requested. It stops when no edge can collapse without
  flipping triangles or breaking borders and seams. With a low target and no `max_error`, a small
  mesh can lose all its triangles.
- `error` is an estimate, not an upper bound. It is a fraction of the longest side of the bounding
  box, or in the units of the points with `Options.absolute_error`. With attributes, it includes
  their error.
- The bounding box includes points that no triangle uses. For a part of a larger mesh, use
  `absolute_error`, or drop the unused points with `optimize_vertex_fetch`.
- `simplify_with` takes vertices in any layout. `value(vertex, 0)` to `value(vertex, 2)` are the
  position, and the attributes follow. Weights of about 1 suit normals and colors, and 10 to 100
  texture coordinates.
- Optimize in this order: `simplify`, `optimize_vertex_cache`, `optimize_overdraw`,
  `optimize_vertex_fetch`.
- The slice returned by a `Simplifier` is valid until its next call. The other functions return a
  `Vec`.
- Indices out of range are rejected with an `Error`. The simplifier also rejects NaN and infinite
  coordinates.

## Speed

Times in milliseconds; lower is better. Best of three to nine runs, single-threaded, on an Intel
i9-11900K under Linux.

| Job | blood-meshoptimizer | [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3, C++ | [meshopt-pure](https://crates.io/crates/meshopt-pure) 1.3.0, Rust | [meshoptimizer-rs](https://crates.io/crates/meshoptimizer-rs) 0.2.20, Rust | [meshoptimizer](https://www.npmjs.com/package/meshoptimizer) 1.3.0, npm |
|---|---:|---:|---:|---:|---:|
| 6,173,694 triangles to 617,360 | **3,740** | 12,360 | 13,093 | 13,269 | 14,521 |
| 999,698 triangles to 99,969 | **256** | 332 | 348 | 359 | 396 |
| 999,698 triangles to 9,995 | **291** | 373 | 376 | 386 | 414 |
| 150,000 triangles to 37,500, with normals and UVs | **107** | 139 | 140 | 148 | 166 |
| 288 triangles to 143, 1,000 times | 28 | **27** | 30 | 29 | 44 |
| Merge the vertices of a mesh without indices | **38** | 53 | 47 | 48 | – |
| Vertex cache order, 999,698 triangles | 76 | **69** | 77 | 73 | – |
| Vertex cache order, 6,173,694 triangles | 2,792 | **2,589** | – | – | – |
| Overdraw order, 999,698 triangles | 17 | **12** | 13 | 14 | – |
| Vertex fetch order, 999,698 triangles | 5.9 | **3.5** | 4.1 | 3.9 | – |

The first mesh is a [3D scan](#credits), and the one with normals is a smaller version of it. The
others are generated. All libraries return the same triangles.

- For the first row, most of the difference is from sorting the vertices of the scan before
  simplifying. The other libraries work in the order of the file.
- With normals, and for the small mesh, blood-meshoptimizer and meshoptimizer-rs reuse their memory
  between runs. The C++ allocates it on every call. For the vertex cache and overdraw, the C++ reuses
  its output buffer, and blood-meshoptimizer does not.
- The C++ is built with Clang, `-O3`, for x86-64-v3. Fused multiply-adds are off, because they
  change the result. The Rust ports are built for x86-64-v3 as well.
- The npm package is the C++ library compiled to WebAssembly, run in Node.
- The [meshopt](https://crates.io/crates/meshopt) crate calls the C++ library, so it has no column of
  its own.
- The C++ is faster at simplifying small meshes and at ordering triangles and vertices.

`bench/run.sh` runs the benchmark.

### Output compared with meshoptimizer

`bench/same.sh` compares every index and error with meshoptimizer 1.3 in C++, bit for bit, for
simplification, vertex cache, overdraw, vertex fetch, vertex merging and analysis:

| Meshes | Different |
|---|---:|
| 24 fixed: the meshes above, with different options | 0 |
| 12,000 random, some of them damaged | 0 |

## Credits

- [meshoptimizer](https://github.com/zeux/meshoptimizer) by Arseny Kapoulkine
  ([MIT license](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md)). Every algorithm here is ported
  from it. For large meshes with vertices in a scattered order, this port sorts a copy along a Morton
  curve first, which does not change the result.
- Simplification is based on [Surface Simplification Using Quadric Error Metrics](https://www.cs.cmu.edu/~garland/Papers/quadrics.pdf)
  by Michael Garland and Paul Heckbert, and attributes on [New Quadric Metric for Simplifying Meshes with Appearance Attributes](https://hhoppe.com/newqem.pdf)
  by Hugues Hoppe.
- Vertex cache optimization is based on [Linear-Speed Vertex Cache Optimisation](https://tomforsyth1000.github.io/papers/fast_vert_cache_opt.html)
  by Tom Forsyth, and overdraw optimization on [Fast Triangle Reordering for Vertex Locality and Reduced Overdraw](https://gfx.cs.princeton.edu/pubs/Sander_2007_%3ETR/tipsy.pdf)
  by Pedro Sander, Diego Nehab and Joshua Barczak.
- Demo mesh: [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), © The Database
  Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
  Its parts are joined into one mesh and simplified.
- Benchmark mesh: [Abraham Lincoln Mills Life Mask](https://3d.si.edu/object/3d/abraham-lincoln-mills-life-mask:c02c239d-5ebf-4a7a-a368-e2288bbf4b31),
  Smithsonian Institution, listed as CC0 on [its Sketchfab page](https://sketchfab.com/3d-models/abraham-lincoln-mills-life-mask-a888a9926abb4691a0b91d4eee24b61e).

## Related libraries

- [bloodvh](https://lassenordahl.github.io/bloodvh/): raycasts, overlap tests and closest points on triangle meshes
- [blood-earcut](https://lassenordahl.github.io/blood-earcut/): polygon triangulation and extrusion
- [geo](https://github.com/adonm/blood-geo): GeoJSON, WKT and WKB, polygon clipping and joining, map projections
- [geoio](https://github.com/adonm/blood-geoio): Shapefile, FlatGeobuf, GeoPackage and other map files
- [pmtiles](https://github.com/adonm/blood-pmtiles): PMTiles and MBTiles map tiles

## Versions

Tested with Blood 0.0.19, 0.0.22 and 0.0.26. 0.1.x releases have no breaking changes. See the
[changelog](https://github.com/lassenordahl/blood-meshoptimizer/blob/main/CHANGELOG.md).

## License

[MIT](https://github.com/lassenordahl/blood-meshoptimizer/blob/main/LICENSE). The licenses of
[meshoptimizer](https://github.com/zeux/meshoptimizer) and of the demo mesh are in
[`NOTICE`](https://github.com/lassenordahl/blood-meshoptimizer/blob/main/NOTICE). This project is not
affiliated with meshoptimizer.
