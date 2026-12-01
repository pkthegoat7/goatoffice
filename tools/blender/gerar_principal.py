# Gera opções do personagem PRINCIPAL do GoatOffice (rapaz loiro, camisa clara,
# lenço laranja) como .glb, uma por opção, prontos para o three.js.
#
# Uso (em segundo plano):
#   set DISABLE_TELEMETRY=true
#   blender.exe --background --python tools/blender/gerar_principal.py -- [saida] [A,B,C,D]
#
# Convenção: tudo é desenhado no espaço do three.js (Y para cima, Z para a frente)
# e convertido para o Blender (Z para cima) só no fim, para o exportador glTF
# devolver as mesmas coordenadas.
#
# Cada parte articulada vira um objeto com origem na junta, com os mesmos nomes
# dos grupos de boneco.js: corpo, tronco, cabeca, bracoE_o, bracoE_c, bracoD_o,
# bracoD_c, pernaE_q, pernaE_j, pernaD_q, pernaD_j. O rosto fica separado para
# piscar e trocar de boca: olhos, sobrE, sobrD, boca_sorriso, boca_neutra, boca_o.
# Os materiais têm nomes de papel (pele, cabelo, cor, calca, destaque, sapato,
# sola...) para o app trocar a cor de detalhe (destaque) por personagem.
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAIDA = args[0] if len(args) > 0 else os.path.join(AQUI, 'saida')
SO = args[1].split(',') if len(args) > 1 else None
os.makedirs(SAIDA, exist_ok=True)

CORES = {
    'pele': '#f3c99b', 'cabelo': '#f5d061', 'cabelo_escuro': '#d9a92e', 'cor': '#f1f5f9',
    'cor_sombra': '#d5dde8', 'calca': '#2563eb', 'calca_dobra': '#3b82f6', 'destaque': '#f97316',
    'sapato': '#3a2418', 'sola': '#efe7da', 'cinto': '#4a2e1a', 'fivela': '#e5b93c',
    'botao': '#94a3b8', 'olho': '#ffffff', 'pupila': '#1b1b1b', 'brilho': '#ffffff',
    'boca': '#5a1f1f', 'sobrancelha': '#a8741f', 'bochecha': '#f0a98a', 'orelha': '#e9b588',
}


def hex_rgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def material(nome):
    m = bpy.data.materials.get(nome)
    if m:
        return m
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*hex_rgb(CORES[nome]), 1)
    bsdf.inputs['Roughness'].default_value = 0.7
    m.diffuse_color = (*hex_rgb(CORES[nome]), 1)
    return m


# ---------------- geradores (espaço three: Y em cima, Z à frente) ----------------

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
    # t medido a partir do polo de baixo
    return [(r * math.sin(t0 + (t1 - t0) * i / aneis), -r * math.cos(t0 + (t1 - t0) * i / aneis)) for i in range(aneis + 1)]


def esfera(r, seg=16, aneis=10):
    return torno(perfil_esfera(r, aneis), seg)


def capsula(r, comp, seg=12, aneis=4, r2=None):
    """Cápsula vertical centrada na origem; r2 = raio de cima (afinar)."""
    r2 = r if r2 is None else r2
    p = []
    for i in range(aneis + 1):
        t = (math.pi / 2) * i / aneis
        p.append((r * math.sin(t), -comp / 2 - r * math.cos(t)))
    for i in range(aneis + 1):
        t = math.pi / 2 + (math.pi / 2) * i / aneis
        p.append((r2 * math.sin(t), comp / 2 - r2 * math.cos(t)))
    return torno(p, seg)


def toro(R, r, seg=16, segt=8, arco=2 * math.pi):
    """Toro no plano XY (de frente para Z)."""
    vs, fs = [], []
    n = seg + (0 if arco >= 2 * math.pi - 1e-6 else 1)
    for i in range(n):
        a = arco * i / seg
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
    # mesma ordem de rotação do three.js ('XYZ' do three = 'ZYX' do mathutils)
    rm = (Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[2], 4, 'Z'))
    sm = Matrix.Diagonal((esc[0], esc[1], esc[2], 1))
    return Matrix.Translation(Vector(loc)) @ rm @ sm


