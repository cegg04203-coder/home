"""
Lake Wanderer v4 (湖区春日漫步者) — Blender 5.3 procedural build + clipping self-check + GLB export.

Run:
  blender -b --factory-startup --python scripts/blender/build_lake_wanderer.py
Env:
  WANDERER_CHECK_ONLY=1   -> build + report only (no export / renders)
  WANDERER_RENDER_DIR=... -> where front/side preview PNGs go (default scripts/blender/_renders)

v4 changes vs v3:
  * Right hand <-> crossbody basket: basket moved further back/out, verified against walk/admire/sit swing poses
  * Hat ribbon: static brim tie that wraps over the brim edge + free tails hanging from a pivot OUTSIDE the brim
    (the `ribbon` joint), so wind/trail rotation can never sweep the tails through hat/hair/back
  * Rounder bob hair shell generated as a skin-relative offset surface, clamped inside the hat crown
  * Hollow straw hat (inner crown wall) instead of a flat bottom disc slicing through head/hair
  * Collar: shirt/scarf/coat nested without caps, strap projected onto the coat surface
  * Coat hem open (runtime material is double-sided) so legs never cross a hem cap disc
  * Image textures (wanderer_linen.jpg / wanderer_straw.jpg) embedded in the fabric/straw material slots
  * BVH triangle-overlap self-check across 7 poses mirroring the runtime state machine
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler
from mathutils.bvhtree import BVHTree

ASSET_DIR = r"d:\VILLIA\public\assets\dreamcore"
OUT_GLB = os.path.join(ASSET_DIR, "lake_wanderer.glb")
LINEN_JPG = os.path.join(ASSET_DIR, "wanderer_linen.jpg")
STRAW_JPG = os.path.join(ASSET_DIR, "wanderer_straw.jpg")
RENDER_DIR = os.environ.get(
    "WANDERER_RENDER_DIR",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "_renders"),
)
CHECK_ONLY = os.environ.get("WANDERER_CHECK_ONLY", "0") == "1"
os.makedirs(RENDER_DIR, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# =========================================================================
# 0. Materials (independent slots; fabric/straw reuse the Nano Banana textures)
# =========================================================================
_img_cache = {}


def load_img(path):
    if path not in _img_cache:
        _img_cache[path] = bpy.data.images.load(path, check_existing=True) if os.path.exists(path) else None
    return _img_cache[path]


def make_mat(name, rgba, roughness=0.88, metallic=0.0, tex_path=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    img = load_img(tex_path) if tex_path else None
    if img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        mix.inputs[6].default_value = rgba
        nt.links.new(tex.outputs["Color"], mix.inputs[7])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    return mat


MAT_COAT = make_mat("Mat_Coat", (0.42, 0.61, 0.74, 1.0), 0.89, tex_path=LINEN_JPG)
MAT_SHIRT = make_mat("Mat_Shirt", (0.97, 0.95, 0.90, 1.0), 0.88, tex_path=LINEN_JPG)
MAT_TROUSERS = make_mat("Mat_Trousers", (0.80, 0.76, 0.67, 1.0), 0.90, tex_path=LINEN_JPG)
MAT_STRAW = make_mat("Mat_Straw", (0.95, 0.88, 0.70, 1.0), 0.88, tex_path=STRAW_JPG)
MAT_RIBBON = make_mat("Mat_Ribbon", (0.19, 0.36, 0.54, 1.0), 0.86, tex_path=LINEN_JPG)
MAT_HAIR = make_mat("Mat_Hair", (0.27, 0.18, 0.13, 1.0), 0.87)
MAT_SKIN = make_mat("Mat_Skin", (0.97, 0.86, 0.78, 1.0), 0.84)
MAT_BASKET = make_mat("Mat_Basket", (0.80, 0.62, 0.40, 1.0), 0.91, tex_path=STRAW_JPG)
MAT_LEATHER = make_mat("Mat_Leather", (0.33, 0.22, 0.15, 1.0), 0.85)
MAT_DAFF_STEM = make_mat("Mat_DaffodilStem", (0.28, 0.54, 0.20, 1.0), 0.85)
MAT_DAFF_PETAL = make_mat("Mat_DaffodilPetal", (0.99, 0.80, 0.10, 1.0), 0.85)
MAT_DAFF_CORONA = make_mat("Mat_DaffodilCorona", (0.96, 0.48, 0.02, 1.0), 0.85)


def make_empty(name, loc, parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = 0.08
    obj.location = loc
    scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def finalize_mesh(name, bm, mat, parent, loc=(0, 0, 0), rot=(0, 0, 0), uv_scale=2.5):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.02, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)
    if mesh.uv_layers.active:
        for loop in mesh.uv_layers.active.data:
            loop.uv.x *= uv_scale
            loop.uv.y *= uv_scale
    return obj


def build_lofted_tube(stations, segs=16, cap_top=True, cap_bottom=True):
    bm = bmesh.new()
    rings = []
    for st in stations:
        cx, cy, cz = st['center']
        rx, ry = st['rx'], st['ry']
        rot_m = Euler((st.get('rot_x', 0.0), st.get('rot_y', 0.0), 0.0), 'XYZ').to_matrix()
        p_amp = st.get('pleat_amp', 0.0)
        p_n = st.get('pleat_n', 6)
        p_phase = st.get('pleat_phase', 0.0)
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            pleat = 1.0 + p_amp * math.cos(ang * p_n + p_phase)
            lv = Vector((math.cos(ang) * rx * pleat, math.sin(ang) * ry * pleat, 0.0))
            ring.append(bm.verts.new(Vector((cx, cy, cz)) + rot_m @ lv))
        rings.append(ring)
    for r_idx in range(len(rings) - 1):
        r0, r1 = rings[r_idx], rings[r_idx + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    if cap_bottom:
        c0 = sum((v.co for v in rings[0]), Vector()) / segs
        vc = bm.verts.new(c0)
        for i in range(segs):
            bm.faces.new((rings[0][(i + 1) % segs], rings[0][i], vc))
    if cap_top:
        ct = sum((v.co for v in rings[-1]), Vector()) / segs
        vc = bm.verts.new(ct)
        for i in range(segs):
            bm.faces.new((rings[-1][i], rings[-1][(i + 1) % segs], vc))
    return bm


def section_at(stations, z):
    """Linear interpolation of (cy, rx, ry) of a lofted tube at height z (stations ascending in z)."""
    zs = [s['center'][2] for s in stations]
    if z <= zs[0]:
        s = stations[0]
        return s['center'][1], s['rx'], s['ry']
    for a, b in zip(stations, stations[1:]):
        za, zb = a['center'][2], b['center'][2]
        if za <= z <= zb:
            t = (z - za) / max(1e-6, zb - za)
            return lerp(a['center'][1], b['center'][1], t), lerp(a['rx'], b['rx'], t), lerp(a['ry'], b['ry'], t)
    s = stations[-1]
    return s['center'][1], s['rx'], s['ry']


def strip_mesh(points, normals, half_w, half_t):
    """Closed rectangular ribbon/strap along a polyline (normals = thickness direction)."""
    bm = bmesh.new()
    rows = []
    n = len(points)
    for i, (p, nrm) in enumerate(zip(points, normals)):
        tan = (points[min(n - 1, i + 1)] - points[max(0, i - 1)]).normalized()
        nrm = (nrm - tan * nrm.dot(tan)).normalized()
        side = tan.cross(nrm).normalized()
        hw = half_w[i] if isinstance(half_w, (list, tuple)) else half_w
        rows.append([
            bm.verts.new(p - side * hw - nrm * half_t),
            bm.verts.new(p + side * hw - nrm * half_t),
            bm.verts.new(p + side * hw + nrm * half_t),
            bm.verts.new(p - side * hw + nrm * half_t),
        ])
    for i in range(n - 1):
        for j in range(4):
            nj = (j + 1) % 4
            bm.faces.new((rows[i][j], rows[i][nj], rows[i + 1][nj], rows[i + 1][j]))
    bm.faces.new(tuple(reversed(rows[0])))
    bm.faces.new(tuple(rows[-1]))
    return bm


# =========================================================================
# 1. Root & articulated joint hierarchy (Blender: +Z up, -Y front)
# =========================================================================
root = make_empty("WandererRoot", (0.0, 0.0, 0.0))
legL = make_empty("legL", (+0.095, 0.0, 0.48), parent=root)
legR = make_empty("legR", (-0.095, 0.0, 0.48), parent=root)
torso = make_empty("torso", (0.0, 0.0, 0.48), parent=root)
armL = make_empty("armL", (+0.195, 0.01, 0.41), parent=torso)
armR = make_empty("armR", (-0.195, 0.01, 0.41), parent=torso)
head = make_empty("head", (0.0, -0.005, 0.48), parent=torso)

HAT_PIVOT = Vector((0.0, -0.004, 0.278))
HAT_TILT = Euler((-0.09, 0.04, 0.0), 'XYZ').to_matrix()
HAT_TILT_INV = HAT_TILT.inverted()

# Basket rides on the outer right-BACK hip: far enough behind the right hand that even the
# back-swing (+0.15 rad) and sit poses keep >2.5 cm clearance.
basket = make_empty("basket", (-0.292, +0.150, 0.060), parent=torso)
basketFlowers = make_empty("basketFlowers", (-0.022, -0.022, 0.078), parent=basket)

# =========================================================================
# 2. Legs & boots
# =========================================================================
def build_leg_and_boot(side_name, parent_node):
    trouser_stations = [
        {'center': (0.0, 0.0, +0.03), 'rx': 0.064, 'ry': 0.070},
        {'center': (0.0, -0.004, -0.06), 'rx': 0.074, 'ry': 0.074, 'pleat_amp': 0.03, 'pleat_n': 5},
        {'center': (0.0, -0.008, -0.16), 'rx': 0.068, 'ry': 0.068, 'pleat_amp': 0.035, 'pleat_n': 5},
        {'center': (0.0, -0.004, -0.25), 'rx': 0.058, 'ry': 0.060},
        {'center': (0.0, -0.002, -0.275), 'rx': 0.050, 'ry': 0.052},
    ]
    finalize_mesh(f"{side_name}_Trouser", build_lofted_tube(trouser_stations, segs=10), MAT_TROUSERS, parent_node, uv_scale=2.2)
    boot_stations = [
        {'center': (0.0, 0.0, -0.255), 'rx': 0.053, 'ry': 0.055},
        {'center': (0.0, -0.004, -0.33), 'rx': 0.051, 'ry': 0.056},
        {'center': (0.0, -0.014, -0.39), 'rx': 0.056, 'ry': 0.072},
        {'center': (0.0, -0.032, -0.435), 'rx': 0.062, 'ry': 0.098},
        {'center': (0.0, -0.035, -0.468), 'rx': 0.064, 'ry': 0.104},
        {'center': (0.0, -0.035, -0.480), 'rx': 0.060, 'ry': 0.100},
    ]
    finalize_mesh(f"{side_name}_Boot", build_lofted_tube(boot_stations, segs=10), MAT_LEATHER, parent_node, uv_scale=1.8)


build_leg_and_boot("LegL", legL)
build_leg_and_boot("LegR", legR)

# =========================================================================
# 3. Torso: nested shirt < scarf < coat collar (no intersecting caps), projected strap
# =========================================================================
shirt_stations = [
    {'center': (0.0, -0.004, 0.16), 'rx': 0.126, 'ry': 0.098},
    {'center': (0.0, -0.004, 0.27), 'rx': 0.132, 'ry': 0.098},
    {'center': (0.0, -0.004, 0.36), 'rx': 0.124, 'ry': 0.096},
    {'center': (0.0, -0.004, 0.42), 'rx': 0.090, 'ry': 0.084},
    {'center': (0.0, -0.004, 0.465), 'rx': 0.066, 'ry': 0.066},
    {'center': (0.0, -0.002, 0.495), 'rx': 0.058, 'ry': 0.058},
]
finalize_mesh("Torso_InnerShirt", build_lofted_tube(shirt_stations, segs=14, cap_top=False), MAT_SHIRT, torso, uv_scale=2.5)

COAT_STATIONS = [
    {'center': (0.0, +0.004, -0.155), 'rx': 0.264, 'ry': 0.242, 'pleat_amp': 0.055, 'pleat_n': 8, 'pleat_phase': 0.39},
    {'center': (0.0, +0.004, -0.085), 'rx': 0.232, 'ry': 0.210, 'pleat_amp': 0.045, 'pleat_n': 8, 'pleat_phase': 0.39},
    {'center': (0.0, +0.003, -0.010), 'rx': 0.194, 'ry': 0.172, 'pleat_amp': 0.025, 'pleat_n': 8, 'pleat_phase': 0.39},
    {'center': (0.0, +0.003, +0.07), 'rx': 0.156, 'ry': 0.124},
    {'center': (0.0, +0.006, +0.18), 'rx': 0.160, 'ry': 0.124},
    {'center': (0.0, +0.012, +0.29), 'rx': 0.172, 'ry': 0.124},
    {'center': (0.0, +0.010, +0.385), 'rx': 0.176, 'ry': 0.120},
    {'center': (0.0, +0.002, +0.428), 'rx': 0.128, 'ry': 0.104},
]
finalize_mesh("Torso_SpringCoat", build_lofted_tube(COAT_STATIONS, segs=20, cap_top=False, cap_bottom=False), MAT_COAT, torso, uv_scale=2.8)

finalize_mesh("Torso_Belt", build_lofted_tube([
    {'center': (0.0, 0.003, 0.058), 'rx': 0.163, 'ry': 0.131},
    {'center': (0.0, 0.003, 0.088), 'rx': 0.162, 'ry': 0.130},
], segs=16, cap_top=False, cap_bottom=False), MAT_LEATHER, torso, uv_scale=1.6)

# Scarf ring: sits inside the coat collar opening and rises above it, hugging the neck (open ring, no caps)
finalize_mesh("Torso_NeckScarf", build_lofted_tube([
    {'center': (0.0, -0.004, 0.414), 'rx': 0.100, 'ry': 0.092},
    {'center': (0.0, -0.006, 0.450), 'rx': 0.094, 'ry': 0.088},
    {'center': (0.0, -0.004, 0.478), 'rx': 0.078, 'ry': 0.076},
], segs=14, cap_top=False, cap_bottom=False), MAT_RIBBON, torso, uv_scale=1.8)

# Cravat tie hanging in front of the coat collar (outside coat front surface)
cravat_pts, cravat_n, cravat_w = [], [], []
for i in range(6):
    t = i / 5
    z = lerp(0.432, 0.250, t)
    cy, rx, ry = section_at(COAT_STATIONS, z)
    y = cy - ry - 0.012 - 0.004 * math.sin(t * math.pi)
    if z > 0.40:
        y = min(y, -0.098 - 0.012)
    cravat_pts.append(Vector((0.004 * math.sin(t * 3.0), y, z)))
    cravat_n.append(Vector((0.0, -1.0, 0.0)))
    cravat_w.append(0.016 + 0.020 * math.sin(min(1.0, t * 1.3) * math.pi * 0.85))
finalize_mesh("Torso_ScarfTie", strip_mesh(cravat_pts, cravat_n, cravat_w, 0.004), MAT_RIBBON, torso, uv_scale=1.5)

# Crossbody strap: right hip -> diagonally across the chest (OVER the cravat) -> over the collar between
# scarf and sleeve cap -> diagonally down the back -> right hip. Every point is placed on the coat surface
# inflated by a clearance offset, so it never sinks into the coat, belt, or scarf tie.
STRAP_X_TOP, STRAP_Z_HIP, STRAP_Z_TOP = 0.112, 0.098, 0.428


def strap_off(x, front):
    return 0.017 + (0.028 * math.exp(-(x / 0.075) ** 2) if front else 0.0)


def strap_on_coat(t, front):
    z = lerp(STRAP_Z_HIP, STRAP_Z_TOP, t)
    cy, rx, ry = section_at(COAT_STATIONS, z)
    x_hip = -(rx + 0.017)
    x = lerp(x_hip, STRAP_X_TOP, t)
    off = strap_off(x, front)
    k = max(0.0, 1.0 - (x / (rx + off)) ** 2)
    y = cy + (-(ry + off) if front else (ry + off)) * math.sqrt(k)
    n = Vector((x / (rx + off) ** 2, (y - cy) / (ry + off) ** 2, 0.0)).normalized()
    return Vector((x, y, z)), n


strap_pts, strap_n = [], []
for i in range(11):
    p, n = strap_on_coat(i / 10, True)
    strap_pts.append(p)
    strap_n.append(n)
cy_top, rx_top, ry_top = section_at(COAT_STATIONS, STRAP_Z_TOP)
y_front, y_back = strap_pts[-1].y, strap_on_coat(1.0, False)[0].y
for j in range(1, 6):  # arc over the collar
    th = -math.pi * 0.5 + math.pi * (j / 6)
    y = lerp(y_front, y_back, 0.5 + 0.5 * math.sin(th))
    z = STRAP_Z_TOP + 0.022 * math.cos(th)
    strap_pts.append(Vector((STRAP_X_TOP, y, z)))
    strap_n.append(Vector((0.0, math.sin(th) * 0.6, math.cos(th) + 0.2)).normalized())
for i in range(10, -1, -1):
    p, n = strap_on_coat(i / 10, False)
    strap_pts.append(p)
    strap_n.append(n)
finalize_mesh("Torso_BasketStrap", strip_mesh(strap_pts, strap_n, 0.0085, 0.004), MAT_LEATHER, torso, uv_scale=2.0)

# =========================================================================
# 4. Arms
# =========================================================================
def build_arm(side_name, sign_x, parent_node):
    fwd_extra = -0.036 if sign_x < 0 else 0.0
    out_extra = -0.008 if sign_x < 0 else 0.0
    cap = [
        {'center': (-sign_x * 0.01, 0.0, +0.025), 'rx': 0.055, 'ry': 0.058},
        {'center': (sign_x * 0.016, -0.008, -0.045), 'rx': 0.062, 'ry': 0.064},
        {'center': (sign_x * (0.024 + out_extra * 0.4), -0.018 + fwd_extra * 0.4, -0.135), 'rx': 0.056, 'ry': 0.058},
        {'center': (sign_x * (0.026 + out_extra * 0.5), -0.022 + fwd_extra * 0.5, -0.155), 'rx': 0.050, 'ry': 0.052},
    ]
    finalize_mesh(f"{side_name}_UpperSleeve", build_lofted_tube(cap, segs=10), MAT_COAT, parent_node, uv_scale=2.0)
    fore = [
        {'center': (sign_x * (0.026 + out_extra * 0.5), -0.020 + fwd_extra * 0.5, -0.145), 'rx': 0.048, 'ry': 0.050},
        {'center': (sign_x * (0.030 + out_extra * 0.8), -0.040 + fwd_extra * 0.8, -0.225), 'rx': 0.055, 'ry': 0.057, 'pleat_amp': 0.04, 'pleat_n': 5},
        {'center': (sign_x * (0.026 + out_extra), -0.058 + fwd_extra, -0.285), 'rx': 0.045, 'ry': 0.047},
        {'center': (sign_x * (0.022 + out_extra), -0.065 + fwd_extra, -0.312), 'rx': 0.034, 'ry': 0.036},
    ]
    finalize_mesh(f"{side_name}_ForeSleeve", build_lofted_tube(fore, segs=10), MAT_SHIRT, parent_node, uv_scale=2.0)
    hand = [
        {'center': (sign_x * (0.020 + out_extra), -0.065 + fwd_extra, -0.308), 'rx': 0.028, 'ry': 0.030},
        {'center': (sign_x * (0.018 + out_extra), -0.075 + fwd_extra, -0.345), 'rx': 0.033, 'ry': 0.038},
        {'center': (sign_x * (0.015 + out_extra), -0.080 + fwd_extra, -0.376), 'rx': 0.020, 'ry': 0.024},
    ]
    finalize_mesh(f"{side_name}_Hand", build_lofted_tube(hand, segs=10), MAT_SKIN, parent_node, uv_scale=1.2)


build_arm("ArmL", +1.0, armL)
build_arm("ArmR", -1.0, armR)

# =========================================================================
# 5. Wicker basket + 2 daffodils
# =========================================================================
basket_stations = [
    {'center': (0.0, 0.0, -0.085), 'rx': 0.052, 'ry': 0.064},
    {'center': (0.0, 0.0, -0.058), 'rx': 0.076, 'ry': 0.094, 'pleat_amp': 0.035, 'pleat_n': 10},
    {'center': (0.0, 0.0, -0.028), 'rx': 0.082, 'ry': 0.102, 'pleat_amp': 0.035, 'pleat_n': 10, 'pleat_phase': math.pi / 10},
    {'center': (0.0, 0.0, +0.005), 'rx': 0.088, 'ry': 0.110, 'pleat_amp': 0.035, 'pleat_n': 10},
    {'center': (0.0, 0.0, +0.038), 'rx': 0.085, 'ry': 0.106, 'pleat_amp': 0.035, 'pleat_n': 10, 'pleat_phase': math.pi / 10},
    {'center': (0.0, 0.0, +0.062), 'rx': 0.080, 'ry': 0.100},
    {'center': (0.0, 0.0, +0.078), 'rx': 0.092, 'ry': 0.116, 'pleat_amp': 0.03, 'pleat_n': 12},
    {'center': (0.0, 0.0, +0.066), 'rx': 0.068, 'ry': 0.086},
]
BASKET_ROT = (0.06, -0.22, 0.18)
finalize_mesh("Basket_Body", build_lofted_tube(basket_stations, segs=14), MAT_BASKET, basket, rot=BASKET_ROT, uv_scale=2.6)

bm_handle = bmesh.new()
h_rings = []
for i in range(11):
    ang = (i / 10) * math.pi
    cy = math.cos(ang) * 0.088
    cz = 0.072 + math.sin(ang) * 0.080
    ring = []
    for j in range(6):
        ja = (j / 6) * math.tau
        ring.append(bm_handle.verts.new(Vector((
            math.cos(ja) * 0.012,
            cy + math.sin(ja) * 0.012 * (-math.cos(ang)),
            cz + math.sin(ja) * 0.012 * math.sin(ang),
        ))))
    h_rings.append(ring)
for i in range(10):
    for j in range(6):
        nj = (j + 1) % 6
        bm_handle.faces.new((h_rings[i][j], h_rings[i][nj], h_rings[i + 1][nj], h_rings[i + 1][j]))
finalize_mesh("Basket_Handle", bm_handle, MAT_BASKET, basket, rot=BASKET_ROT, uv_scale=1.8)


def build_mini_daffodil(idx, base_offset, tilt_euler):
    rot_m = Euler(tilt_euler, 'XYZ').to_matrix()
    base_v = Vector(base_offset)
    bm_st = build_lofted_tube([
        {'center': (0.0, 0.0, -0.045), 'rx': 0.008, 'ry': 0.008},
        {'center': (0.0, -0.008, 0.040), 'rx': 0.007, 'ry': 0.007},
        {'center': (0.0, -0.020, 0.122), 'rx': 0.006, 'ry': 0.006},
    ], segs=5)
    for v in bm_st.verts:
        v.co = base_v + (rot_m @ v.co)
    finalize_mesh(f"BasketDaffodil_{idx}_Stem", bm_st, MAT_DAFF_STEM, basketFlowers, uv_scale=1.0)

    head_pos = base_v + (rot_m @ Vector((0.0, -0.022, 0.125)))
    head_rot = rot_m @ Euler((0.46, 0.0, 0.0), 'XYZ').to_matrix()
    bm_pt = bmesh.new()
    for p_i in range(6):
        pa = (p_i / 6.0) * math.tau + 0.2
        ca, sa = math.cos(pa), math.sin(pa)
        rx_v, ry_v = -sa, ca
        p_len = 0.060 if p_i % 2 == 0 else 0.055
        p_wid = 0.023
        pts_local = [
            Vector((0.0, 0.0, 0.0)),
            Vector((ca * p_len * 0.48 - rx_v * p_wid, sa * p_len * 0.48 - ry_v * p_wid, -0.009)),
            Vector((ca * p_len, sa * p_len, -0.015)),
            Vector((ca * p_len * 0.48 + rx_v * p_wid, sa * p_len * 0.48 + ry_v * p_wid, -0.009)),
        ]
        vs = [bm_pt.verts.new(head_pos + (head_rot @ lp)) for lp in pts_local]
        bm_pt.faces.new((vs[0], vs[1], vs[2], vs[3]))
    finalize_mesh(f"BasketDaffodil_{idx}_Petals", bm_pt, MAT_DAFF_PETAL, basketFlowers, uv_scale=1.0)

    bm_co = bmesh.new()
    c_rings = []
    for r_z, r_rad, ruf in [(0.0, 0.011, 0.0), (-0.020, 0.017, 0.0), (-0.038, 0.026, 0.003)]:
        ring = []
        for j in range(7):
            ja = (j / 7.0) * math.tau
            rr = r_rad + math.sin(j * 3.0) * ruf
            ring.append(bm_co.verts.new(head_pos + (head_rot @ Vector((math.cos(ja) * rr, math.sin(ja) * rr, r_z)))))
        c_rings.append(ring)
    for ri in range(2):
        for j in range(7):
            nj = (j + 1) % 7
            bm_co.faces.new((c_rings[ri][j], c_rings[ri][nj], c_rings[ri + 1][nj], c_rings[ri + 1][j]))
    vc = bm_co.verts.new(head_pos)
    for j in range(7):
        bm_co.faces.new((c_rings[0][(j + 1) % 7], c_rings[0][j], vc))
    finalize_mesh(f"BasketDaffodil_{idx}_Corona", bm_co, MAT_DAFF_CORONA, basketFlowers, uv_scale=1.0)


build_mini_daffodil(1, (-0.032, -0.020, 0.004), (0.30, -0.46, 0.25))
build_mini_daffodil(2, (-0.004, +0.022, -0.004), (0.10, -0.30, -0.14))

# =========================================================================
# 6. Head, rounded bob hair, hollow straw hat, ribbon (brim tie + free tails)
# =========================================================================
HEAD_STATIONS = [
    {'center': (0.0, +0.005, -0.015), 'rx': 0.052, 'ry': 0.052},
    {'center': (0.0, +0.003, +0.038), 'rx': 0.050, 'ry': 0.050},
    {'center': (0.0, -0.010, +0.065), 'rx': 0.112, 'ry': 0.122},
    {'center': (0.0, -0.014, +0.125), 'rx': 0.148, 'ry': 0.154},
    {'center': (0.0, -0.008, +0.188), 'rx': 0.150, 'ry': 0.154},
    {'center': (0.0, -0.002, +0.246), 'rx': 0.128, 'ry': 0.132},
    {'center': (0.0, +0.002, +0.282), 'rx': 0.072, 'ry': 0.074},
]
bm_head = build_lofted_tube(HEAD_STATIONS, segs=16)
for v in bm_head.verts:  # small nose
    if v.co.y < -0.12 and abs(v.co.x) < 0.035 and 0.11 < v.co.z < 0.165:
        w = (1.0 - abs(v.co.x) / 0.035) * (1.0 - abs(v.co.z - 0.136) / 0.03)
        if w > 0:
            v.co.y -= 0.016 * w
bm_head.normal_update()
SKIN_BVH = BVHTree.FromBMesh(bm_head)  # head-local skin, used to grow the hair as a true offset shell
finalize_mesh("Head_Skin", bm_head, MAT_SKIN, head, uv_scale=1.5)

for side_s, ex in [("L", +0.054), ("R", -0.054)]:
    bm_eye = bmesh.new()
    bmesh.ops.create_uvsphere(bm_eye, u_segments=8, v_segments=6, radius=0.015)
    for v in bm_eye.verts:
        v.co.y *= 0.45
        v.co.z *= 1.25
        v.co += Vector((ex, -0.150, 0.146))
    finalize_mesh(f"Head_Eye_{side_s}", bm_eye, MAT_HAIR, head, uv_scale=1.0)

# ---- hollow straw hat ----
HAT_SEGS = 18


def hat_wave(ang, amp):
    return math.cos(ang * 2.0 + 0.4) * amp * 0.42


def hat_pt(rad, hz, amp, ang):
    lp = Vector((math.cos(ang) * rad, math.sin(ang) * rad * 1.03, hz + hat_wave(ang, amp)))
    return HAT_PIVOT + HAT_TILT @ lp


HAT_OUTER = [(0.352, -0.012, 0.030), (0.349, 0.004, 0.030), (0.270, 0.014, 0.018), (0.196, 0.018, 0.005),
             (0.186, 0.065, 0.0), (0.174, 0.115, 0.0), (0.132, 0.146, 0.0), (0.062, 0.158, 0.0)]
HAT_UNDER = [(0.339, -0.015, 0.030), (0.260, -0.002, 0.018), (0.188, 0.004, 0.005)]
HAT_INNER = [(0.178, 0.010, 0.0), (0.172, 0.110, 0.0)]
HAT_CROWN_INNER_MIN_R = 0.172

bm_hat = bmesh.new()
profile = list(reversed(HAT_INNER)) + list(reversed(HAT_UNDER)) + HAT_OUTER
rings = [[bm_hat.verts.new(hat_pt(r, z, a, (i / HAT_SEGS) * math.tau)) for i in range(HAT_SEGS)] for (r, z, a) in profile]
for ri in range(len(rings) - 1):
    for i in range(HAT_SEGS):
        ni = (i + 1) % HAT_SEGS
        bm_hat.faces.new((rings[ri][i], rings[ri][ni], rings[ri + 1][ni], rings[ri + 1][i]))
vc_top = bm_hat.verts.new(HAT_PIVOT + HAT_TILT @ Vector((0.0, 0.0, 0.162)))
vc_ceil = bm_hat.verts.new(HAT_PIVOT + HAT_TILT @ Vector((0.0, 0.0, 0.118)))
for i in range(HAT_SEGS):
    ni = (i + 1) % HAT_SEGS
    bm_hat.faces.new((rings[-1][i], rings[-1][ni], vc_top))
    bm_hat.faces.new((rings[0][ni], rings[0][i], vc_ceil))
finalize_mesh("Head_StrawHat", bm_hat, MAT_STRAW, head, uv_scale=3.2)

bm_band = bmesh.new()
band_rings = [[bm_band.verts.new(hat_pt(r, z, 0.0, (i / HAT_SEGS) * math.tau)) for i in range(HAT_SEGS)]
              for (r, z) in [(0.200, 0.029), (0.196, 0.044), (0.191, 0.060)]]
for ri in range(2):
    for i in range(HAT_SEGS):
        ni = (i + 1) % HAT_SEGS
        bm_band.faces.new((band_rings[ri][i], band_rings[ri][ni], band_rings[ri + 1][ni], band_rings[ri + 1][i]))
finalize_mesh("Head_HatBand", bm_band, MAT_RIBBON, head, uv_scale=2.0)


def clamp_inside_hat(p, limit):
    """Keep a head-local point inside the hat crown opening (and under the brim plane)."""
    q = HAT_TILT_INV @ (p - HAT_PIVOT)
    if q.z > -0.050:
        r = math.hypot(q.x, q.y / 1.03)
        if r > limit:
            s = limit / r
            q.x *= s
            q.y *= s
        q.z = min(q.z, 0.100)
        return HAT_PIVOT + HAT_TILT @ q
    return p


def skin_radius(z):
    if z > 0.282:
        k = max(0.0, 1.0 - (z - 0.282) / 0.030)
        cy, rx, ry = section_at(HEAD_STATIONS, 0.282)
        return cy, rx * k, ry * k
    return section_at(HEAD_STATIONS, max(z, 0.125))


# ---- rounded bob hair: offset shell grown along rays from the skull centre (inner = skin hit + 7 mm) ----
# Lower two rows form a straight hanging bob curtain at the widest skull radius (never hugging the jaw/neck).
bm_hair = bmesh.new()
U_SEGS = 16
ANG_START, ANG_END = -0.16 * math.pi, 1.16 * math.pi
HAIR_C = Vector((0.0, -0.006, 0.150))
HAIR_ROWS = [  # (kind, z-or-elevation, thickness, extra bob volume, arc trim, inner tuck)
    ('curtain', 0.050, 0.016, 0.008, 0.16, 0.0),
    ('curtain', 0.100, 0.022, 0.014, 0.08, 0.0),
    ('sph', 0.00, 0.024, 0.012, 0.03, 0.0),
    ('sph', 0.34, 0.022, 0.008, -0.04, 0.0),
    ('sph', 0.66, 0.018, 0.004, -0.14, 0.0),
    ('sph', 0.96, 0.014, 0.0, -0.26, 0.0),
    ('sph', 1.22, 0.012, 0.0, -0.40, 0.0),
    ('sph', 1.45, 0.010, 0.0, -0.50, 0.0),
]
HAIR_LIMIT = HAT_CROWN_INNER_MIN_R - 0.006


def skin_dist(direction):
    loc, _n, _i, dist = SKIN_BVH.ray_cast(HAIR_C, direction)
    return dist if loc is not None else 0.03


outer_rows, inner_rows = [], []
for kind, val, thick, bob, trim, tuck in HAIR_ROWS:
    o_row, i_row = [], []
    a0, a1 = ANG_START + trim, ANG_END - trim
    for iu in range(U_SEGS + 1):
        tu = iu / U_SEGS
        ang = a0 + (a1 - a0) * tu
        ca, sa = math.cos(ang), math.sin(ang)
        edge = math.sin(tu * math.pi) ** 0.6
        wave = 1.0 + 0.018 * math.sin(tu * math.pi * 7.0)
        t_here = (0.008 + (thick - 0.008) * edge) + bob * edge
        if kind == 'curtain':
            hdir = Vector((ca, sa, 0.0))
            r_in = skin_dist(hdir) + 0.009 + tuck * edge
            base = Vector((HAIR_C.x, HAIR_C.y, val))
            ip = base + hdir * r_in
            op = base + hdir * ((r_in + t_here) * wave)
        else:
            d = Vector((math.cos(val) * ca, math.cos(val) * sa, math.sin(val)))
            r_in = skin_dist(d) + 0.009
            ip = HAIR_C + d * r_in
            op = HAIR_C + d * ((r_in + t_here) * wave)
        op = clamp_inside_hat(op, HAIR_LIMIT)
        ip = clamp_inside_hat(ip, HAIR_LIMIT - 0.004)
        o_row.append(bm_hair.verts.new(op))
        i_row.append(bm_hair.verts.new(ip))
    outer_rows.append(o_row)
    inner_rows.append(i_row)
NL = len(HAIR_ROWS)
for lv in range(NL - 1):
    for iu in range(U_SEGS):
        bm_hair.faces.new((outer_rows[lv][iu], outer_rows[lv][iu + 1], outer_rows[lv + 1][iu + 1], outer_rows[lv + 1][iu]))
        bm_hair.faces.new((inner_rows[lv][iu + 1], inner_rows[lv][iu], inner_rows[lv + 1][iu], inner_rows[lv + 1][iu + 1]))
    bm_hair.faces.new((inner_rows[lv][0], outer_rows[lv][0], outer_rows[lv + 1][0], inner_rows[lv + 1][0]))
    bm_hair.faces.new((outer_rows[lv][U_SEGS], inner_rows[lv][U_SEGS], inner_rows[lv + 1][U_SEGS], outer_rows[lv + 1][U_SEGS]))
for iu in range(U_SEGS):
    bm_hair.faces.new((inner_rows[0][iu], inner_rows[0][iu + 1], outer_rows[0][iu + 1], outer_rows[0][iu]))
    bm_hair.faces.new((outer_rows[-1][iu], outer_rows[-1][iu + 1], inner_rows[-1][iu + 1], inner_rows[-1][iu]))

# soft swept bangs: closed thin shell over the forehead (skin + 6..15 mm)
BANG_SEGS = 8
bang_o, bang_i = [], []
for be, drop in [(0.30, 0.07), (0.56, 0.0), (0.82, 0.0)]:
    ro, ri = [], []
    for ib in range(BANG_SEGS + 1):
        tb = ib / BANG_SEGS
        ang = math.pi * (1.10 + 0.80 * tb)
        e = be - math.sin(tb * math.pi) * drop
        d = Vector((math.cos(e) * math.cos(ang), math.cos(e) * math.sin(ang), math.sin(e)))
        sd = skin_dist(d)
        po = HAIR_C + d * (sd + 0.018)
        pi_ = HAIR_C + d * (sd + 0.009)
        ro.append(bm_hair.verts.new(clamp_inside_hat(po, HAIR_LIMIT)))
        ri.append(bm_hair.verts.new(clamp_inside_hat(pi_, HAIR_LIMIT - 0.004)))
    bang_o.append(ro)
    bang_i.append(ri)
for lv in range(2):
    for ib in range(BANG_SEGS):
        bm_hair.faces.new((bang_o[lv][ib], bang_o[lv][ib + 1], bang_o[lv + 1][ib + 1], bang_o[lv + 1][ib]))
        bm_hair.faces.new((bang_i[lv][ib + 1], bang_i[lv][ib], bang_i[lv + 1][ib], bang_i[lv + 1][ib + 1]))
    bm_hair.faces.new((bang_i[lv][0], bang_o[lv][0], bang_o[lv + 1][0], bang_i[lv + 1][0]))
    bm_hair.faces.new((bang_o[lv][BANG_SEGS], bang_i[lv][BANG_SEGS], bang_i[lv + 1][BANG_SEGS], bang_o[lv + 1][BANG_SEGS]))
for ib in range(BANG_SEGS):
    bm_hair.faces.new((bang_i[0][ib], bang_i[0][ib + 1], bang_o[0][ib + 1], bang_o[0][ib]))
    bm_hair.faces.new((bang_o[-1][ib], bang_o[-1][ib + 1], bang_i[-1][ib + 1], bang_i[-1][ib]))
finalize_mesh("Head_Hair", bm_hair, MAT_HAIR, head, uv_scale=2.0)

# ---- ribbon: static tie lying ON the brim (head child) + free tails under the `ribbon` joint ----
RIB_ANG = 0.30 * math.pi  # back-left of the hat (+Y is back)


def brim_top_z(r, ang):
    prof = [(0.196, 0.018, 0.005), (0.270, 0.014, 0.018), (0.349, 0.004, 0.030)]
    for (ra, za, aa), (rb, zb, ab) in zip(prof, prof[1:]):
        if ra <= r <= rb:
            t = (r - ra) / (rb - ra)
            return lerp(za + hat_wave(ang, aa), zb + hat_wave(ang, ab), t)
    return 0.004 + hat_wave(ang, 0.030)


def hat_local(r, z, ang):
    return HAT_PIVOT + HAT_TILT @ Vector((math.cos(ang) * r, math.sin(ang) * r * 1.03, z))


tie_spec = []  # (r, z_hat_local)
for r in [0.205, 0.236, 0.270, 0.305, 0.334, 0.349]:
    tie_spec.append((r, brim_top_z(r, RIB_ANG) + 0.009))
lip_z = -0.012 + hat_wave(RIB_ANG, 0.030)
tie_spec.append((0.365, 0.004 + hat_wave(RIB_ANG, 0.030)))
tie_spec.append((0.370, lip_z - 0.002))
tie_pts = [hat_local(r, z, RIB_ANG) for (r, z) in tie_spec]
tie_n = []
for i, (r, z) in enumerate(tie_spec):
    if r < 0.35:
        tie_n.append(HAT_TILT @ Vector((0, 0, 1)))
    else:
        tie_n.append(HAT_TILT @ Vector((math.cos(RIB_ANG), math.sin(RIB_ANG), 0.4)).normalized())
tie_w = [0.024 - 0.002 * (i / (len(tie_pts) - 1)) for i in range(len(tie_pts))]
finalize_mesh("Ribbon_BrimTie", strip_mesh(tie_pts, tie_n, tie_w, 0.0022), MAT_RIBBON, head, uv_scale=1.6)

# bow knot sitting on the hat band, oriented tangentially
bm_knot = bmesh.new()
bmesh.ops.create_uvsphere(bm_knot, u_segments=8, v_segments=6, radius=0.024)
knot_rot = HAT_TILT @ Euler((0.0, 0.0, RIB_ANG + math.pi * 0.5), 'XYZ').to_matrix()
knot_c = hat_local(0.214, 0.040, RIB_ANG)
for v in bm_knot.verts:
    v.co.x *= 1.5
    v.co.y *= 0.55
    v.co = knot_c + knot_rot @ v.co
finalize_mesh("Ribbon_BowKnot", bm_knot, MAT_RIBBON, head, uv_scale=1.2)

RIBBON_PIVOT = tie_pts[-1].copy()
ribbon = make_empty("ribbon", tuple(RIBBON_PIVOT), parent=head)
outward = Vector((math.cos(RIB_ANG), math.sin(RIB_ANG), 0.0))
tangent = Vector((-math.sin(RIB_ANG), math.cos(RIB_ANG), 0.0))


def build_ribbon_tail(idx, lateral, length, sway_phase):
    pts, nrms, wid = [], [], []
    segs = 7
    for s in range(segs + 1):
        t = s / segs
        drop = length * t
        drift = 0.010 * t + 0.022 * t * t  # falls slightly away from the brim edge (outward)
        sway = math.sin(t * 2.4 + sway_phase) * 0.010 * t
        p = outward * drift + tangent * (lateral * (0.3 + t) + sway) + Vector((0, 0, -drop))
        pts.append(p)
        nrms.append(outward.copy())
        wid.append(0.020 * (1.0 - 0.25 * t))
    finalize_mesh(f"Ribbon_Tail_{idx}", strip_mesh(pts, nrms, wid, 0.0020), MAT_RIBBON, ribbon, uv_scale=1.6)


build_ribbon_tail(1, -0.018, 0.30, 0.0)
build_ribbon_tail(2, +0.020, 0.25, 1.3)

# =========================================================================
# 7. Self-check: triangles, grounding, interpenetration across runtime poses
# =========================================================================
bpy.context.view_layer.update()
total_tris = 0
min_world_z, max_world_z = 999.0, -999.0
tri_by_obj = {}
for obj in scene.objects:
    if obj.type == 'MESH':
        tris = sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
        tri_by_obj[obj.name] = tris
        total_tris += tris
        mw = obj.matrix_world
        for v in obj.data.vertices:
            wz = (mw @ v.co).z
            min_world_z = min(min_world_z, wz)
            max_world_z = max(max_world_z, wz)


def world_bvh(obj):
    mw = obj.matrix_world
    return BVHTree.FromPolygons([mw @ v.co for v in obj.data.vertices], [tuple(p.vertices) for p in obj.data.polygons])


def obj_by(name):
    return bpy.data.objects[name]


ARM_R = ["ArmR_Hand", "ArmR_ForeSleeve", "ArmR_UpperSleeve"]
BASKET = ["Basket_Body", "Basket_Handle", "BasketDaffodil_1_Petals", "BasketDaffodil_2_Petals",
          "BasketDaffodil_1_Corona", "BasketDaffodil_2_Corona"]
RIBBONS = ["Ribbon_Tail_1", "Ribbon_Tail_2", "Ribbon_BrimTie", "Ribbon_BowKnot"]
CLIP_PAIRS = [(a, b) for a in ARM_R for b in BASKET]
CLIP_PAIRS += [(r, b) for r in RIBBONS for b in ["Head_Hair", "Head_StrawHat", "Head_Skin", "Torso_SpringCoat", "Torso_NeckScarf"]]
CLIP_PAIRS += [("Head_Hair", b) for b in ["Head_Skin", "Head_StrawHat", "Head_HatBand", "Torso_NeckScarf", "Torso_SpringCoat",
                                          "Torso_InnerShirt", "Head_Eye_L", "Head_Eye_R"]]
CLIP_PAIRS += [("Head_Skin", "Head_StrawHat"), ("Head_HatBand", "Head_StrawHat"),
               ("Torso_InnerShirt", "Torso_SpringCoat"), ("Torso_NeckScarf", "Torso_SpringCoat"),
               ("Head_Skin", "Torso_NeckScarf"), ("Head_Skin", "Torso_SpringCoat"), ("Torso_ScarfTie", "Torso_SpringCoat"),
               ("Torso_BasketStrap", "Torso_SpringCoat"), ("Torso_BasketStrap", "Torso_NeckScarf"),
               ("Torso_BasketStrap", "ArmL_UpperSleeve"), ("Torso_BasketStrap", "Torso_ScarfTie"),
               ("Torso_BasketStrap", "Torso_Belt"), ("Torso_BasketStrap", "ArmR_Hand"),
               ("Torso_BasketStrap", "ArmR_ForeSleeve"), ("Torso_BasketStrap", "ArmL_ForeSleeve"),
               ("Torso_BasketStrap", "Basket_Body"), ("Torso_BasketStrap", "Basket_Handle"),
               ("ArmR_Hand", "Torso_SpringCoat"), ("ArmL_Hand", "Torso_SpringCoat"),
               ("Basket_Body", "Torso_SpringCoat"), ("Basket_Body", "LegR_Trouser"), ("Basket_Body", "LegR_Boot"),
               ("LegL_Trouser", "Torso_SpringCoat"), ("LegR_Trouser", "Torso_SpringCoat"),
               ("LegL_Trouser", "LegR_Trouser"), ("LegL_Boot", "LegR_Boot")]
# In `sit` the coat hem is lifted by the runtime hem shader (uHemLift); rigid legs vs rigid skirt is skipped there.
SIT_SKIP = {("LegL_Trouser", "Torso_SpringCoat"), ("LegR_Trouser", "Torso_SpringCoat")}

# Poses mirror the runtime state machine extremes in three.js joint space (x, y, z radians)
POSES = {
    "rest": {},
    "walk_a": {"armR": (-0.18, 0, -0.06), "armL": (0.48, 0, 0.06), "legL": (-0.60, 0, 0), "legR": (0.60, 0, 0),
               "torso": (0.11, -0.07, 0.03), "basket": (0.05, 0, 0.04)},
    "walk_b": {"armR": (0.18, 0, -0.06), "armL": (-0.48, 0, 0.06), "legL": (0.60, 0, 0), "legR": (-0.60, 0, 0),
               "torso": (0.11, 0.07, -0.03), "basket": (-0.05, 0, 0.04)},
    "admire": {"torso": (0.44, 0.06, 0.0), "head": (0.20, 0.12, 0.07), "armL": (-0.94, 0, 0.08),
               "armR": (-0.16, 0, -0.06), "legL": (-0.10, 0, 0), "legR": (0.06, 0, 0), "basket": (-0.18, 0, 0)},
    "sit": {"torso": (-0.11, 0, 0), "head": (0.12, 0.2, 0), "armL": (-0.48, 0, -0.12), "armR": (-0.42, 0, -0.16),
            "legL": (-1.26, 0, 0.09), "legR": (-1.22, 0, -0.09)},
    "look_l": {"head": (0.06, 0.26, 0.04)},
    "look_r_up": {"head": (-0.08, -0.26, -0.04)},
}
JOINTS = ("armR", "armL", "legL", "legR", "torso", "head", "basket")
joint_objs = {n: obj_by(n) for n in JOINTS}
rest_rot = {n: o.rotation_euler.copy() for n, o in joint_objs.items()}
clip_report = []
min_gap = 9.0
for pose_name, pose in POSES.items():
    for n, o in joint_objs.items():
        r = pose.get(n, (0, 0, 0))
        # three/glTF axes: X == Blender X, three Y == Blender Z, three Z == Blender -Y
        o.rotation_euler = Euler((rest_rot[n].x + r[0], rest_rot[n].y - r[2], rest_rot[n].z + r[1]), 'XYZ')
    bpy.context.view_layer.update()
    cache = {}

    def tree(name):
        if name not in cache:
            cache[name] = world_bvh(obj_by(name))
        return cache[name]

    for a, b in CLIP_PAIRS:
        if pose_name == "sit" and (a, b) in SIT_SKIP:
            continue
        hits = len(tree(a).overlap(tree(b)))
        if hits:
            clip_report.append((pose_name, a, b, hits))
    hand = obj_by("ArmR_Hand")
    for bn in ("Basket_Body", "Basket_Handle"):
        bt = tree(bn)
        for v in hand.data.vertices:
            hit = bt.find_nearest(hand.matrix_world @ v.co)
            if hit[0] is not None:
                min_gap = min(min_gap, hit[3])
for n, o in joint_objs.items():
    o.rotation_euler = rest_rot[n]
bpy.context.view_layer.update()

print("=== LAKE WANDERER V4 SELF-CHECK ===")
for rec in clip_report:
    print("CLIP", rec)
print(f"Interpenetration pairs: {len(clip_report)} (checked {len(CLIP_PAIRS)} pairs x {len(POSES)} poses)")
print(f"Right hand -> basket min gap over all poses: {min_gap * 100:.2f} cm")
print(f"Total triangles: {total_tris} (target: 2000..4000)")
print("Tris by object:", sorted(tri_by_obj.items(), key=lambda kv: -kv[1])[:8])
print(f"World Z bounds: min={min_world_z:.4f}m, max={max_world_z:.4f}m")
print("Materials:", sorted({m.name for o in scene.objects if o.type == 'MESH' for m in o.data.materials}))
assert 2000 <= total_tris <= 4000, f"Triangle count {total_tris} outside 2000..4000 budget!"
assert abs(min_world_z) < 0.012, f"Boots not grounded at Z=0 (min_world_z={min_world_z})!"
if CHECK_ONLY:
    raise SystemExit(0)
assert not clip_report, f"Interpenetration detected: {clip_report}"
assert min_gap > 0.025, f"Right hand too close to basket ({min_gap:.3f} m)"

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='JPEG',
    export_extras=False,
)
print(f"Exported GLB to {OUT_GLB} ({os.path.getsize(OUT_GLB)} bytes)")

# =========================================================================
# 8. Front & 3/4 preview renders
# =========================================================================
world = bpy.data.worlds.new("PreviewWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.78, 0.86, 0.92, 1.0)
bg.inputs[1].default_value = 1.1
key = bpy.data.objects.new("KeySun", bpy.data.lights.new("KeySun", type='SUN'))
key.data.energy = 2.6
key.rotation_euler = Euler((math.radians(52), math.radians(-18), math.radians(28)), 'XYZ')
scene.collection.objects.link(key)
rim = bpy.data.objects.new("RimSun", bpy.data.lights.new("RimSun", type='SUN'))
rim.data.energy = 1.4
rim.rotation_euler = Euler((math.radians(65), math.radians(30), math.radians(-145)), 'XYZ')
scene.collection.objects.link(rim)
bpy.ops.mesh.primitive_circle_add(vertices=32, radius=0.45, fill_type='NGON', location=(0, 0, -0.002))
bpy.context.active_object.data.materials.append(make_mat("GroundRef", (0.44, 0.60, 0.34, 1.0), 0.95))

cam = bpy.data.objects.new("CheckCam", bpy.data.cameras.new("CheckCam"))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 1.65
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 16
scene.cycles.use_denoising = False
scene.render.resolution_x = 560
scene.render.resolution_y = 680
scene.render.image_settings.file_format = 'PNG'
for fname, loc, rot in [
    ("wanderer_front.png", (0.0, -2.6, 0.70), (90, 0, 0)),
    ("wanderer_back34.png", (-1.9, 1.7, 0.85), (84, 0, -132)),
]:
    cam.location = loc
    cam.rotation_euler = Euler(tuple(math.radians(a) for a in rot), 'XYZ')
    scene.render.filepath = os.path.join(RENDER_DIR, fname)
    bpy.ops.render.render(write_still=True)
print("Rendered previews to", RENDER_DIR)
