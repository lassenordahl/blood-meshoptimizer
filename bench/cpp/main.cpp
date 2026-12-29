// Times meshoptimizer on the files bench/data.mjs writes, or with `same`, writes its answers to every case in
// bench/data/cases.bin.
#include "../data/meshoptimizer-1.3/src/meshoptimizer.h"
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

using std::vector;
typedef unsigned int u32;

template <typename T>
static vector<T> read(const std::string& name)
{
	FILE* f = fopen(("bench/data/" + name).c_str(), "rb");
	if (!f) { fprintf(stderr, "no bench/data/%s\n", name.c_str()); exit(1); }
	fseek(f, 0, SEEK_END);
	vector<T> out(ftell(f) / sizeof(T));
	fseek(f, 0, SEEK_SET);
	if (fread(out.data(), sizeof(T), out.size(), f) != out.size()) exit(1);
	fclose(f);
	return out;
}

struct Mesh
{
	size_t width;
	vector<float> vertices;
	vector<u32> indices;
	size_t count() const { return vertices.size() / width; }
};
static Mesh mesh(const char* name, size_t width) { return {width, read<float>(std::string(name) + ".f32"), read<u32>(std::string(name) + ".u32")}; }

static const char* library = "meshoptimizer (C++)";

template <typename F>
static void report(const char* what, int runs, F run)
{
	double best = 1e30;
	size_t triangles = 0;
	u32 checksum = 0;
	vector<u32> out;
	for (int i = 0; i < runs; ++i)
	{
		auto t = std::chrono::steady_clock::now();
		triangles = run(out);
		double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t).count();
		best = ms < best ? ms : best;
	}
	for (size_t i = 0; i < triangles * 3; ++i) checksum += out[i] * u32(i + 1);
	printf("{\"library\":\"%s\",\"what\":\"%s\",\"ms\":%.2f,\"triangles\":%zu,\"checksum\":%u}\n", library, what, best, triangles, checksum);
	fflush(stdout);
}

static void simplify(const char* what, const Mesh& m, size_t divide, int runs)
{
	report(what, runs, [&](vector<u32>& out) {
		out.resize(m.indices.size());
		return meshopt_simplify(out.data(), m.indices.data(), m.indices.size(), m.vertices.data(), m.count(), m.width * 4, m.indices.size() / 3 / divide * 3, 1.f, 0, nullptr) / 3;
	});
}