class Parte:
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
        bv = []
        for v in vs:
            v = v.copy()
            if deformar:
                v = deformar(v)
            bv.append(self.bm.verts.new(m @ v))
        for f in fs:
            try:
                face = self.bm.faces.new([bv[i] for i in f])
            except ValueError:
                continue
            face.material_index = mi
            face.smooth = liso
        return self

    def criar(self, col):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # three -> Blender: Rx(+90): (x, y, z) -> (x, -z, y)
        rot = Matrix.Rotation(math.radians(90), 4, 'X')
        for v in bm.verts:
            v.co = rot @ (v.co - self.pivo)
        me = bpy.data.meshes.new(self.nome)
        bm.to_mesh(me)
        bm.free()
        for n in self.mats:
            me.materials.append(material(n))
        ob = bpy.data.objects.new(self.nome, me)
        ob.location = rot @ self.pivo
        col.objects.link(ob)
        return ob


# ---------------- personagem genérico ----------------

def interp(perfil, y):
    for (r0, y0), (r1, y1) in zip(perfil, perfil[1:]):
        if y0 <= y <= y1:
            return r0 + (r1 - r0) * (y - y0) / max(1e-9, y1 - y0)
    return perfil[-1][0] if y > perfil[-1][1] else perfil[0][0]


def montar(S):
    """S = estilo/proporções. Devolve lista de Partes."""
    P = S['P']
    liso = S.get('liso', True)
    sg = S.get('seg', 16)
    q = P['quadril']
    R = P['cabecaR']
    partes = []

    # ---- corpo (quadril) ----
    corpo = Parte('corpo', (0, q, 0))
    hx = S['quadrilL']
    corpo.add(esfera(hx, sg, 8), 'calca', M((0, q - 0.01, 0), esc=(1, 0.62, S['prof'] * 1.05)), liso)
    corpo.add(torno([(hx * 1.02, 0), (hx * 1.03, 0.055)], sg), 'cinto', M((0, q + 0.035, 0), esc=(1, 1, S['prof'] * 1.05)), liso)
    corpo.add(caixa(0.07, 0.05, 0.02), 'fivela', M((0, q + 0.062, hx * S['prof'] * 1.05 + 0.006)), False)
    partes.append(corpo)

    # ---- tronco ----
    th = P['troncoH']
    tronco = Parte('tronco', (0, q, 0))
    pt = S['tronco_perfil']  # [(raio, y local)]
    pz = S['prof']
    tronco.add(torno(pt, sg), 'cor', M((0, q, 0), esc=(1, 1, pz)), liso)
    # pescoço
    tronco.add(torno([(S['pescoco'], th - 0.05), (S['pescoco'] * 0.95, th + 0.2)], 12), 'pele', M((0, q, 0)), liso)
    # gola: aba de cada lado
    gz = interp(pt, th - 0.05) * pz
    for s in (-1, 1):
        tronco.add(cone(0.06, 0.15, 6), 'cor', M((s * 0.065, q + th - 0.005, gz - 0.02), (0.35, 0, math.pi + s * 0.75), (1, 1, 0.28)), liso)
    tronco.add(toro(S['pescoco'] + 0.018, 0.022, 14, 6), 'cor', M((0, q + th + 0.005, 0), (math.pi / 2, 0, 0)), liso)
    # lenço: volta no pescoço, nó e duas pontas
    tronco.add(toro(S['pescoco'] + 0.045, 0.036, 16, 7), 'destaque', M((0, q + th - 0.005, 0.01), (math.pi / 2 - 0.38, 0, 0), (1.1, 1, 1)), liso)
    nz = gz + 0.035
    tronco.add(esfera(0.062, 10, 7), 'destaque', M((0.01, q + th - 0.065, nz), (0, 0, 0.3), (1.3, 0.95, 0.75)), liso)
    for s, ang in ((-1, 0.28), (1, -0.38)):
        ponta = torno([(0.015, 0), (0.068, -0.12), (0.06, -0.2), (0, -0.23)], 8)
        tronco.add(ponta, 'destaque', M((s * 0.028 + 0.01, q + th - 0.08, nz - 0.01), (-0.18, 0, ang), (1, 1, 0.3)), liso)
    # botões e bolso
    for yb in S.get('botoes', (0.42, 0.3, 0.18)):
        tronco.add(esfera(0.013, 8, 5), 'botao', M((0, q + yb * th / 0.56, interp(pt, yb * th / 0.56) * pz + 0.003)), liso)
    if S.get('bolso', True):
        yb = th * 0.72
        tronco.add(caixa(0.09, 0.085, 0.012), 'cor_sombra', M((0.105, q + yb, interp(pt, yb) * pz * 0.93 + 0.004), (-0.15, 0.35, 0)), False)
    partes.append(tronco)

    # ---- cabeça ----
    cy = q + P['cabecaY']
    cab = Parte('cabeca', (0, cy, 0))
    ce = S['cabeca_esc']
    queixo = S.get('queixo', 0.0)

    def deform_cabeca(v):
        v = v.copy()
        if v.y < 0:  # mandíbula: alarga e puxa para a frente embaixo
            k = min(1, -v.y / R)
            v.x *= 1 + queixo * 0.35 * k
            if v.z > 0:
                v.z += queixo * 0.12 * R * k
        return v
    cab.add(esfera(R, S.get('seg_cabeca', 20), S.get('aneis_cabeca', 14)), 'pele', M((0, cy, 0), esc=ce), liso, deform_cabeca)
    # nariz
    nr = S.get('nariz', 0.055)
    if S.get('nariz_ponta'):
        cab.add(cone(nr * 0.8, nr * 2.2, 6), 'pele', M((0, cy - R * 0.05, R * ce[2] * 0.93), (math.pi / 2 + 0.25, 0, 0)), liso)
    else:
        cab.add(esfera(nr, 10, 7), 'pele', M((0, cy - R * 0.08, R * ce[2] * 0.97), esc=(0.95, 0.85, 1)), liso)
    # orelhas
    for s in (-1, 1):
        cab.add(esfera(R * 0.22, 10, 7), 'pele', M((s * R * ce[0] * 0.96, cy - R * 0.05, -R * 0.02), esc=(0.45, 1, 0.75)), liso)
        cab.add(esfera(R * 0.12, 8, 5), 'orelha', M((s * R * ce[0] * 1.03, cy - R * 0.05, -R * 0.0), esc=(0.35, 1, 0.7)), liso)
    if S.get('bochechas'):
        for s in (-1, 1):
            cab.add(esfera(R * 0.13, 8, 5), 'bochecha', M((s * R * 0.52, cy - R * 0.22, R * ce[2] * 0.83), (0, s * 0.55, 0), (1, 0.7, 0.3)), liso)
    S['cabelo'](cab, cy, R, ce, liso)
    partes.append(cab)

    # ---- rosto (partes que mexem) ----
    oy, oz, ox = S['olhoY'] * R, S['olhoZ'] * R, S['olhoX'] * R
    olhos = Parte('olhos', (0, cy + oy, oz))
    S['olhos'](olhos, cy + oy, oz, ox, R)
    partes.append(olhos)
    sb = S.get('sobr', (0.09, 0.022))
    for nome, s in (('sobrE', 1), ('sobrD', -1)):
        p = Parte(nome, (s * ox, cy + oy + S.get('sobrY', 0.085), oz + 0.01))
        p.add(capsula(sb[1], sb[0], 8, 3), 'sobrancelha', M((s * ox, cy + oy + S.get('sobrY', 0.085), oz + 0.01), (0, 0, math.pi / 2 - s * S.get('sobr_ang', 0.1)), (1, 1, 0.6)), liso)
        partes.append(p)
    by = S['bocaY'] * R
    bz = S.get('bocaZ', 0.93) * R
    b1 = Parte('boca_sorriso', (0, cy + by, bz))
    b1.add(toro(0.055 * S.get('boca_esc', 1), 0.013, 12, 6, math.pi), 'boca', M((0, cy + by + 0.02, bz), (0, 0, math.pi)), liso)
    b2 = Parte('boca_neutra', (0, cy + by, bz))
    b2.add(capsula(0.012, 0.06, 8, 2), 'boca', M((0, cy + by, bz), (0, 0, math.pi / 2), (1, 1, 0.6)), liso)
    b3 = Parte('boca_o', (0, cy + by, bz))
    b3.add(toro(0.026, 0.012, 12, 6), 'boca', M((0, cy + by, bz)), liso)
    partes += [b1, b2, b3]

    # ---- braços ----
    for lado, L in ((1, 'E'), (-1, 'D')):
        ox_, oy_ = P['ombroX'] * lado, q + P['ombroY']
        o = Parte(f'braco{L}_o', (ox_, oy_, 0))
        rb = S['rBraco']
        o.add(esfera(rb * 1.12, 12, 8), 'cor', M((ox_, oy_, 0)), liso)
        o.add(capsula(rb, P['braco'], 12, 3, rb * 1.03), 'cor', M((ox_, oy_ - P['braco'] / 2, 0)), liso)
        partes.append(o)
        cy_ = oy_ - P['braco']
        c = Parte(f'braco{L}_c', (ox_, cy_, 0))
        ra = S['rAnte']
        A = P['antebraco']
        if S.get('manga_dobrada', True):
            c.add(torno([(rb * 1.05, 0), (rb * 1.12, 0.03), (rb * 1.05, 0.065)], 12), 'cor_sombra', M((ox_, cy_ - 0.065, 0)), liso)
            c.add(capsula(ra * 0.85, A - 0.04, 12, 3, ra), 'pele', M((ox_, cy_ - A / 2, 0)), liso)
        else:
            c.add(capsula(ra, A - 0.04, 12, 3, ra * 1.05), 'cor', M((ox_, cy_ - A / 2 + 0.01, 0)), liso)
            c.add(torno([(ra * 1.05, 0), (ra * 1.12, 0.04)], 12), 'cor_sombra', M((ox_, cy_ - A + 0.015, 0)), liso)
        mh = S['mao']
        my = cy_ - A - mh * 0.45
        c.add(esfera(mh, 12, 8), 'pele', M((ox_, my, 0.0), esc=(0.7, 1.05, 1.0)), liso)
        # dedos juntos (luva de desenho) e polegar para a frente
        c.add(capsula(mh * 0.55, mh * 0.5, 10, 3), 'pele', M((ox_, my - mh * 0.75, 0.005), esc=(0.75, 1, 1.25)), liso)
        c.add(capsula(mh * 0.3, mh * 0.45, 8, 3), 'pele', M((ox_ - lado * mh * 0.25, my + mh * 0.05, mh * 0.75), (0.7, 0, -lado * 0.25)), liso)
        partes.append(c)

    # ---- pernas ----
    for lado, L in ((1, 'E'), (-1, 'D')):
        px = P['pernaX'] * lado
        qd = Parte(f'perna{L}_q', (px, q, 0))
        rc = S['rCoxa']
        qd.add(capsula(rc * 0.9, P['coxa'] - 0.02, 12, 3, rc), 'calca', M((px, q - P['coxa'] / 2, 0)), liso)
        partes.append(qd)
        jy = q - P['coxa']
        j = Parte(f'perna{L}_j', (px, jy, 0))
        rk = S['rCanela']
        base = 0.03  # sola encosta no chão
        alto_pe = S.get('pe_alt', 0.1)
        topo_pe = base + alto_pe
        boca = S.get('boca_calca', 1.15)
        perfil = [(rk, jy), (rk * 0.95, (jy + topo_pe) / 2 + 0.05), (rk * boca, topo_pe + 0.03)]
        j.add(torno([(rk * 0.95, jy + 0.02)] + perfil[1:], 12, False, False), 'calca', M((px, 0, 0)), liso)
        j.add(esfera(rk * 1.02, 12, 8), 'calca', M((px, jy, 0)), liso)
        j.add(torno([(rk * boca * 1.02, topo_pe + 0.0), (rk * boca * 1.06, topo_pe + 0.02), (rk * boca * 1.04, topo_pe + 0.055)], 12), 'calca_dobra', M((px, 0, 0)), liso)
        pz_ = S.get('pe_frente', 0.07)
        pl = S.get('pe_larg', 1.0)
        j.add(esfera(0.085, 12, 8), 'sapato', M((px, base + alto_pe * 0.55, pz_), esc=(pl, alto_pe * 6.0, 1.75)), liso)
        j.add(esfera(0.1, 12, 6), 'sola', M((px, base + 0.022, pz_), esc=(pl * 0.95, 0.24, 1.72)), liso)
        partes.append(j)
    return partes


