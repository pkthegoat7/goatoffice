# Geradores de malha simples para os personagens do GoatOffice.
# Tudo é desenhado no espaço do three.js (Y para cima, Z para a frente) e
# convertido para o Blender (Z para cima) só ao criar o objeto, para o
# exportador glTF devolver as mesmas coordenadas.
import math

import bmesh
import bpy
from mathutils import Matrix, Vector


def hex_rgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def material(nome, cores):
    m = bpy.data.materials.get(nome)
    if m:
        return m
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*hex_rgb(cores[nome]), 1)
    bsdf.inputs['Roughness'].default_value = 0.7
    m.diffuse_color = (*hex_rgb(cores[nome]), 1)
    return m


def torno(perfil, seg=16, fechar_base=True, fechar_topo=True, fase=0.0):
    """Superfície de revolução em volta de Y. perfil = [(raio, y), ...] de baixo para cima."""
    vs, fs, aneis = [], [], []
    for r, y in perfil:
        if r <= 1e-6:
            aneis.append([len(vs)])
            vs.append(Vector((0, y, 0)))
            continue
        anel = []
        for i in range(seg):
            a = fase + 2 * math.pi * i / seg
            anel.append(len(vs))
            vs.append(Vector((math.sin(a) * r, y, math.cos(a) * r)))
        aneis.append(anel)
    for a, b in zip(aneis, aneis[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1:
            for i in range(seg):
                fs.append((a[0], b[(i + 1) % seg], b[i]))
        elif len(b) == 1:
            for i in range(seg):
                fs.append((a[i], a[(i + 1) % seg], b[0]))
        else:
            for i in range(seg):
                fs.append((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if fechar_base and len(aneis[0]) > 1:
        fs.append(tuple(reversed(aneis[0])))
    if fechar_topo and len(aneis[-1]) > 1:
        fs.append(tuple(aneis[-1]))
    return vs, fs


def perfil_esfera(r, aneis=10, t0=0.0, t1=math.pi):
    return [(r * math.sin(t0 + (t1 - t0) * i / aneis), -r * math.cos(t0 + (t1 - t0) * i / aneis)) for i in range(aneis + 1)]


def esfera(r, seg=16, aneis=10):
    return torno(perfil_esfera(r, aneis), seg)


def calota(r, t0, seg=18, aneis=8):
    """Parte de cima de uma esfera, do ângulo t0 (a partir do polo de baixo) até o topo."""
    return torno(perfil_esfera(r, aneis, t0, math.pi), seg, False, False)


def capsula(r, comp, seg=12, aneis=4, r2=None):
    r2 = r if r2 is None else r2
    p = []
    for i in range(aneis + 1):
        t = (math.pi / 2) * i / aneis
        p.append((r * math.sin(t), -comp / 2 - r * math.cos(t)))
    for i in range(aneis + 1):
        t = math.pi / 2 + (math.pi / 2) * i / aneis
        p.append((r2 * math.sin(t), comp / 2 - r2 * math.cos(t)))
    return torno(p, seg)


def toro(R, r, seg=16, segt=8, arco=2 * math.pi, inicio=0.0):
    """Toro no plano XY (de frente para Z)."""
    vs, fs = [], []
    fechado = arco >= 2 * math.pi - 1e-6
    n = seg + (0 if fechado else 1)
    for i in range(n):
        a = inicio + arco * i / seg
        c = Vector((math.cos(a), math.sin(a), 0))
        for j in range(segt):
            b = 2 * math.pi * j / segt
            vs.append(c * (R + r * math.cos(b)) + Vector((0, 0, r * math.sin(b))))
    for i in range(seg):
        i2 = (i + 1) % n
        for j in range(segt):
            j2 = (j + 1) % segt
            fs.append((i * segt + j, i2 * segt + j, i2 * segt + j2, i * segt + j2))
    return vs, fs


def caixa(w, h, d):
    x, y, z = w / 2, h / 2, d / 2
    vs = [Vector(v) for v in [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]]
    fs = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3)]
    return vs, fs


def cone(r, h, seg=10):
    return torno([(r, 0), (0, h)], seg)


def M(loc=(0, 0, 0), rot=(0, 0, 0), esc=(1, 1, 1)):
    """Matriz no estilo do three.js (Euler 'XYZ' do three)."""
    rm = Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[2], 4, 'Z')
    return Matrix.Translation(Vector(loc)) @ rm @ Matrix.Diagonal((esc[0], esc[1], esc[2], 1))


def interp(perfil, y):
    for (r0, y0), (r1, y1) in zip(perfil, perfil[1:]):
        if y0 <= y <= y1:
            return r0 + (r1 - r0) * (y - y0) / max(1e-9, y1 - y0)
    return perfil[-1][0] if y > perfil[-1][1] else perfil[0][0]


class Parte:
    """Uma parte articulada: vira um objeto com origem na junta (pivô)."""

    def __init__(self, nome, pivo):
        self.nome = nome
        self.pivo = Vector(pivo)
        self.bm = bmesh.new()
        self.mats = []

    def add(self, geo, mat, m=None, liso=True, deformar=None):
        vs, fs = geo
        m = m or Matrix.Identity(4)
        if mat not in self.mats:
            self.mats.append(mat)
        mi = self.mats.index(mat)
        bv = [self.bm.verts.new(m @ (deformar(v.copy()) if deformar else v)) for v in vs]
        for f in fs:
            try:
                face = self.bm.faces.new([bv[i] for i in f])
            except ValueError:
                continue
            face.material_index = mi
            face.smooth = liso
        return self

    def criar(self, col, cores):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        rot = Matrix.Rotation(math.radians(90), 4, 'X')  # three -> Blender
        for v in bm.verts:
            v.co = rot @ (v.co - self.pivo)
        me = bpy.data.meshes.new(self.nome)
        bm.to_mesh(me)
        bm.free()
        for n in self.mats:
            me.materials.append(material(n, cores))
        ob = bpy.data.objects.new(self.nome, me)
        ob.location = rot @ self.pivo
        col.objects.link(ob)
        return ob
