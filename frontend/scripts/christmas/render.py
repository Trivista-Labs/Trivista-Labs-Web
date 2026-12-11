"""Models and renders the Christmas objects for the seasonal theme (src/christmas/).

Everything is built here from simple shapes, so the objects are original and can be changed and
rendered again. Blender is needed only for that: the site uses the finished images.

    blender -b --factory-startup -P scripts/christmas/render.py -- <object> <out folder> [samples] [scale]

Objects: tree, gifts, santa, hat, sprig, bauble-teal, bauble-red, bauble-gold
Then run `npm run christmas:images -- <out folder>` to trim them and place them in src/christmas/assets.
"""

import math
import random
import sys

import bpy
from mathutils import Euler, Matrix, Vector, noise

ARGS = sys.argv[sys.argv.index("--") + 1 :]
OBJECT = ARGS[0]
OUT_DIR = ARGS[1]
SAMPLES = int(ARGS[2]) if len(ARGS) > 2 else 96
SCALE = float(ARGS[3]) if len(ARGS) > 3 else 1.0

random.seed(20261201)
TAU = math.tau
GOLDEN_ANGLE = 2.399963

# The site's teal, and the seasonal palette.
TEAL = "#00D1B2"
RED = "#D62839"
CRANBERRY = "#941D2D"
EVERGREEN = "#145B45"
PINE = "#214C3D"
GOLD = "#F4C95D"


# ---------- Colour and materials ----------


def linear(hex_colour):
    """A hex colour as linear RGBA, which is what Blender's shaders expect."""
    channels = [int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels], 1.0)


def material(name, colour, rough=0.5, metal=0.0, **inputs):
    """A named material, made once and shared."""
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = linear(colour)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    for key, value in inputs.items():
        shader.inputs[key.replace("_", " ")].default_value = value
    return mat


def textured(mat, scale, strength, distance=0.01):
    """Adds a fine surface texture once, such as felt or packed snow."""
    if "textured" in mat:
        return mat
    mat["textured"] = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    coords = nodes.new("ShaderNodeTexCoord")
    grain = nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = scale
    grain.inputs["Detail"].default_value = 4.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    links.new(coords.outputs["Object"], grain.inputs["Vector"])
    links.new(grain.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], nodes["Principled BSDF"].inputs["Normal"])
    return mat


def felt(name, colour):
    return textured(material(name, colour, rough=0.85, Sheen_Weight=0.45, Sheen_Roughness=0.4), 90, 0.35)


def snow_material():
    return textured(material("snow", "#F4FAFC", rough=0.65, Subsurface_Weight=0.4, Subsurface_Scale=0.03), 60, 0.25)


def gold_material():
    return material("gold", "#E9B949", rough=0.22, metal=1.0)


def ribbon_material(name, colour):
    return material(name, colour, rough=0.28, Sheen_Weight=0.3, Coat_Weight=0.4, Coat_Roughness=0.2)


def needle_material():
    """Pine needles: each twig its own green, frosted where the needles face the sky."""
    mat = bpy.data.materials.get("needles")
    if mat:
        return mat
    mat = material("needles", PINE, rough=0.55)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    info = nodes.new("ShaderNodeObjectInfo")
    shades = nodes.new("ShaderNodeValToRGB")
    shades.color_ramp.elements[0].color = linear("#123B2C")
    shades.color_ramp.elements[1].color = linear("#2E6B4C")
    geometry = nodes.new("ShaderNodeNewGeometry")
    split = nodes.new("ShaderNodeSeparateXYZ")
    frost = nodes.new("ShaderNodeMapRange")
    frost.inputs["From Min"].default_value = 0.55
    frost.inputs["From Max"].default_value = 1.0
    frost.inputs["To Max"].default_value = 0.4
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[7].default_value = linear("#E6F3F5")
    links.new(info.outputs["Random"], shades.inputs["Fac"])
    links.new(geometry.outputs["Normal"], split.inputs["Vector"])
    links.new(split.outputs["Z"], frost.inputs["Value"])
    links.new(frost.outputs["Result"], mix.inputs[0])
    links.new(shades.outputs["Color"], mix.inputs[6])
    links.new(mix.outputs[2], nodes["Principled BSDF"].inputs["Base Color"])
    return mat


def lattice_paper(name, base, line, frequency, width):
    """Wrapping paper printed with the brand's 60-degree lattice in foil."""
    mat = material(name, base, rough=0.38)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links

    def maths(operation, value=None, second=None):
        node = nodes.new("ShaderNodeMath")
        node.operation = operation
        if second is not None:
            node.inputs[1].default_value = second
        links.new(value.outputs["Value"], node.inputs[0])
        return node

    coords = nodes.new("ShaderNodeTexCoord")
    total = None
    for angle in (0.0, math.pi / 3, -math.pi / 3):
        dot = nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        # Depth is folded into the sideways axis, so every side of the box reads the same.
        dot.inputs[1].default_value = (math.sin(angle), math.sin(angle), math.cos(angle))
        links.new(coords.outputs["Object"], dot.inputs[0])
        on_line = maths("LESS_THAN", maths("FRACT", maths("MULTIPLY", dot, frequency)), width)
        if total is None:
            total = on_line
        else:
            joined = maths("MAXIMUM", total)
            links.new(on_line.outputs["Value"], joined.inputs[1])
            total = joined
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[6].default_value = linear(base)
    mix.inputs[7].default_value = linear(line)
    links.new(total.outputs["Value"], mix.inputs[0])
    links.new(mix.outputs[2], nodes["Principled BSDF"].inputs["Base Color"])
    links.new(total.outputs["Value"], nodes["Principled BSDF"].inputs["Metallic"])
    return mat