# ---------------- cabelos ----------------

def cabelo_topete(cab, cy, R, ce, liso):
    # calota inclinada para trás + topete jogado de lado + costeletas + nuca
    cal = torno(perfil_esfera(R * 1.07, 10, math.pi * 0.56, math.pi), 18, False, False)
    cab.add(cal, 'cabelo', M((0, cy + R * 0.05, -R * 0.05), (-0.5, 0, 0), (ce[0] * 1.0, 1, ce[2])), liso)
    cab.add(esfera(R * 0.62, 14, 9), 'cabelo', M((R * 0.18, cy + R * 0.8, R * 0.38), (0.25, 0, -0.35), (1.45, 0.55, 0.95)), liso)
    cab.add(esfera(R * 0.42, 12, 8), 'cabelo_escuro', M((-R * 0.42, cy + R * 0.82, R * 0.22), (0.2, 0, 0.45), (1.2, 0.5, 1.0)), liso)
    cab.add(esfera(R * 0.3, 10, 7), 'cabelo', M((R * 0.62, cy + R * 0.62, R * 0.55), (0, 0, -0.9), (1.1, 0.55, 0.8)), liso)
    for s in (-1, 1):
        cab.add(capsula(R * 0.1, R * 0.32, 8, 2), 'cabelo', M((s * R * ce[0] * 0.92, cy + R * 0.05, R * 0.3), (0, 0, 0), (0.6, 1, 1)), liso)
    cab.add(esfera(R * 0.92, 14, 9), 'cabelo', M((0, cy - R * 0.05, -R * 0.38), esc=(ce[0] * 1.06, 0.95, 0.72)), liso)


