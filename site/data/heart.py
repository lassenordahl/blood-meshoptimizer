# Joins the parts of a heart from BodyParts3D into one closed mesh of 1.9 million triangles. Run by heart.sh.
import array
import glob
import os
import sys

import bmesh
import bpy
from mathutils import Vector

src = sys.argv[sys.argv.index("--") + 1]
# In millimeters, like the data.
VOXEL = 0.33

# The numbers are files of BodyParts3D. The walls of the ventricles and both atria, then the space inside them.
walls = ["FJ2428", "FJ2438", "FJ2439"]
fill = ["FJ2422", "FJ2423", "FJ2424", "FJ2425"]
# The coronary arteries and the cardiac veins.
coronary = [f"FJ{i}" for i in range(2631, 2738)]
# The large vessels go on through the body, so they are cut: on which side, and where. x is the body's left, and z is up.
aorta = {"FJ3413": None, "FJ3411": None, "FJ3417": ("above", 1334), "FJ3479": ("flat", 1328), "FJ3483": ("above", 1334), "FJ3427": ("below", 1262)}
upper_veins = {"FJ3645": None, "FJ3482": ("right", 0), "FJ3583": ("above", 1330)}
lower_vein = {"FJ3441": ("below", 1172)}
lung_arteries = {"FJ2966": None, "FJ2924": ("right", 62), "FJ3019": ("left", -42)}
lung_veins = {"FJ2925": None, "FJ2933": ("right", 62), "FJ2944": None, "FJ2950": ("right", 60), "FJ2955": ("right", 60), "FJ3020": ("left", -38), "FJ3040": None}


def load(name):
    paths = [p for folder in ("isa", "partof") for p in glob.glob(os.path.join(src, folder, "*", name + ".obj"))]
    if not paths:
        return None
    points, faces = [], []
    with open(paths[0]) as file:
        lines = file.readlines()
    for line in lines:
        if line.startswith("v "):
            points.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("f "):
            faces.append([int(x.split("/")[0]) - 1 for x in line.split()[1:]])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.validate()
    part = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(part)
    return part


def edit(part, change):
    mesh = bmesh.new()
    mesh.from_mesh(part.data)
    change(mesh)
    mesh.to_mesh(part.data)
    mesh.free()


def close(mesh):
    bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=1e-4)
    bmesh.ops.holes_fill(mesh, edges=[e for e in mesh.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)


def only(*parts):
    return bpy.context.temp_override(object=parts[0], active_object=parts[0], selected_objects=parts, selected_editable_objects=parts)


def modify(part, kind, **settings):
    modifier = part.modifiers.new(kind, kind)
    for name, value in settings.items():
        setattr(modifier, name, value)
    with only(part):
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def grow(part, by):
    modify(part, "DISPLACE", strength=by, mid_level=0.0)


# One closed surface around everything in it.
def remesh(part, voxel):
    part.data.remesh_voxel_size = voxel
    with only(part):
        bpy.ops.object.voxel_remesh()


def join(parts):
    with only(*parts):
        bpy.ops.object.join()
    return parts[0]


# Cuts a vessel straight across, where it reaches `at` along an axis.
def cut(part, side, at):
    points = [v.co.copy() for v in part.data.vertices]

    def middle(at):
        near = [p for p in points if abs(p[axis] - at) < 4]
        return sum(near, Vector()) / len(near)

    if side == "flat":
        # This one bends over and comes back down, so it has two places at this height. What is left of the far end is
        # dropped as a loose part.
        place, way = (0, 0, at), (0, 0, 1)
    else:
        axis, sign = {"above": (2, 1), "below": (2, -1), "right": (0, 1), "left": (0, -1)}[side]
        place = middle(at)
        way = (place - middle(at - sign * 7)).normalized()

    def halve(mesh):
        everything = mesh.verts[:] + mesh.edges[:] + mesh.faces[:]
        bmesh.ops.bisect_plane(mesh, geom=everything, plane_co=place, plane_no=way, clear_outer=True)
        close(mesh)

    edit(part, halve)


def rounded(name, levels):
    part = load(name)
    if part:
        edit(part, close)
        modify(part, "SUBSURF", levels=levels)
    return part


# Drops everything that isn't connected to the largest part, such as what is left of the spaces inside.
def keep_largest(mesh):
    seen, largest = set(), []
    for start in mesh.verts:
        if start in seen:
            continue
        seen.add(start)
        connected = [start]
        for vertex in connected:
            for edge in vertex.link_edges:
                other = edge.other_vert(vertex)
                if other not in seen:
                    seen.add(other)
                    connected.append(other)
        if len(connected) > len(largest):
            largest = connected
    kept = set(largest)
    bmesh.ops.delete(mesh, geom=[v for v in mesh.verts if v not in kept], context="VERTS")
    bmesh.ops.triangulate(mesh, faces=mesh.faces)


bpy.ops.wm.read_factory_settings(use_empty=True)
parts = []
for vessels in (aorta, upper_veins, lower_vein, lung_arteries, lung_veins):
    pieces = []
    for name, where in vessels.items():
        piece = rounded(name, 2)
        if where:
            cut(piece, *where)
        pieces.append(piece)
    # Growing and then shrinking closes the seams between the pieces.
    vessel = join(pieces)
    grow(vessel, 1.2)
    remesh(vessel, 0.5)
    grow(vessel, -1.2)
    modify(vessel, "SMOOTH", factor=0.5, iterations=4)
    parts.append(vessel)
parts += [rounded(name, 1) for name in walls + fill]
for name in coronary:
    vessel = rounded(name, 2)
    # Some numbers aren't used.
    if vessel:
        # A little thicker than they are, so that they stand out.
        grow(vessel, 0.3)
        parts.append(vessel)

heart = join(parts)
remesh(heart, VOXEL)
edit(heart, keep_largest)
modify(heart, "SMOOTH", factor=0.5, iterations=8)

mesh = heart.data
points = array.array("f", [0]) * (len(mesh.vertices) * 3)
mesh.vertices.foreach_get("co", points)
indices = array.array("i", [0]) * (len(mesh.polygons) * 3)
mesh.polygons.foreach_get("vertices", indices)
for name, data in (("heart.f32", points), ("heart.u32", indices)):
    with open(os.path.join(src, name), "wb") as file:
        file.write(data.tobytes())
print(f"heart: {len(mesh.polygons)} triangles, {len(mesh.vertices)} vertices")