static void time_all(int argc, char** argv)
{
	auto on = [&](const char* name) { if (argc < 3) return true; for (int i = 2; i < argc; ++i) if (!strcmp(argv[i], name)) return true; return false; };
	if (on("mask") || on("mask-cache"))
	{
		Mesh m = mesh("mask", 3);
		if (on("mask")) simplify("mask", m, 10, 3);
		if (on("mask-cache")) report("mask-cache", 3, [&](vector<u32>& out) { out.resize(m.indices.size()); meshopt_optimizeVertexCache(out.data(), m.indices.data(), m.indices.size(), m.count()); return m.indices.size() / 3; });
	}
	Mesh t = mesh("terrain", 3);
	if (on("terrain")) simplify("terrain", t, 10, 9);
	if (on("terrain-1")) simplify("terrain-1", t, 100, 9);
	if (on("textured"))
	{
		Mesh m = mesh("textured", 8);
		const float weights[5] = {0.5f, 0.5f, 0.5f, 1.f, 1.f};
		report("textured", 9, [&](vector<u32>& out) {
			out.resize(m.indices.size());
			return meshopt_simplifyWithAttributes(out.data(), m.indices.data(), m.indices.size(), m.vertices.data(), m.count(), 32, m.vertices.data() + 3, 32, weights, 5, nullptr, m.indices.size() / 12 * 3, 1.f, 0, nullptr) / 3;
		});
	}
	if (on("small"))
	{
		Mesh m = mesh("small", 3);
		report("small", 9, [&](vector<u32>& out) {
			out.resize(m.indices.size());
			size_t n = 0;
			for (int i = 0; i < 1000; ++i) n = meshopt_simplify(out.data(), m.indices.data(), m.indices.size(), m.vertices.data(), m.count(), 12, m.indices.size() / 6 * 3, 1.f, 0, nullptr);
			return n / 3;
		});
	}
	if (on("cache")) report("cache", 9, [&](vector<u32>& out) { out.resize(t.indices.size()); meshopt_optimizeVertexCache(out.data(), t.indices.data(), t.indices.size(), t.count()); return t.indices.size() / 3; });
	if (on("overdraw")) report("overdraw", 9, [&](vector<u32>& out) { out.resize(t.indices.size()); meshopt_optimizeOverdraw(out.data(), t.indices.data(), t.indices.size(), t.vertices.data(), t.count(), 12, 1.05f); return t.indices.size() / 3; });
	if (on("fetch"))
	{
		vector<float> to(t.vertices.size());
		report("fetch", 9, [&](vector<u32>& out) {
			vector<u32> remap(t.count());
			out.resize(t.indices.size());
			size_t n = meshopt_optimizeVertexFetchRemap(remap.data(), t.indices.data(), t.indices.size(), t.count());
			meshopt_remapIndexBuffer(out.data(), t.indices.data(), t.indices.size(), remap.data());
			meshopt_remapVertexBuffer(to.data(), t.vertices.data(), t.count(), 12, remap.data());
			return n ? t.indices.size() / 3 : 0;
		});
	}
	if (on("meshlets")) report("meshlets", 9, [&](vector<u32>& out) {
		vector<meshopt_Meshlet> list(meshopt_buildMeshletsBound(t.indices.size(), 64, 126));
		vector<u32> own(t.indices.size());
		vector<unsigned char> corners(t.indices.size());
		list.resize(meshopt_buildMeshlets(list.data(), own.data(), corners.data(), t.indices.data(), t.indices.size(), t.vertices.data(), t.count(), 12, 64, 126, 0));
		out.clear();
		for (const meshopt_Meshlet& m : list) for (size_t k = 0; k < m.triangle_count * 3; ++k) out.push_back(own[m.vertex_offset + corners[m.triangle_offset + k]]);
		return out.size() / 3;
	});
	if (on("weld"))
	{
		// Three separate vertices per triangle, as in an STL file.
		vector<float> soup(t.indices.size() * 3);
		for (size_t i = 0; i < t.indices.size(); ++i) memcpy(&soup[i * 3], &t.vertices[t.indices[i] * 3], 12);
		report("weld", 9, [&](vector<u32>& out) {
			out.resize(t.indices.size());
			meshopt_generateVertexRemap(out.data(), nullptr, out.size(), soup.data(), out.size(), 12);
			return out.size() / 3;
		});
	}
}