def cabelo_pompadour(cab, cy, R, ce, liso):
    cal = torno(perfil_esfera(R * 1.06, 10, math.pi * 0.56, math.pi), 18, False, False)
    cab.add(cal, 'cabelo', M((0, cy + R * 0.12, -R * 0.06), (-0.45, 0, 0), (ce[0], ce[1], ce[2])), liso)
    # onda alta na frente, em camadas
    cab.add(esfera(R * 0.7, 14, 9), 'cabelo', M((0, cy + R * 1.05, R * 0.4), (0.5, 0, 0), (1.25, 0.75, 1.0)), liso)
    cab.add(esfera(R * 0.5, 12, 8), 'cabelo_escuro', M((R * 0.05, cy + R * 1.32, R * 0.62), (0.9, 0, -0.1), (1.35, 0.55, 0.8)), liso)
    cab.add(esfera(R * 0.35, 10, 7), 'cabelo', M((-R * 0.1, cy + R * 1.3, R * 0.85), (1.2, 0, 0.1), (1.3, 0.5, 0.7)), liso)
    for s in (-1, 1):
        cab.add(capsula(R * 0.1, R * 0.35, 8, 2), 'cabelo', M((s * R * ce[0] * 0.93, cy + R * 0.1, R * 0.28), esc=(0.6, 1, 1)), liso)
        cab.add(esfera(R * 0.55, 10, 7), 'cabelo', M((s * R * 0.62, cy + R * 0.72, -R * 0.05), (0, 0, -s * 0.5), (0.8, 0.6, 1.4)), liso)
    cab.add(esfera(R * 0.95, 14, 9), 'cabelo', M((0, cy - R * 0.1, -R * 0.4), esc=(ce[0] * 1.02, 0.95, 0.7)), liso)


