// Times the two Rust ports of meshoptimizer on the files `bench/data.mjs` writes.
use meshoptimizer_rs as rs;
use std::time::Instant;

struct Mesh { floats: Vec<f32>, points: Vec<[f32; 3]>, indices: Vec<u32> }

fn read(name: &str, width: usize) -> Mesh {
    let bytes = |end: &str| std::fs::read(format!("bench/data/{name}.{end}")).unwrap();
    let floats: Vec<f32> = bytes("f32").chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
    let indices = bytes("u32").chunks_exact(4).map(|b| u32::from_le_bytes(b.try_into().unwrap())).collect();
    let points = floats.chunks_exact(width).map(|v| [v[0], v[1], v[2]]).collect();
    Mesh { floats, points, indices }
}

fn report(library: &str, what: &str, runs: usize, mut run: impl FnMut(&mut Vec<u32>)) {
    let (mut best, mut out) = (f64::MAX, Vec::new());
    for _ in 0..runs {
        let start = Instant::now();
        run(&mut out);
        best = best.min(start.elapsed().as_secs_f64() * 1000.0);
    }
    let sum = out.iter().enumerate().fold(0u32, |s, (i, v)| s.wrapping_add(v.wrapping_mul(i as u32 + 1)));
    println!("{{\"library\":\"{library}\",\"what\":\"{what}\",\"ms\":{best:.2},\"triangles\":{},\"checksum\":{sum}}}", out.len() / 3);
}

fn bytes(points: &[[f32; 3]]) -> Vec<u8> { points.iter().flatten().flat_map(|x| x.to_le_bytes()).collect() }

fn main() {
    let names: Vec<String> = std::env::args().skip(1).collect();
    let on = |name: &str| names.is_empty() || names.iter().any(|n| n == name);
    let weights = [0.5, 0.5, 0.5, 1.0, 1.0];

    let pure = |what: &str, runs: usize, m: &Mesh, divide: usize, repeat: usize| {
        let n = m.points.len();
        let flat = m.points.as_flattened();
        report("meshopt-pure", what, runs, |out| {
            out.resize(m.indices.len(), 0);
            let mut left = 0;
            for _ in 0..repeat { left = meshoptimizer::simplify(out, &m.indices, m.indices.len(), flat, n, 12, m.indices.len() / 3 / divide * 3, 1.0, 0, None).unwrap(); }
            out.truncate(left);
        });
    };
    let mut space = rs::Workspace::default();
    let mut port = |what: &str, runs: usize, m: &Mesh, divide: usize, repeat: usize| {
        let settings = rs::SimplifySettings { target_index_count: m.indices.len() / 3 / divide * 3, target_error: 1.0, options: rs::SimplifyOptions::EMPTY };
        report("meshoptimizer-rs", what, runs, |out| {
            for _ in 0..repeat { *out = rs::simplify(&m.indices, rs::Positions::from_packed(&m.points), settings, &mut space).unwrap().indices; }
        });
    };
    let t = read("terrain", 3);
    if on("mask") {
        let m = read("mask", 3);
        pure("mask", 3, &m, 10, 1);
        port("mask", 3, &m, 10, 1);
    }
    for (what, divide) in [("terrain", 10), ("terrain-1", 100)] {
        if on(what) { pure(what, 9, &t, divide, 1); port(what, 9, &t, divide, 1); }
    }
    if on("small") {
        let m = read("small", 3);
        pure("small", 9, &m, 2, 1000);
        port("small", 9, &m, 2, 1000);
    }
    let mut space = rs::Workspace::default();
    if on("textured") {
        let m = read("textured", 8);
        let n = m.points.len();
        report("meshopt-pure", "textured", 9, |out| {
            out.resize(m.indices.len(), 0);
            let left = meshoptimizer::simplify_with_attributes(out, &m.indices, m.indices.len(), &m.floats, n, 32, &m.floats[3..], 32, &weights, 5, None, m.indices.len() / 12 * 3, 1.0, 0, None).unwrap();
            out.truncate(left);
        });
        let settings = rs::SimplifySettings { target_index_count: m.indices.len() / 12 * 3, target_error: 1.0, options: rs::SimplifyOptions::EMPTY };
        report("meshoptimizer-rs", "textured", 9, |out| {
            let positions = rs::Positions::from_interleaved(&m.floats, n, 8, 0).unwrap();
            let attributes = rs::Attributes::from_interleaved(&m.floats, n, 5, 8, 3).unwrap();
            *out = rs::simplify_with_attributes(&m.indices, positions, attributes, &weights, None, settings, &mut space).unwrap().indices;
        });
    }
    let (n, count, flat) = (t.points.len(), t.indices.len(), t.points.as_flattened());
    if on("cache") {
        report("meshopt-pure", "cache", 9, |out| { out.resize(count, 0); meshoptimizer::optimize_vertex_cache(out, &t.indices, count, n).unwrap(); });
        report("meshoptimizer-rs", "cache", 9, |out| *out = rs::optimize_vertex_cache(&t.indices, n, &mut space).unwrap());
    }
    if on("overdraw") {
        report("meshopt-pure", "overdraw", 9, |out| { out.resize(count, 0); meshoptimizer::optimize_overdraw(out, &t.indices, count, flat, n, 12, 1.05).unwrap(); });
        report("meshoptimizer-rs", "overdraw", 9, |out| *out = rs::optimize_overdraw(&t.indices, rs::Positions::from_packed(&t.points), 1.05, &mut space).unwrap());
    }
    if on("fetch") {
        let vertices = bytes(&t.points);
        let mut to = vec![0u8; vertices.len()];
        report("meshopt-pure", "fetch", 9, |out| {
            out.clear();
            out.extend_from_slice(&t.indices);
            meshoptimizer::optimize_vertex_fetch(&mut to, out, count, &vertices, n, 12).unwrap();
        });
        report("meshoptimizer-rs", "fetch", 9, |out| *out = rs::optimize_vertex_fetch(&t.indices, rs::VertexStream::packed(&vertices, 12).unwrap(), &mut space).unwrap().indices);
    }
    if on("weld") {
        let soup: Vec<u8> = bytes(&t.indices.iter().map(|&i| t.points[i as usize]).collect::<Vec<_>>());
        report("meshopt-pure", "weld", 9, |out| { out.resize(count, 0); meshoptimizer::generate_vertex_remap::<u32>(out, None, count, &soup, count, 12).unwrap(); });
        report("meshoptimizer-rs", "weld", 9, |out| *out = rs::generate_vertex_remap(None, rs::VertexStream::packed(&soup, 12).unwrap(), &mut space).unwrap().remap);
    }
}