// Each case is a mesh and its settings, and gets the answer of every function.
static void same()
{
	vector<u32> in = read<u32>("cases.bin"), out;
	auto real = [](u32 x) { float f; memcpy(&f, &x, 4); return f; };
	auto bits = [](float f) { u32 x; memcpy(&x, &f, 4); return x; };
	auto put = [&](const u32* p, size_t n) { out.push_back(u32(n)); out.insert(out.end(), p, p + n); };
	for (size_t at = 0; at < in.size();)
	{
		size_t vertices = in[at], attributes = in[at + 1], indices = in[at + 2], target = in[at + 3];
		float limit = real(in[at + 4]);
		u32 options = in[at + 5], locked = in[at + 6];
		at += 7;
		const float* weights = reinterpret_cast<const float*>(&in[at]);
		at += attributes;
		size_t width = 3 + attributes;
		const float* data = reinterpret_cast<const float*>(&in[at]);
		at += vertices * width;
		vector<unsigned char> lock(vertices);
		if (locked) for (size_t i = 0; i < vertices; ++i) lock[i] = (unsigned char)(in[at + i]);
		at += locked ? vertices : 0;
		const u32* index = &in[at];
		at += indices;

		vector<u32> to(indices + 3), remap(vertices);
		vector<float> positions;
		for (size_t i = 0; i < vertices; ++i) positions.insert(positions.end(), data + i * width, data + i * width + 3);
		float error = 0;
		size_t n = meshopt_simplifyWithAttributes(to.data(), index, indices, data, vertices, width * 4, attributes ? data + 3 : nullptr, attributes ? width * 4 : 4, weights, attributes, locked ? lock.data() : nullptr, target, limit, options, &error);
		out.push_back(bits(error));
		put(to.data(), n);
		vector<u32> less(to.begin(), to.begin() + n);
		meshopt_optimizeVertexCache(to.data(), index, indices, vertices);
		put(to.data(), indices);
		vector<u32> cached = to;
		meshopt_optimizeOverdraw(to.data(), cached.data(), indices, data, vertices, width * 4, 1.05f);
		put(to.data(), indices);
		vector<u32> last(to.begin(), to.begin() + indices);
		size_t used = meshopt_optimizeVertexFetchRemap(remap.data(), last.data(), indices, vertices);
		put(remap.data(), vertices);
		out.push_back(u32(used));
		used = meshopt_generateVertexRemap(remap.data(), indices ? index : nullptr, indices ? indices : vertices, data, vertices, width * 4);
		put(remap.data(), vertices);
		out.push_back(u32(used));
		used = meshopt_generateVertexRemap(remap.data(), indices ? index : nullptr, indices ? indices : vertices, positions.data(), vertices, 12);
		put(remap.data(), vertices);
		out.push_back(u32(used));
		meshopt_VertexCacheStatistics c = meshopt_analyzeVertexCache(last.data(), indices, vertices, 16, 64, 128);
		meshopt_VertexFetchStatistics f = meshopt_analyzeVertexFetch(last.data(), indices, vertices, width * 4);
		u32 stats[6] = {c.vertices_transformed, c.warps_executed, bits(c.acmr), bits(c.atvr), f.bytes_fetched, bits(f.overfetch)};
		put(stats, 6);
		// Meshlets, with limits that differ from case to case.
		size_t max_vertices = 3 + (vertices * 7 + target / 3) % 62, max_triangles = 1 + (indices / 3 + target / 3 * 5) % 126;
		vector<meshopt_Meshlet> list(meshopt_buildMeshletsBound(indices, max_vertices, 1));
		vector<u32> own(indices + 1);
		vector<unsigned char> corners(indices + 1);
		list.resize(meshopt_buildMeshletsFlex(list.data(), own.data(), corners.data(), index, indices, data, vertices, width * 4, max_vertices, 1, max_triangles, float(vertices % 3) * 0.5f, float(target / 3 % 3)));
		vector<u32> shapes;
		for (int round = 0; round < 2; ++round)
		{
			size_t used = 0, filled = 0;
			vector<u32> sizes;
			for (meshopt_Meshlet& m : list)
			{
				if (round) meshopt_optimizeMeshlet(&own[m.vertex_offset], &corners[m.triangle_offset], m.triangle_count, m.vertex_count);
				for (u32 x : {m.vertex_offset, m.triangle_offset, m.vertex_count, m.triangle_count}) sizes.push_back(x);
				used = m.vertex_offset + m.vertex_count, filled = m.triangle_offset + m.triangle_count * 3;
				if (!round) continue;
				meshopt_Bounds b = meshopt_computeMeshletBounds(&own[m.vertex_offset], &corners[m.triangle_offset], m.triangle_count, data, vertices, width * 4);
				for (float x : {b.center[0], b.center[1], b.center[2], b.radius, b.cone_apex[0], b.cone_apex[1], b.cone_apex[2], b.cone_axis[0], b.cone_axis[1], b.cone_axis[2], b.cone_cutoff}) shapes.push_back(bits(x));
			}
			put(sizes.data(), sizes.size());
			put(own.data(), used);
			vector<u32> wide(corners.begin(), corners.begin() + filled);
			put(wide.data(), filled);
		}
		put(shapes.data(), shapes.size());
	}
	FILE* f = fopen("bench/data/cases.cpp", "wb");
	fwrite(out.data(), 4, out.size(), f);
	fclose(f);
}

int main(int argc, char** argv)
{
	if (argc > 1 && !strcmp(argv[1], "same")) same();
	else time_all(argc, argv);
}