def cabelo_capacete(cab, cy, R, ce, liso):
    # chibi: cabelo arredondado tipo capacete, franja grossa varrida
    cal = torno(perfil_esfera(R * 1.08, 12, math.pi * 0.52, math.pi), 20, False, False)
    cab.add(cal, 'cabelo', M((0, cy + R * 0.02, -R * 0.04), (-0.42, 0, 0), (ce[0] * 1.02, ce[1], ce[2])), liso)
    cab.add(esfera(R * 0.55, 14, 9), 'cabelo', M((R * 0.25, cy + R * 0.66, R * 0.55), (0.6, 0, -0.5), (1.5, 0.55, 0.8)), liso)
    cab.add(esfera(R * 0.42, 12, 8), 'cabelo', M((-R * 0.35, cy + R * 0.72, R * 0.5), (0.6, 0, 0.55), (1.35, 0.5, 0.8)), liso)
    cab.add(cone(R * 0.16, R * 0.55, 8), 'cabelo_escuro', M((R * 0.05, cy + R * 1.0, -R * 0.1), (-0.5, 0, -0.5)), liso)  # anteninha
    for s in (-1, 1):
        cab.add(esfera(R * 0.3, 10, 7), 'cabelo', M((s * R * 0.88, cy + R * 0.15, R * 0.12), esc=(0.5, 1.1, 0.9)), liso)
    cab.add(esfera(R * 0.95, 16, 10), 'cabelo', M((0, cy - R * 0.02, -R * 0.3), esc=(ce[0] * 1.05, 0.95, 0.8)), liso)