# ---------- Geometry ----------


def mesh_object(name, verts, faces, mat, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.update()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def add_modifier(obj, kind, **settings):
    modifier = obj.modifiers.new(kind.lower(), kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    return modifier


def last_object(mat=None, smooth=False):
    """The object the last bpy.ops call made."""
    obj = bpy.context.object
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        bpy.ops.object.shade_smooth()
    return obj


def sphere(radius, at, mat, scale=(1, 1, 1), segments=48):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=at, segments=segments, ring_count=segments // 2)
    obj = last_object(mat, smooth=True)
    obj.scale = scale
    return obj


def torus(major, minor, at, mat, rotation=(0, 0, 0), segments=80):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=segments, minor_segments=20, location=at, rotation=rotation
    )
    return last_object(mat, smooth=True)


def box(size, mat, bevel, segments=3, at=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = last_object(mat)
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    add_modifier(obj, "BEVEL", width=bevel, segments=segments)
    return obj


def tube(points, radius, mat, taper=None):
    """A round tube through points. `taper` scales the radius at each one."""
    curve = bpy.data.curves.new("tube", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 8
    curve.resolution_u = 16
    curve.use_fill_caps = True
    spline = curve.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for i, point in enumerate(points):
        spline.points[i].co = (*point, 1)
        spline.points[i].radius = taper[i] if taper else 1
    spline.use_endpoint_u = True
    spline.order_u = min(4, len(points))
    curve.materials.append(mat)
    obj = bpy.data.objects.new("tube", curve)
    bpy.context.collection.objects.link(obj)
    return obj


def to_mesh(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    return bpy.context.object


def ring_faces(rings, sides):
    """Faces joining `rings` + 1 loops of `sides` points."""
    faces = []
    for i in range(rings):
        for k in range(sides):
            n = (k + 1) % sides
            faces.append((i * sides + k, i * sides + n, (i + 1) * sides + n, (i + 1) * sides + k))
    return faces


def lathe(profile, mat, segments=96, folds=0, fold_depth=0.0, squash=0.92):
    """A shape turned from a profile of (radius, height), with soft cloth folds deepening downwards."""
    top = max(z for _, z in profile)
    bottom = min(z for _, z in profile)
    verts = []
    for r, z in profile:
        depth = fold_depth * ((top - z) / (top - bottom)) ** 1.5
        for s in range(segments):
            a = s / segments * TAU
            wave = math.sin(a * folds + 0.8 * math.sin(a * 3)) * depth if folds else 0
            verts.append((r * (1 + wave) * math.cos(a), r * (1 + wave) * math.sin(a) * squash, z))
    obj = mesh_object("lathe", verts, ring_faces(len(profile) - 1, segments), mat)
    add_modifier(obj, "SUBSURF", levels=2, render_levels=2)
    return obj


def add_fur(obj, count, length, thickness, children=10):
    """Short soft fur over a mesh."""
    obj.data.materials.append(material("fur", "#F4F2EE", rough=0.8, Emission_Color=linear("#FFF8EE"), Emission_Strength=0.17))
    settings = obj.modifiers.new("fur", "PARTICLE_SYSTEM").particle_system.settings
    settings.type = "HAIR"
    settings.count = count
    settings.hair_length = length
    settings.hair_step = 4
    settings.material = len(obj.data.materials)
    settings.child_type = "INTERPOLATED"
    settings.rendered_child_count = children
    settings.clump_factor = 0.2
    settings.roughness_2 = 0.02
    settings.roughness_endpoint = 0.02
    settings.brownian_factor = 0.06 * length
    settings.root_radius = 1
    settings.tip_radius = 0.25
    settings.radius_scale = thickness
    return obj


def snow_lump(at, size, flat=0.45):
    """A settled lump of snow."""
    bpy.ops.mesh.primitive_ico_sphere_add(radius=1, subdivisions=4, location=at)
    obj = last_object(snow_material(), smooth=True)
    seed = Vector((random.random() * 50, random.random() * 50, random.random() * 50))
    for v in obj.data.vertices:
        v.co *= 1 + 0.35 * noise.noise(v.co * 1.4 + seed) + 0.12 * noise.noise(v.co * 4 + seed)
        if v.co.z < -0.15:
            v.co.z = -0.15 + (v.co.z + 0.15) * 0.2
    obj.scale = (size * random.uniform(0.9, 1.3), size * random.uniform(0.8, 1.1), size * flat)
    obj.rotation_euler.z = random.random() * TAU
    return obj


# ---------- Evergreen ----------


def twig_mesh():
    """A sprig of pine one unit long: a stem with needles swept forward all round it."""
    existing = bpy.data.meshes.get("twig")
    if existing:
        return existing
    rand = random.Random(7)
    needles = 190
    verts, faces = [], []

    def spike(base, direction, length, width):
        side = direction.cross(Vector((0.3, 0.2, 1))).normalized() * width
        up = direction.cross(side).normalized() * width
        start = len(verts)
        middle = base + direction * length * 0.45
        verts.extend([base + side * 0.6, base - side * 0.3 + up * 0.5, base - side * 0.3 - up * 0.5])
        verts.extend([middle + side, middle - side * 0.5 + up * 0.85, middle - side * 0.5 - up * 0.85])
        verts.append(base + direction * length)
        for i in range(3):
            j = (i + 1) % 3
            faces.append((start + i, start + j, start + 3 + j, start + 3 + i))
            faces.append((start + 3 + i, start + 3 + j, start + 6))

    spike(Vector((0, 0, 0)), Vector((1, 0, 0)), 1.0, 0.014)
    for i in range(needles):
        t = (i + rand.random()) / needles
        around = i * GOLDEN_ANGLE + rand.uniform(-0.3, 0.3)
        sweep = math.radians(rand.uniform(34, 56) * (1 - 0.45 * t))
        radial = Vector((0, math.cos(around), math.sin(around)))
        direction = (Vector((1, 0, 0)) * math.cos(sweep) + radial * math.sin(sweep)).normalized()
        spike(Vector((t * 0.96, 0, 0)), direction, rand.uniform(0.17, 0.26) * (1 - 0.35 * t), 0.0065)
    mesh = bpy.data.meshes.new("twig")
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.update()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.materials.append(needle_material())
    return mesh


def twig(at, direction, length):
    obj = bpy.data.objects.new("twig", twig_mesh())
    rotation = direction.to_track_quat("X", "Z").to_matrix().to_4x4()
    spin = Matrix.Rotation(random.random() * TAU, 4, "X")
    obj.matrix_world = Matrix.Translation(at) @ rotation @ spin @ Matrix.Scale(length, 4)
    bpy.context.collection.objects.link(obj)
    return obj


def star(at, radius):
    verts = [(0, -radius * 0.28, 0), (0, radius * 0.28, 0)]
    for i in range(10):
        r = radius if i % 2 == 0 else radius * 0.42
        a = math.pi / 2 + i * TAU / 10
        verts.append((math.cos(a) * r, 0, math.sin(a) * r))
    faces = []
    for i in range(10):
        a, b = 2 + i, 2 + (i + 1) % 10
        faces.extend([(0, a, b), (1, b, a)])
    obj = mesh_object("star", verts, faces, gold_material(), smooth=False)
    obj.location = at
    return obj


def bauble(at, radius, colour, finish="gloss"):
    """A glass ornament with a gold cap and ring."""
    if finish == "gloss":
        mat = material(f"bauble-{colour}", colour, rough=0.07, metal=0.8, Coat_Weight=1.0, Coat_Roughness=0.02)
    else:
        mat = material(f"bauble-satin-{colour}", colour, rough=0.33, metal=0.85)
    sphere(radius, at, mat, segments=64)
    top = Vector(at) + Vector((0, 0, radius))
    bpy.ops.mesh.primitive_cylinder_add(
        radius=radius * 0.2, depth=radius * 0.24, location=top + Vector((0, 0, radius * 0.06)), vertices=40
    )
    add_modifier(last_object(gold_material()), "BEVEL", width=radius * 0.03, segments=3)
    torus(radius * 0.11, radius * 0.02, top + Vector((0, 0, radius * 0.27)), gold_material(), (math.pi / 2, 0, 0.5))


def evergreen(height=2.6, width=1.0):
    """A decorated tree: tiers of drooping branches, snow, ornaments, warm lights and a gold star."""
    levels = 21
    tips = []
    bark = textured(material("bark", "#3B2A20", rough=0.9), 30, 0.6)
    tube([(0, 0, 0), (0, 0, height * 0.5), (0, 0, height * 0.93)], 0.07, bark, [1, 0.6, 0.15])
    # A dark core, so no light shows through the middle.
    lathe(
        [(0.01, 0.2 * height), (width * 0.55, 0.16 * height), (width * 0.3, height * 0.55), (0.01, height * 0.9)],
        material("core", "#0B2219", rough=1.0),
        segments=32,
        squash=1,
    )
    for level in range(levels):
        t = level / (levels - 1)
        root = Vector((0, 0, height * (0.14 + 0.8 * t)))
        reach = width * ((1 - t) ** 0.88) * (1 + 0.09 * math.sin(level * 2.1)) + 0.05
        size = 0.34 * (1 - 0.5 * t) + 0.05
        count = int(6 + 17 * (1 - t))
        offset = random.random() * TAU
        for b in range(count):
            a = offset + b / count * TAU + random.uniform(-0.12, 0.12)
            tips.append((branch(root, a, t, reach, size), a, t, size))
    for tip, a, t, size in tips:
        if random.random() < 0.42:
            inwards = Vector((math.cos(a), math.sin(a), 0)) * size * random.uniform(0.3, 1.0)
            snow_lump(tip - inwards + Vector((0, 0, size * 0.14)), size * random.uniform(0.2, 0.36))
    decorate(tips, height, width)
    star((0, 0, height * 1.02), 0.15)


def branch(root, angle, t, reach, size):
    """One branch of the tree, `t` up its height. Returns the tip."""
    pitch = math.radians(-16 + 58 * t**1.4 + random.uniform(-6, 6))
    outward = Vector((math.cos(angle), math.sin(angle), 0))
    direction = (outward * math.cos(pitch) + Vector((0, 0, math.sin(pitch)))).normalized()
    length = reach * random.uniform(0.9, 1.1)
    steps = max(1, round(length / (size * 0.62)))
    for s in range(steps):
        along = (s + 0.25) / steps
        # Branch ends lift a little, as on a real fir.
        point = root + direction * length * along + Vector((0, 0, 0.1 * along * along * length))
        twig(point, (direction + Vector((0, 0, 0.12))).normalized(), size)
        for side in (-1, 1):
            fan = Matrix.Rotation(side * math.radians(random.uniform(34, 52)), 3, "Z") @ direction
            twig(point, (fan + Vector((0, 0, 0.05))).normalized(), size * random.uniform(0.7, 0.9))
    return root + direction * (length + size * 0.35) + Vector((0, 0, 0.1 * length))


def decorate(tips, height, width):
    """Ornaments on the side that faces the camera, spaced apart, and a spiral of lights."""
    colours = [(TEAL, "gloss"), (RED, "gloss"), (GOLD, "satin"), (CRANBERRY, "gloss"), (GOLD, "gloss"), (TEAL, "satin")]
    placed = []
    facing = [tip for tip in tips if math.sin(tip[1]) < 0.35 and tip[2] < 0.9]
    random.shuffle(facing)
    for tip, a, t, _ in facing:
        radius = 0.066 * (1 - 0.4 * t) * random.uniform(0.85, 1.2)
        spot = tip - Vector((0, 0, radius * 1.1)) + Vector((math.cos(a), math.sin(a), 0)) * 0.02
        if any((spot - other).length < 0.23 for other in placed):
            continue
        placed.append(spot)
        bauble(spot, radius, *colours[len(placed) % len(colours)])
        if len(placed) >= 38:
            break
    glow = material("bulb", "#FFD9A0", Emission_Color=linear("#FFC36B"), Emission_Strength=14.0)
    lights = 120
    for i in range(lights):
        t = i / lights
        a = t * 7 * TAU
        r = width * ((1 - t) ** 0.88) * 1.06 + 0.06
        sphere(0.013, (math.cos(a) * r, math.sin(a) * r, height * (0.13 + 0.8 * t) + 0.05), glow, segments=12)


# ---------- Gifts ----------


def ribbon_strip(points, widths, across, mat):
    """A flat ribbon through points, `across` being the direction of its width."""
    verts = []
    for point, width in zip(points, widths):
        half = across.normalized() * width / 2
        verts.extend([point - half, point + half])
    faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(points) - 1)]
    obj = mesh_object("ribbon", verts, faces, mat)
    add_modifier(obj, "SOLIDIFY", thickness=0.006, offset=0)
    add_modifier(obj, "SUBSURF", levels=2, render_levels=2)
    return obj


def bow(at, size, mat, turn=0.0, loops=6):
    """A full bow: loops round a knot, and two tails."""
    centre = Vector(at)
    for i in range(loops):
        a = turn + i / loops * TAU
        outward = Vector((math.cos(a), math.sin(a), 0))
        across = Vector((-math.sin(a), math.cos(a), 0))
        low = i % 2 == 0
        length = size * (1.0 if low else 0.82)
        points, widths = [], []
        for k in range(17):
            angle = k / 16 * TAU
            forward = length * (1 - math.cos(angle)) / 2
            rise = size * 0.3 * math.sin(angle) + forward * (0.33 if low else 0.57)
            points.append(centre + outward * forward + Vector((0, 0, rise + size * 0.06)))
            widths.append(size * 0.42 * (0.4 + 0.6 * math.sin(angle / 2)))
        ribbon_strip(points, widths, across, mat)
    sphere(size * 0.17, centre + Vector((0, 0, size * 0.16)), mat, scale=(1, 1, 0.8))
    for a in (turn + 0.9, turn + 0.9 + math.pi * 0.8):
        outward = Vector((math.cos(a), math.sin(a), 0))
        across = Vector((-math.sin(a), math.cos(a), 0))
        points = [
            centre + outward * size * u + Vector((0, 0, size * (0.12 + 0.1 * math.sin(u * 5))))
            for u in (0, 0.3, 0.6, 0.9, 1.15)
        ]
        ribbon_strip(points, [size * w for w in (0.2, 0.26, 0.3, 0.32, 0.34)], across, mat)


def gift(at, size, paper, ribbon, turn=0.0, snow=False):
    """A wrapped box standing at a point: size is (width, depth, height)."""
    w, d, h = size
    band = min(w, d) * 0.15
    place = Matrix.Translation(Vector(at) + Vector((0, 0, h / 2))) @ Matrix.Rotation(turn, 4, "Z")
    parts = [
        box((w, d, h), paper, 0.012, 4),
        box((band, d + 0.008, h + 0.008), ribbon, 0.004, 2),
        box((w + 0.01, band, h + 0.01), ribbon, 0.004, 2),
    ]
    for part in parts:
        part.matrix_world = place
    bow(Vector(at) + Vector((0, 0, h)), min(w, d) * 0.48, ribbon, turn + 0.3)
    if snow:
        for x, y in ((-0.4, -0.38), (0.38, 0.36), (0.42, -0.4)):
            snow_lump(place @ Vector((x * w, y * d, h / 2 + 0.005)), min(w, d) * 0.13, flat=0.4)


def candy_cane(at, height, lean, turn):
    """A glossy striped cane, the stripes wound round the stick."""
    steps, sides, radius = 180, 28, height * 0.052
    hook = height * 0.17
    straight = height - hook
    total = straight + math.pi * hook
    red = material("cane-red", RED, rough=0.14, Coat_Weight=1.0)
    white = material("cane-white", "#FBFAF7", rough=0.14, Coat_Weight=1.0, Subsurface_Weight=0.2, Subsurface_Scale=0.02)
    verts = []
    for i in range(steps + 1):
        s = i / steps * total
        if s < straight:
            centre, tangent = Vector((0, 0, s)), Vector((0, 0, 1))
        else:
            a = (s - straight) / hook
            centre = Vector((hook - hook * math.cos(a), 0, straight + hook * math.sin(a)))
            tangent = Vector((math.sin(a), 0, math.cos(a)))
        normal = Vector((0, 1, 0))
        binormal = tangent.cross(normal)
        end = min(1.0, i / 3, (steps - i) / 3)
        r = radius * math.sqrt(max(0.02, 1 - (1 - end) ** 2))
        for k in range(sides):
            a = k / sides * TAU
            verts.append(centre + (normal * math.cos(a) + binormal * math.sin(a)) * r)
    obj = mesh_object("cane", verts, ring_faces(steps, sides), white)
    obj.data.materials.append(red)
    for index, polygon in enumerate(obj.data.polygons):
        i, k = divmod(index, sides)
        phase = (i / steps * total / (height * 0.15) + k / sides) % 1
        polygon.material_index = 1 if phase < 0.5 or 0.68 < phase < 0.76 else 0
    obj.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(lean, 4, "Y")


def pine_cone(at, size, tilt):
    scale_material = material("cone", "#5A3D28", rough=0.7)
    tip_material = material("cone-tip", "#C9B79C", rough=0.7)
    parent = bpy.data.objects.new("cone", None)
    bpy.context.collection.objects.link(parent)
    for i in range(110):
        t = i / 110
        a = i * GOLDEN_ANGLE
        r = size * 0.42 * math.sin(math.pi * (0.12 + 0.83 * t)) ** 0.8
        z = size * (t - 0.5) * 1.15
        piece = sphere(size * 0.1, (0, 0, 0), scale_material, scale=(1.5, 0.95, 0.28), segments=14)
        piece.parent = parent
        piece.location = (math.cos(a) * r, math.sin(a) * r, z)
        piece.rotation_euler = Euler((0, -0.5 + 0.9 * t, a), "XYZ")
        if i % 2 == 0:
            tip = sphere(size * 0.035, (0, 0, 0), tip_material, scale=(1, 1.3, 0.5), segments=10)
            tip.parent = parent
            tip.location = (math.cos(a) * r * 1.36, math.sin(a) * r * 1.36, z + size * 0.03)
    parent.location = at
    parent.rotation_euler = tilt


def berries(at, size):
    mat = material("berry", RED, rough=0.12, Coat_Weight=1.0)
    for i in range(3):
        a = i / 3 * TAU
        sphere(size, Vector(at) + Vector((math.cos(a) * 1.1, math.sin(a) * 0.6, math.sin(a))) * size, mat, segments=32)


# ---------- Santa ----------


def plush():
    return material("plush", "#F5F4F0", rough=0.9)


def santa_hat(at, size, fur_count):
    """A felt hat with a fur band, folding over to one side, and a pom-pom."""
    rings, sides = 56, 72

    def spine(t):
        return Vector((1.25 * t**2.3, -0.1 * t, 1.5 * t - 1.02 * t**2.6))

    verts = []
    for i in range(rings + 1):
        t = i / rings
        tangent = (spine(min(1, t + 0.01)) - spine(max(0, t - 0.01))).normalized()
        across = Vector((0, 1, 0))
        up = tangent.cross(across).normalized()
        r = 0.74 * (1 - t) ** 0.72 + 0.085
        for k in range(sides):
            a = k / sides * TAU
            # Creases gather where the cloth bends.
            crease = 0.045 * math.sin(t * 19 + 1.2 * math.cos(a)) * math.exp(-(((t - 0.5) / 0.2) ** 2))
            soft = 0.05 * noise.noise(Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, t * 3.5)))
            verts.append(spine(t) + (up * math.cos(a) + across * math.sin(a)) * r * (1 + crease + soft))
    cap = mesh_object("hat", verts, ring_faces(rings, sides), felt("hat-felt", "#C81F31"))
    add_modifier(cap, "SUBSURF", levels=1, render_levels=1)
    band = add_fur(torus(0.78, 0.175, (0, 0, 0.02), plush()), fur_count, 0.1, 0.009)
    pom = add_fur(sphere(0.2, spine(1) + Vector((0.12, 0, -0.05)), plush()), fur_count // 3, 0.11, 0.009)
    group = bpy.data.objects.new("hat-group", None)
    bpy.context.collection.objects.link(group)
    for part in (cap, band, pom):
        part.parent = group
    group.location = at
    group.scale = (size, size, size)
    return group


def lantern(at, size):
    """A small brass lantern with a warm flame."""
    brass = material("brass", "#B88A3A", rough=0.3, metal=1.0)
    glow = material("glow", "#FFD08A", rough=0.4, Emission_Color=linear("#FFB24D"), Emission_Strength=7.0)
    centre = Vector(at)

    def prism(radius, depth, z, mat):
        bpy.ops.mesh.primitive_cylinder_add(
            radius=radius * size, depth=depth * size, vertices=6, location=centre + Vector((0, 0, z * size))
        )
        add_modifier(last_object(mat), "BEVEL", width=0.02 * size)

    prism(0.36, 0.1, -0.5, brass)
    prism(0.36, 0.08, 0.48, brass)
    prism(0.22, 0.16, 0.6, brass)
    prism(0.25, 0.9, 0, glow)
    for i in range(6):
        a = i / 6 * TAU
        spot = centre + Vector((math.cos(a), math.sin(a), 0)) * 0.3 * size
        tube([spot - Vector((0, 0, 0.45 * size)), spot + Vector((0, 0, 0.45 * size))], 0.025 * size, brass)
    torus(0.22 * size, 0.025 * size, centre + Vector((0, 0, 0.86 * size)), brass, (math.pi / 2, 0, 0))
    light = bpy.data.lights.new("lantern", "POINT")
    light.energy = 9
    light.color = (1.0, 0.62, 0.28)
    light.shadow_soft_size = 0.12
    obj = bpy.data.objects.new("lantern", light)
    obj.location = centre + Vector((0, -0.14, 0.05))
    bpy.context.collection.objects.link(obj)


def santa():
    """A figurine: felt coat, fur trim, a combed beard and a lantern."""
    coat = felt("coat", "#BC1D2E")
    leather = textured(material("leather", "#1B1C1E", rough=0.36, Coat_Weight=0.3), 40, 0.15)
    lathe(
        [(0.02, 0.13), (0.6, 0.13), (0.66, 0.17), (0.65, 0.3), (0.62, 0.5), (0.6, 0.68), (0.55, 0.86), (0.45, 1.04),
         (0.33, 1.17), (0.2, 1.24), (0.02, 1.25)],
        coat,
        folds=11,
        fold_depth=0.035,
    )  # fmt: skip
    for side in (-1, 1):
        sphere(0.2, (side * 0.24, -0.42, 0.1), leather, scale=(0.95, 1.5, 0.7))

    hem = torus(0.655, 0.075, (0, 0, 0.23), plush())
    hem.scale = (1, 0.92, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    add_fur(hem, 7000, 0.05, 0.0042)
    # The trim down the front stops either side of the belt.
    for front in ([(0, -0.59, 0.24), (0, -0.59, 0.42), (0, -0.575, 0.58)], [(0, -0.54, 0.73), (0, -0.49, 0.87), (0, -0.4, 1.0)]):
        add_fur(to_mesh(tube(front, 0.055, plush())), 1500, 0.04, 0.004)

    # The belt sits just proud of the coat.
    lathe([(0.612, 0.6), (0.63, 0.6), (0.622, 0.71), (0.603, 0.71)], leather)
    box((0.24, 0.05, 0.19), gold_material(), 0.02, 4, at=(0, -0.6, 0.655))
    box((0.15, 0.05, 0.1), leather, 0.02, 4, at=(0, -0.608, 0.655))

    # One arm rests at the side; the other holds the lantern out.
    santa_arm([(-0.18, 0.0, 1.06), (-0.5, -0.04, 1.04), (-0.74, -0.2, 0.84), (-0.6, -0.5, 0.68)], coat)
    santa_arm([(0.18, 0.0, 1.06), (0.5, -0.04, 1.06), (0.76, -0.24, 0.84), (0.88, -0.5, 0.94)], coat)
    lantern((0.93, -0.64, 0.58), 0.27)
    before = set(bpy.data.objects)
    santa_head()
    enlarge(set(bpy.data.objects) - before, 1.14, Vector((0, 0, 1.16)))


def enlarge(objects, factor, about):
    """Scales objects together about a point, leaving those with a parent to follow it."""
    bpy.context.view_layer.update()
    change = Matrix.Translation(about) @ Matrix.Scale(factor, 4) @ Matrix.Translation(-about)
    for obj in objects:
        if not obj.parent:
            obj.matrix_world = change @ obj.matrix_world


def santa_arm(points, coat):
    mitten = felt("mitten", EVERGREEN)
    tube(points, 0.15, coat, taper=[0.9, 1.1, 1.0, 0.85])
    hand = Vector(points[-1])
    along = (hand - Vector(points[-2])).normalized()
    cuff = torus(0.12, 0.055, hand, plush(), along.to_track_quat("Z", "Y").to_euler())
    add_fur(cuff, 1800, 0.045, 0.004)
    sphere(0.115, hand + along * 0.13, mitten, scale=(1, 1.05, 0.95))
    sphere(0.05, hand + along * 0.1 + Vector((-0.07 if hand.x > 0 else 0.07, -0.05, 0.07)), mitten, scale=(1, 1, 1.4))


def santa_head():
    skin = material("skin", "#E8B196", rough=0.5, Subsurface_Weight=0.35, Subsurface_Scale=0.05)
    blush = material("blush", "#DC8A78", rough=0.5, Subsurface_Weight=0.35, Subsurface_Scale=0.05)
    eye = material("eye", "#15110F", rough=0.06, Coat_Weight=1.0)
    sphere(0.27, (0, -0.06, 1.42), skin, scale=(1, 0.95, 1.02))
    for side in (-1, 1):
        sphere(0.075, (side * 0.125, -0.265, 1.405), blush, scale=(1, 0.7, 0.9))
        sphere(0.03, (side * 0.095, -0.298, 1.475), eye, scale=(1, 0.7, 1.15))
    sphere(0.058, (0, -0.345, 1.42), blush, scale=(1, 1, 0.9))
    santa_beard()
    hat = santa_hat((0, -0.04, 1.605), 0.34, 5200)
    hat.rotation_euler = (math.radians(-7), math.radians(5), math.radians(-12))


def santa_beard():
    """A full beard in combed locks, a moustache and eyebrows."""
    white = material("beard", "#F3F1EC", rough=0.6, Subsurface_Weight=0.25, Subsurface_Scale=0.03, Sheen_Weight=0.3)
    rand = random.Random(4)
    sphere(0.27, (0, -0.15, 1.2), plush(), scale=(0.95, 0.62, 1.05))
    # Locks hang in rows from ear to ear, the front rows over the back ones, each with a slight wave.
    rows = 7
    for row in range(rows):
        v = row / (rows - 1)
        count = 17 - row
        for i in range(count):
            u = (i + rand.uniform(-0.2, 0.2)) / (count - 1) * 2 - 1
            a = u * (1.35 - 0.35 * v)
            radius = 0.235 + 0.035 * v
            root = Vector((math.sin(a) * radius, -0.06 - math.cos(a) * radius * 0.92, 1.31 - 0.12 * v + 0.07 * abs(u)))
            length = (0.5 - 0.24 * abs(u)) * (1 - 0.35 * v) + 0.05
            swing = -u * 0.1 + rand.uniform(-0.025, 0.025)
            points = []
            for k in range(6):
                s = k / 5
                wave = 0.018 * math.sin(s * 7 + i * 1.7 + row)
                points.append(root + Vector((swing * s * s + wave, -0.075 * math.sin(s * 2.4) - 0.02 * v, -length * s)))
            tube(points, 0.032, white, taper=[0.8, 1.15, 1.1, 0.9, 0.55, 0.08])
    for side in (-1, 1):
        for j in range(5):
            lift = j * 0.013
            tube(
                [
                    (side * 0.008, -0.345 - 0.012 * (j % 2), 1.362 + lift),
                    (side * 0.075, -0.37, 1.352 + lift * 0.9),
                    (side * 0.15, -0.335, 1.325 + lift * 0.6),
                    (side * 0.215, -0.265, 1.335 + lift * 0.5),
                    (side * 0.245, -0.225, 1.375 + lift * 0.4),
                ],
                0.026,
                white,
                taper=[0.7, 1.2, 1.1, 0.7, 0.1],
            )
        for j in range(3):
            tube(
                [(side * 0.045, -0.318, 1.535 + j * 0.01), (side * 0.1, -0.318, 1.553 + j * 0.012), (side * 0.16, -0.275, 1.53 + j * 0.01)],
                0.017,
                white,
                taper=[0.6, 1.1, 0.2],
            )


# ---------- Sprig ----------


def sprig():
    """A cut pine branch with cones and berries, for a corner."""
    for i in range(15):
        a = math.radians(-72 + i * 10.3 + random.uniform(-3, 3))
        direction = Vector((math.cos(a), -0.1 + 0.11 * (i % 3), math.sin(a) * 0.95)).normalized()
        reach = 1.15 - 0.4 * abs(i - 7) / 7
        for s in range(5):
            point = direction * reach * s * 0.2
            twig(point, direction, 0.44)
            for side in (-1, 1):
                twig(point, Matrix.Rotation(side * math.radians(34), 3, "Y") @ direction, 0.34 - 0.03 * s)
    pine_cone((0.2, -0.34, -0.08), 0.36, (0.5, 0.9, 0.3))
    pine_cone((0.02, -0.3, 0.22), 0.3, (1.2, -0.5, 0.9))
    for x, z, size in ((0.42, 0.16, 0.06), (0.14, -0.36, 0.055), (0.3, 0.36, 0.05)):
        berries((x, -0.36, z), size)


# ---------- Stage ----------


def area_light(at, target, size, energy, colour):
    data = bpy.data.lights.new("area", "AREA")
    data.shape = "DISK"
    data.size = size
    data.energy = energy
    data.color = colour
    obj = bpy.data.objects.new("area", data)
    obj.location = at
    obj.rotation_euler = (target - at).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(obj)


def stage(target, size, span, shadow=True, elevation=12, azimuth=-12):
    """Camera, light from the upper left as on the site, a cool rim, and a catcher for soft shadows."""
    scene = bpy.context.scene
    target = Vector(target)
    data = bpy.data.cameras.new("camera")
    data.lens = 85
    camera = bpy.data.objects.new("camera", data)
    bpy.context.collection.objects.link(camera)
    e, a = math.radians(elevation), math.radians(azimuth - 90)
    distance = span * data.lens / data.sensor_width * 1.02
    camera.location = target + Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) * distance
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera

    area_light(target + Vector((-2.6, -2.8, 3.2)), target, 2.2, 230, (1.0, 0.95, 0.87))
    area_light(target + Vector((3.2, -1.2, 1.2)), target, 2.4, 70, (0.82, 0.95, 1.0))
    area_light(target + Vector((1.6, 3.0, 2.6)), target, 1.6, 190, (0.8, 1.0, 0.97))
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    # Pale sky above and dark ground below, so round and polished things show their form.
    nodes, links = world.node_tree.nodes, world.node_tree.links
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    sky = nodes.new("ShaderNodeValToRGB")
    sky.color_ramp.elements[0].position = 0.38
    sky.color_ramp.elements[0].color = (0.17, 0.2, 0.22, 1)
    sky.color_ramp.elements[1].position = 0.72
    sky.color_ramp.elements[1].color = (0.82, 0.9, 0.95, 1)
    height = nodes.new("ShaderNodeMapRange")
    height.inputs["From Min"].default_value = -1
    links.new(coords.outputs["Generated"], split.inputs["Vector"])
    links.new(split.outputs["Z"], height.inputs["Value"])
    links.new(height.outputs["Result"], sky.inputs["Fac"])
    links.new(sky.outputs["Color"], nodes["Background"].inputs["Color"])
    nodes["Background"].inputs["Strength"].default_value = 0.75
    scene.world = world
    if shadow:
        bpy.ops.mesh.primitive_plane_add(size=40)
        bpy.context.object.is_shadow_catcher = True

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.film_transparent = True
    scene.render.resolution_x = int(size[0] * SCALE)
    scene.render.resolution_y = int(size[1] * SCALE)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.4


def build():
    red_ribbon = ribbon_material("ribbon-red", "#B81C2E")
    ivory_ribbon = ribbon_material("ribbon-ivory", "#EFE9DC")
    gold_ribbon = material("ribbon-gold", "#E7B84B", rough=0.27, metal=0.9)
    charcoal_paper = lattice_paper("paper-charcoal", "#1B1E20", TEAL, 7.0, 0.04)
    ivory_paper = lattice_paper("paper-ivory", "#EFEBE1", "#D9AE4C", 8.0, 0.035)
    teal_paper = material("paper-teal", "#00A892", rough=0.33, Coat_Weight=0.3)
    red_paper = material("paper-red", "#A81E30", rough=0.33, Coat_Weight=0.3)

    if OBJECT == "tree":
        evergreen()
        gift((-0.78, -0.92, 0), (0.5, 0.44, 0.36), charcoal_paper, gold_ribbon, 0.35)
        gift((-0.2, -1.2, 0), (0.36, 0.34, 0.26), red_paper, ivory_ribbon, -0.25)
        gift((0.52, -1.02, 0), (0.46, 0.46, 0.42), ivory_paper, red_ribbon, -0.4)
        gift((0.98, -0.78, 0), (0.3, 0.3, 0.24), teal_paper, gold_ribbon, 0.2)
        stage((0.02, -0.2, 1.3), (900, 1150), 3.75, elevation=9)
    elif OBJECT == "gifts":
        gift((-0.5, 0.06, 0), (0.62, 0.56, 0.5), charcoal_paper, gold_ribbon, 0.42, snow=True)
        gift((0.34, 0.14, 0), (0.56, 0.52, 0.66), red_paper, gold_ribbon, -0.3, snow=True)
        gift((0.0, -0.46, 0), (0.44, 0.4, 0.3), teal_paper, ivory_ribbon, 0.12)
        gift((0.86, -0.3, 0), (0.38, 0.38, 0.28), ivory_paper, red_ribbon, -0.5)
        candy_cane((-0.98, -0.28, 0.03), 0.66, lean=0.24, turn=0.3)
        pine_cone((-0.52, -0.62, 0.1), 0.2, (1.3, 0.4, 0.3))
        bauble((0.48, -0.62, 0.1), 0.1, GOLD)
        stage((0.02, -0.1, 0.4), (1100, 760), 2.75, elevation=14)
    elif OBJECT == "santa":
        santa()
        gift((-0.98, 0.05, 0), (0.52, 0.48, 0.42), charcoal_paper, gold_ribbon, 0.35)
        gift((-0.86, -0.46, 0), (0.32, 0.3, 0.22), teal_paper, ivory_ribbon, -0.3)
        stage((-0.06, -0.1, 1.0), (960, 960), 2.75, elevation=7, azimuth=-4)
    elif OBJECT == "hat":
        santa_hat((0, 0, 0.2), 1.0, 9000)
        stage((0.28, 0, 0.5), (640, 560), 3.1, shadow=False, elevation=10, azimuth=6)
    elif OBJECT == "sprig":
        sprig()
        stage((0.5, 0, 0.05), (800, 800), 2.7, shadow=False, elevation=4, azimuth=0)
    elif OBJECT.startswith("bauble-"):
        finishes = {"teal": ("#00B79C", "gloss"), "red": ("#D3192F", "gloss"), "gold": ("#EDBB4B", "satin")}
        bauble((0, 0, 0), 1.0, *finishes[OBJECT.split("-")[1]])
        stage((0, 0, 0.12), (420, 480), 2.9, shadow=False, elevation=6)
    else:
        raise SystemExit(f"Unknown object: {OBJECT}")


bpy.ops.wm.read_factory_settings(use_empty=True)
build()
bpy.context.scene.render.filepath = f"{OUT_DIR}/{OBJECT}.png"
bpy.ops.render.render(write_still=True)
