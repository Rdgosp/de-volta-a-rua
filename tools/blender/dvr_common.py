"""Utilidades comuns dos scripts Blender do De Volta à Rua.

Rodar sempre pela linha de comando (o jogo NÃO depende do Blender):
    blender --background --factory-startup --python tools/blender/build_assets.py -- --out public/assets/models

Unidades: 1 unidade Blender = 1 metro. O jogo converte (1 unidade do jogo = 0,012 m).
Eixos: Blender Z-up; o exportador glTF converte para Y-up.
"""
import math
import random

import bpy
import bmesh


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, roughness=0.8, metallic=0.0, alpha=1.0):
    """Material Principled simples (nós achados por tipo, nunca por nome)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except (AttributeError, TypeError):
            pass
    return m


def srgb(hexstr):
    """'#rrggbb' -> cor linear (o glTF espera cor linear no fator)."""
    h = hexstr.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def new_object(name, mesh, mat=None):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def box(name, sx, sy, sz, mat=None, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z = (v.co.z + 0.5) * sz  # base no chão
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return new_object(name, me, mat)


def rock(name, radius, seed, detail=2, mat=None):
    """Pedra: icosfera deformada com ruído determinístico."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
    ax, ay, az = (rnd.uniform(0.8, 1.25) for _ in range(3))
    for v in bm.verts:
        n = v.co.normalized()
        k = 1 + 0.18 * math.sin(n.x * 5 + seed) * math.cos(n.y * 4 - seed) + rnd.uniform(-0.05, 0.05)
        v.co.x *= ax * k
        v.co.y *= ay * k
        v.co.z *= az * k * 0.7
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    obj = new_object(name, me, mat)
    obj.location.z = radius * 0.35
    return obj


def decimate(obj, ratio):
    if ratio >= 1:
        return
    mod = obj.modifiers.new("decimate", "DECIMATE")
    mod.ratio = ratio
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def triangle_count(objs):
    total = 0
    for o in objs:
        if o.type == "MESH":
            total += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return total


def export_glb(path, objs=None):
    """Exporta GLB otimizado: só seleção, sem câmeras/luzes, modificadores aplicados."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs or bpy.context.scene.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
    )