def cabelo_facetado(cab, cy, R, ce, liso):
    cal = torno(perfil_esfera(R * 1.08, 5, math.pi * 0.56, math.pi), 8, False, False, fase=math.pi / 8)
    cab.add(cal, 'cabelo', M((0, cy + R * 0.06, -R * 0.06), (-0.5, 0, 0), (ce[0], 1, ce[2])), False)
    # mechas em cunha, varridas de lado
    for i, (x, y, z, rz, rx, e) in enumerate([
        (-0.45, 0.95, 0.45, 1.25, 0.3, 1.0), (-0.1, 1.05, 0.5, 1.15, 0.25, 1.15), (0.25, 1.0, 0.45, 1.05, 0.2, 1.0),
        (0.5, 0.85, 0.35, 0.95, 0.1, 0.8), (-0.05, 1.05, 0.05, 1.3, -0.2, 1.0), (0.4, 0.95, -0.1, 1.1, -0.3, 0.9),
    ]):
        cab.add(cone(R * 0.26 * e, R * 0.9 * e, 4), 'cabelo' if i % 2 == 0 else 'cabelo_escuro',
                M((x * R, cy + y * R - R * 0.2, z * R), (rx, 0, -rz), (1, 1, 0.75)), False)
    for s in (-1, 1):
        cab.add(cone(R * 0.12, R * 0.4, 4), 'cabelo', M((s * R * ce[0] * 0.95, cy + R * 0.2, R * 0.28), (0, 0, math.pi), (0.6, 1, 1)), False)
    cab.add(torno(perfil_esfera(R * 0.92, 4), 8, fase=math.pi / 8), 'cabelo', M((0, cy - R * 0.05, -R * 0.38), esc=(ce[0] * 1.05, 0.95, 0.72)), False)


# ---------------- olhos ----------------

def olhos_ovais(esc=1.0, pupila=0.55, brilho=True):
    def f(p, y, z, x, R):
        for s in (-1, 1):
            p.add(esfera(0.058 * esc, 12, 8), 'olho', M((s * x, y, z), esc=(1, 1.18, 0.55)))
            p.add(esfera(0.058 * esc * pupila, 10, 7), 'pupila', M((s * x, y - 0.006, z + 0.028 * esc), esc=(1, 1.15, 0.6)))
            if brilho:
                p.add(esfera(0.012 * esc, 6, 4), 'brilho', M((s * x + 0.014 * esc, y + 0.016 * esc, z + 0.05 * esc)))
    return f


