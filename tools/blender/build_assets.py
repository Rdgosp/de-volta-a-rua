"""Gera os assets procedurais do cenário em GLB (CLI, reprodutível por seed).

Uso:
    blender --background --factory-startup --python tools/blender/build_assets.py -- --out public/assets/models [--only poste,muro]

Cada gerador cria um objeto em metros, base no chão (z=0), e exporta um GLB.
Orçamento de triângulos (celular): ver docs/ASSET_PIPELINE.md.
"""
import math
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
import dvr_common as c  # noqa: E402


def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out, only = "public/assets/models", None
    for i, a in enumerate(argv):
        if a == "--out":
            out = argv[i + 1]
        if a == "--only":
            only = set(argv[i + 1].split(","))
    return out, only


def gen_bolinha():
    """Bolinha de vidro de referência (o jogo gera as suas em tempo real; esta serve a cardápio/ícones)."""
    glass = c.material("vidro", c.srgb("#cfe3e6"), roughness=0.05, alpha=0.6)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=0.008)
    me = bpy.data.meshes.new("bolinha")
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = c.new_object("bolinha", me, glass)
    o.location.z = 0.008
    return [o]


def gen_pedras():
    stone = c.material("pedra", c.srgb("#8a8074"), roughness=0.95)
    objs = []
    for i in range(6):
        r = c.rock(f"pedra_{i}", 0.03 + 0.012 * i, seed=11 + i * 7, detail=2, mat=stone)
        r.location.x = i * 0.12
        objs.append(r)
    return objs


def gen_poste():
    """Poste de concreto com travessa de madeira (sem marcas, sem placas)."""
    concreto = c.material("concreto", c.srgb("#9c968c"), roughness=0.9)
    madeira = c.material("madeira", c.srgb("#5a4632"), roughness=0.85)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.16, radius2=0.10, depth=8.5)
    for v in bm.verts:
        v.co.z += 4.25
    me = bpy.data.meshes.new("poste")
    bm.to_mesh(me)
    bm.free()
    poste = c.new_object("poste", me, concreto)
    trav = c.box("travessa", 1.6, 0.1, 0.12, madeira)
    trav.location.z = 7.6
    return [c.join([poste, trav], "poste")]


def gen_muro():
    """Módulo de muro de bloco rebocado, 3 m, com chapisco na base e topo arredondado."""
    reboco = c.material("reboco", c.srgb("#c9b9a0"), roughness=0.95)
    base = c.material("barra", c.srgb("#7d6a58"), roughness=0.95)
    muro = c.box("muro", 3.0, 0.15, 1.9, reboco, bevel=0.01)
    barra = c.box("barra", 3.02, 0.16, 0.35, base)
    return [c.join([muro, barra], "muro_3m")]


def gen_portao():
    """Portão de ferro de grade simples, 1 folha, 1,1 m."""
    ferro = c.material("ferro", c.srgb("#2f3a3f"), roughness=0.55, metallic=0.8)
    partes = [c.box("quadro_inf", 1.1, 0.04, 0.04, ferro)]
    topo = c.box("quadro_sup", 1.1, 0.04, 0.04, ferro)
    topo.location.z = 1.76
    partes.append(topo)
    for i in range(12):
        b = c.box(f"barra_{i}", 0.02, 0.02, 1.8, ferro)
        b.location.x = -0.52 + i * (1.04 / 11)
        partes.append(b)
    return [c.join(partes, "portao")]


def gen_casa():
    """Casa térrea modular anos 80/90: caixa rebocada, telhado de duas águas, janela basculante."""
    parede = c.material("parede", c.srgb("#d8c6a6"), roughness=0.95)
    telha = c.material("telha", c.srgb("#9a4a32"), roughness=0.8)
    vidro = c.material("vidro_janela", c.srgb("#5d6f78"), roughness=0.2, metallic=0.2)
    corpo = c.box("corpo", 6.0, 7.0, 2.8, parede)
    # telhado: prisma triangular
    bm = bmesh.new()
    w, d, h0, h1 = 3.3, 3.8, 2.8, 4.1
    vs = [bm.verts.new(p) for p in [(-w, -d, h0), (w, -d, h0), (0, -d, h1), (-w, d, h0), (w, d, h0), (0, d, h1)]]
    for f in [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]:
        bm.faces.new([vs[i] for i in f])
    me = bpy.data.meshes.new("telhado")
    bm.to_mesh(me)
    bm.free()
    telhado = c.new_object("telhado", me, telha)
    jan = c.box("janela", 1.2, 0.05, 1.0, vidro)
    jan.location = (1.4, -3.52, 1.1)
    porta = c.box("porta", 0.85, 0.05, 2.1, c.material("porta", c.srgb("#4a3a2c"), roughness=0.7))
    porta.location = (-1.5, -3.52, 0.0)
    return [c.join([corpo, telhado, jan, porta], "casa_terrea")]


def gen_terreno():
    """Placa de terra batida 4x4 m com leve ondulação (o jogo usa a sua própria; esta é para cenários)."""
    terra = c.material("terra", c.srgb("#8b6a4c"), roughness=1.0)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=24, y_segments=24, size=2.0)
    for v in bm.verts:
        v.co.z = 0.02 * math.sin(v.co.x * 2.3) * math.cos(v.co.y * 1.7)
    me = bpy.data.meshes.new("terreno")
    bm.to_mesh(me)
    bm.free()
    return [c.new_object("terreno", me, terra)]


GENERATORS = {
    "bolinha": gen_bolinha,
    "pedras": gen_pedras,
    "poste": gen_poste,
    "muro": gen_muro,
    "portao": gen_portao,
    "casa": gen_casa,
    "terreno": gen_terreno,
}


def main():
    out, only = args()
    os.makedirs(out, exist_ok=True)
    for name, gen in GENERATORS.items():
        if only and name not in only:
            continue
        c.reset_scene()
        objs = gen()
        tris = c.triangle_count(objs)
        path = os.path.join(out, f"{name}.glb")
        c.export_glb(path, objs)
        print(f"[dvr] {name}: {tris} triângulos -> {path}")


main()