def olhos_semicerrados(p, y, z, x, R):
    # confiante: olho oval com pálpebra (cor de pele) cobrindo o topo
    for s in (-1, 1):
        p.add(esfera(0.05, 12, 8), 'olho', M((s * x, y, z), esc=(1.15, 1.0, 0.5)))
        p.add(esfera(0.028, 10, 7), 'pupila', M((s * x, y - 0.008, z + 0.022), esc=(1, 1.1, 0.6)))
        p.add(esfera(0.009, 6, 4), 'brilho', M((s * x + 0.01, y + 0.004, z + 0.04)))
        p.add(torno(perfil_esfera(0.056, 6, math.pi * 0.55, math.pi), 12, True, False), 'pele', M((s * x, y + 0.004, z + 0.004), (-0.25, 0, 0), (1.15, 1.0, 0.56)))


def olhos_chibi(p, y, z, x, R):
    for s in (-1, 1):
        p.add(esfera(0.085, 14, 10), 'olho', M((s * x, y, z), esc=(0.95, 1.25, 0.45)))
        p.add(esfera(0.062, 12, 8), 'pupila', M((s * x, y - 0.012, z + 0.022), esc=(0.95, 1.25, 0.5)))
        p.add(esfera(0.022, 8, 5), 'brilho', M((s * x + 0.022, y + 0.03, z + 0.05)))
        p.add(esfera(0.01, 6, 4), 'brilho', M((s * x - 0.018, y - 0.035, z + 0.048)))


def olhos_ponto(p, y, z, x, R):
    for s in (-1, 1):
        p.add(torno(perfil_esfera(0.032, 3), 6), 'pupila', M((s * x, y, z + 0.01), esc=(0.8, 1.5, 0.5)), False)


# ---------------- opções ----------------

PADRAO = dict(quadril=0.84, coxa=0.4, canela=0.38, troncoH=0.56, troncoL=0.23, cabecaY=0.9, cabecaR=0.3,
              ombroX=0.27, ombroY=0.5, braco=0.28, antebraco=0.26, pernaX=0.11)

OPCOES = {
    # A: mesmas proporções do atual, acabamento caprichado
    'A': dict(
        P=dict(PADRAO), quadrilL=0.2, prof=0.68, pescoco=0.068,
        tronco_perfil=[(0.0, 0.03), (0.19, 0.04), (0.2, 0.15), (0.215, 0.3), (0.235, 0.44), (0.24, 0.5), (0.2, 0.575), (0.1, 0.61), (0.0, 0.62)],
        cabeca_esc=(0.95, 1.05, 0.95), queixo=0.35, cabelo=cabelo_topete,
        olhos=olhos_ovais(1.0), olhoY=0.15, olhoZ=0.86, olhoX=0.34, bocaY=-0.42, bocaZ=0.9,
        rBraco=0.07, rAnte=0.06, mao=0.07, rCoxa=0.095, rCanela=0.082, boca_calca=1.2,
    ),
    # B: herói alto de ombros largos, cabeça menor, queixo quadrado e topete alto
    'B': dict(
        P=dict(PADRAO, quadril=0.96, coxa=0.46, canela=0.4, troncoH=0.64, cabecaY=0.96, cabecaR=0.26, ombroX=0.33, ombroY=0.57, braco=0.31, antebraco=0.29, pernaX=0.12),
        quadrilL=0.19, prof=0.62, pescoco=0.075,
        tronco_perfil=[(0.0, 0.03), (0.18, 0.04), (0.17, 0.16), (0.22, 0.34), (0.29, 0.5), (0.3, 0.58), (0.24, 0.65), (0.11, 0.69), (0.0, 0.7)],
        botoes=(0.4, 0.28, 0.16), cabeca_esc=(0.9, 1.18, 0.95), queixo=0.75, cabelo=cabelo_pompadour,
        olhos=olhos_semicerrados, olhoY=0.18, olhoZ=0.86, olhoX=0.36, bocaY=-0.5, bocaZ=0.88, sobr=(0.1, 0.026), sobr_ang=-0.15, sobrY=0.075,
        rBraco=0.082, rAnte=0.07, mao=0.085, rCoxa=0.105, rCanela=0.085, boca_calca=1.05, pe_alt=0.12, pe_larg=1.1, manga_dobrada=False,
    ),
    # C: chibi / boneco de vinil — cabeça grande, corpo curto e redondo
    'C': dict(
        P=dict(PADRAO, quadril=0.56, coxa=0.24, canela=0.22, troncoH=0.44, cabecaY=0.8, cabecaR=0.42, ombroX=0.22, ombroY=0.37, braco=0.2, antebraco=0.17, pernaX=0.1),
        quadrilL=0.2, prof=0.8, pescoco=0.06,
        tronco_perfil=[(0.0, 0.02), (0.2, 0.03), (0.225, 0.14), (0.225, 0.28), (0.2, 0.4), (0.12, 0.47), (0.0, 0.49)],
        botoes=(0.35, 0.22), bolso=False, cabeca_esc=(1.0, 0.95, 0.95), queixo=0.0, cabelo=cabelo_capacete, bochechas=True,
        olhos=olhos_chibi, olhoY=0.0, olhoZ=0.86, olhoX=0.36, bocaY=-0.42, bocaZ=0.88, nariz=0.035, sobr=(0.08, 0.02), sobrY=0.13,
        rBraco=0.072, rAnte=0.066, mao=0.08, rCoxa=0.1, rCanela=0.095, boca_calca=1.1, pe_alt=0.1, pe_larg=1.15, pe_frente=0.05,
    ),
    # D: retrô facetado (poucas faces, sombreado reto), magro e estilizado
    'D': dict(
        P=dict(PADRAO, quadril=0.9, coxa=0.43, canela=0.4, troncoH=0.6, cabecaY=0.94, cabecaR=0.28, ombroX=0.26, ombroY=0.53, braco=0.3, antebraco=0.28, pernaX=0.1),
        liso=False, seg=8, seg_cabeca=8, aneis_cabeca=6, quadrilL=0.17, prof=0.66, pescoco=0.055,
        tronco_perfil=[(0.0, 0.03), (0.16, 0.04), (0.16, 0.2), (0.22, 0.45), (0.23, 0.53), (0.15, 0.62), (0.0, 0.64)],
        botoes=(0.4, 0.26), cabeca_esc=(0.88, 1.15, 0.95), queixo=0.5, cabelo=cabelo_facetado, nariz=0.05, nariz_ponta=True,
        olhos=olhos_ponto, olhoY=0.2, olhoZ=0.86, olhoX=0.32, bocaY=-0.45, bocaZ=0.88, sobr=(0.1, 0.018), sobrY=0.08, sobr_ang=0.25,
        rBraco=0.058, rAnte=0.05, mao=0.068, rCoxa=0.078, rCanela=0.066, boca_calca=1.35, pe_alt=0.09, pe_larg=0.9, pe_frente=0.1,
    ),
}


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def exportar(nome, S):
    limpar()
    col = bpy.context.scene.collection
    partes = montar(S)
    obs = [p.criar(col) for p in partes]
    for o in obs:
        o.select_set(True)
    caminho = os.path.join(SAIDA, f'principal_{nome}.glb')
    bpy.ops.export_scene.gltf(filepath=caminho, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_cameras=False, export_lights=False, export_animations=False)
    tris = sum(len(o.data.polygons) for o in obs)
    print(f'[gerar] {nome}: {caminho} ({os.path.getsize(caminho) // 1024} KB, {tris} faces)')


for nome, S in OPCOES.items():
    if SO and nome not in SO:
        continue
    exportar(nome, S)
