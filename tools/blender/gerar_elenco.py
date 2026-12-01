# Gera o elenco do GoatOffice no estilo C ("Fofinho": cabeça grande, corpo curto,
# olhos enormes) como .glb em public/models/<personagem>.glb.
#
# Uso (em segundo plano):
#   set DISABLE_TELEMETRY=true
#   blender.exe --background --factory-startup --python tools/blender/gerar_elenco.py -- [pasta_saida] [lider,ruiva,...]
#
# Cada parte articulada vira um objeto com origem na junta, com os nomes dos
# grupos de public/js/boneco.js: corpo, tronco, cabeca, bracoE_o, bracoE_c,
# bracoD_o, bracoD_c, pernaE_q, pernaE_j, pernaD_q, pernaD_j (+ orelhas e cauda
# no cachorro). O rosto fica separado para piscar e trocar de boca: olhos,
# sobrE, sobrD, boca_sorriso, boca_neutra, boca_o.
# Os materiais têm nomes de papel; "destaque" é trocado no app pela cor de
# detalhe de cada agente. As proporções (P) vão nos extras da cena.
import json
import math
import os
import sys

import bpy

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from geo import M, Parte, calota, capsula, caixa, cone, esfera, interp, toro, torno  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAIDA = args[0] if len(args) > 0 and args[0] else os.path.normpath(os.path.join(AQUI, '..', '..', 'public', 'models'))
SO = args[1].split(',') if len(args) > 1 else None
os.makedirs(SAIDA, exist_ok=True)

BASE_CORES = {
    'olho': '#ffffff', 'pupila': '#1b1b1b', 'brilho': '#ffffff', 'boca': '#5a1f1f',
    'bochecha': '#f0a98a', 'orelha': '#e9b588', 'botao': '#94a3b8', 'cinto': '#4a2e1a', 'fivela': '#e5b93c',
}


# ---------------- olhos ----------------

def olhos_chibi(esc=1.0, cilios=False, palpebra=None):
    def f(p, y, z, x, R):
        for s in (-1, 1):
            p.add(esfera(0.085 * esc, 14, 10), 'olho', M((s * x, y, z), esc=(0.95, 1.25, 0.45)))
            p.add(esfera(0.062 * esc, 12, 8), 'pupila', M((s * x, y - 0.012 * esc, z + 0.022 * esc), esc=(0.95, 1.25, 0.5)))
            p.add(esfera(0.022 * esc, 8, 5), 'brilho', M((s * x + 0.022 * esc, y + 0.03 * esc, z + 0.05 * esc)))
            p.add(esfera(0.01 * esc, 6, 4), 'brilho', M((s * x - 0.018 * esc, y - 0.035 * esc, z + 0.048 * esc)))
            if cilios:
                for k, a in enumerate((0.5, 0.9)):
                    p.add(capsula(0.009 * esc, 0.035 * esc, 6, 2), 'pupila',
                          M((s * (x + (0.05 + 0.02 * k) * esc), y + (0.085 - 0.02 * k) * esc, z + 0.01), (0, 0, -s * a), (1, 1, 0.6)))
            if palpebra:
                p.add(calota(0.09 * esc, math.pi * 0.52, 14, 5), palpebra, M((s * x, y + 0.004, z + 0.004), (-0.3, 0, 0), (0.98, 1.27, 0.5)))
    return f


# ---------------- personagem base ----------------

def montar(S):
    P = S['P']
    liso = True
    sg = 18
    q = P['quadril']
    R = P['cabecaR']
    th = P['troncoH']
    pz = S.get('prof', 0.8)
    pt = S['tronco_perfil']
    cy = q + P['cabecaY']
    ce = S.get('cabeca_esc', (1.0, 0.95, 0.95))
    ctx = dict(q=q, R=R, th=th, pz=pz, pt=pt, cy=cy, ce=ce, P=P, S=S, sg=sg)
    partes = {}

    # ---- corpo (quadril) ----
    corpo = Parte('corpo', (0, q, 0))
    if S.get('pelve', True):
        hx = S.get('quadrilL', 0.2)
        corpo.add(esfera(hx, sg, 8), S.get('mat_pelve', 'calca'), M((0, q - 0.01, 0), esc=(1, 0.62, pz * 1.05)), liso)
        if S.get('cinto', True):
            corpo.add(torno([(hx * 1.02, 0), (hx * 1.03, 0.05)], sg), 'cinto', M((0, q + 0.03, 0), esc=(1, 1, pz * 1.05)), liso)
            corpo.add(caixa(0.07, 0.05, 0.02), 'fivela', M((0, q + 0.055, hx * pz * 1.05 + 0.006)), False)
    if S.get('corpo'):
        S['corpo'](corpo, ctx)
    partes['corpo'] = corpo

    # ---- tronco ----
    tronco = Parte('tronco', (0, q, 0))
    if S.get('torso_padrao', True):
        tronco.add(torno(pt, sg), S.get('mat_tronco', 'cor'), M((0, q, 0), esc=(1, 1, pz)), liso)
        tronco.add(torno([(S.get('pescoco', 0.06), th - 0.05), (S.get('pescoco', 0.06) * 0.95, th + S.get('pescocoH', 0.16))], 12),
                   S.get('mat_pescoco', 'pele'), M((0, q, 0)), liso)
    if S.get('tronco'):
        S['tronco'](tronco, ctx)
    partes['tronco'] = tronco

    # ---- cabeça ----
    cab = Parte('cabeca', (0, cy, 0))
    queixo = S.get('queixo', 0.0)

    def deform_cabeca(v):
        if v.y < 0:
            k = min(1, -v.y / R)
            v.x *= 1 + queixo * 0.35 * k
            if v.z > 0:
                v.z += queixo * 0.12 * R * k
        return v
    if S.get('cabeca_padrao', True):
        cab.add(esfera(R, 22, 16), S.get('mat_cabeca', 'pele'), M((0, cy, 0), esc=ce), liso, deform_cabeca)
        nr = S.get('nariz', 0.035)
        if nr:
            cab.add(esfera(nr, 10, 7), S.get('mat_cabeca', 'pele'), M((0, cy - R * 0.1, R * ce[2] * 0.97), esc=S.get('nariz_esc', (0.95, 0.85, 1))), liso)
        if S.get('orelhas_humanas', True):
            for s in (-1, 1):
                cab.add(esfera(R * 0.2, 10, 7), 'pele', M((s * R * ce[0] * 0.97, cy - R * 0.08, -R * 0.02), esc=(0.45, 1, 0.75)), liso)
                cab.add(esfera(R * 0.11, 8, 5), 'orelha', M((s * R * ce[0] * 1.03, cy - R * 0.08, 0), esc=(0.35, 1, 0.7)), liso)
        if S.get('bochechas', True):
            for s in (-1, 1):
                cab.add(esfera(R * 0.13, 8, 5), 'bochecha', M((s * R * 0.55, cy - R * 0.25, R * ce[2] * 0.8), (0, s * 0.6, 0), (1, 0.7, 0.3)), liso)
    S['cabeca'](cab, ctx)
    partes['cabeca'] = cab

    # ---- rosto (partes que mexem) ----
    oy, oz, ox = S['olhoY'] * R, S['olhoZ'] * R, S['olhoX'] * R
    olhos = Parte('olhos', (0, cy + oy, oz))
    S['olhos'](olhos, cy + oy, oz, ox, R)
    partes['olhos'] = olhos
    sb = S.get('sobr', (0.08, 0.02))
    sy = S.get('sobrY', 0.13)
    for nome, s in (('sobrE', 1), ('sobrD', -1)):
        p = Parte(nome, (s * ox, cy + oy + sy, oz + 0.01))
        p.add(capsula(sb[1], sb[0], 8, 3), 'sobrancelha', M((s * ox, cy + oy + sy, oz + 0.01), (0, 0, math.pi / 2 - s * S.get('sobr_ang', 0.1)), (1, 1, 0.6)), liso)
        partes[nome] = p
    by, bz = S['bocaY'] * R, S.get('bocaZ', 0.88) * R
    be = S.get('boca_esc', 1.0)
    b1 = Parte('boca_sorriso', (0, cy + by, bz))
    b1.add(toro(0.05 * be, 0.012, 12, 6, math.pi), 'boca', M((0, cy + by + 0.02 * be, bz), (0, 0, math.pi)), liso)
    b2 = Parte('boca_neutra', (0, cy + by, bz))
    b2.add(capsula(0.011, 0.055 * be, 8, 2), 'boca', M((0, cy + by, bz), (0, 0, math.pi / 2), (1, 1, 0.6)), liso)
    b3 = Parte('boca_o', (0, cy + by, bz))
    b3.add(toro(0.024 * be, 0.011, 12, 6), 'boca', M((0, cy + by, bz)), liso)
    partes.update(boca_sorriso=b1, boca_neutra=b2, boca_o=b3)

    # ---- braços ----
    manga = S.get('manga', 'longa')
    mat_manga = S.get('mat_manga', 'cor')
    mat_mao = S.get('mat_mao', 'pele')
    for lado, L in ((1, 'E'), (-1, 'D')):
        ox_, oy_ = P['ombroX'] * lado, q + P['ombroY']
        o = Parte(f'braco{L}_o', (ox_, oy_, 0))
        rb = S['rBraco']
        B = P['braco']
        o.add(esfera(rb * 1.12, 12, 8), mat_manga, M((ox_, oy_, 0)), liso)
        if manga == 'curta':
            o.add(torno([(rb * 1.15, 0), (rb * 1.5, -B * 0.5)], 12, False, False), mat_manga, M((ox_, oy_, 0)), liso)
            o.add(torno([(rb * 1.5, -B * 0.5), (rb * 1.3, -B * 0.5 + 0.001)], 12, False, False), mat_manga, M((ox_, oy_, 0)), liso)
            o.add(capsula(rb * 0.8, B, 12, 3), S.get('mat_braco', 'pele'), M((ox_, oy_ - B / 2, 0)), liso)
        else:
            o.add(capsula(rb, B, 12, 3, rb * 1.03), mat_manga, M((ox_, oy_ - B / 2, 0)), liso)
        partes[o.nome] = o
        cy_ = oy_ - B
        c = Parte(f'braco{L}_c', (ox_, cy_, 0))
        ra = S['rAnte']
        A = P['antebraco']
        if manga == 'longa':
            c.add(capsula(ra, A - 0.03, 12, 3, ra * 1.05), mat_manga, M((ox_, cy_ - A / 2 + 0.01, 0)), liso)
            c.add(torno([(ra * 1.08, 0), (ra * 1.15, 0.035)], 12), S.get('mat_punho', 'cor_sombra'), M((ox_, cy_ - A + 0.01, 0)), liso)
        else:
            c.add(capsula(ra * 0.85, A - 0.03, 12, 3, ra), S.get('mat_braco', 'pele'), M((ox_, cy_ - A / 2, 0)), liso)
        mh = S['mao']
        my = cy_ - A - mh * 0.45
        if S.get('mao_estilo') == 'pata':
            c.add(esfera(mh, 12, 8), mat_mao, M((ox_, my, 0.0), esc=(0.95, 0.95, 1.05)), liso)
        else:
            if S.get('mao_estilo') == 'luva':
                c.add(torno([(mh * 0.75, 0), (mh * 0.95, 0.04)], 12), mat_mao, M((ox_, my + mh * 0.55, 0)), liso)
            c.add(esfera(mh, 12, 8), mat_mao, M((ox_, my, 0.0), esc=(0.75, 1.05, 1.0)), liso)
            c.add(capsula(mh * 0.55, mh * 0.45, 10, 3), mat_mao, M((ox_, my - mh * 0.7, 0.005), esc=(0.8, 1, 1.25)), liso)
            c.add(capsula(mh * 0.3, mh * 0.45, 8, 3), mat_mao, M((ox_ - lado * mh * 0.25, my + mh * 0.05, mh * 0.72), (0.7, 0, -lado * 0.25)), liso)
        partes[c.nome] = c

    # ---- pernas ----
    for lado, L in ((1, 'E'), (-1, 'D')):
        px = P['pernaX'] * lado
        qd = Parte(f'perna{L}_q', (px, q, 0))
        rc = S['rCoxa']
        qd.add(capsula(rc * 0.92, P['coxa'] - 0.02, 12, 3, rc), S.get('mat_coxa', 'calca'), M((px, q - P['coxa'] / 2, 0)), liso)
        partes[qd.nome] = qd
        jy = q - P['coxa']
        j = Parte(f'perna{L}_j', (px, jy, 0))
        rk = S['rCanela']
        base = 0.03
        alto_pe = S.get('pe_alt', 0.1)
        topo_pe = base + alto_pe
        boca = S.get('boca_calca', 1.1)
        mc = S.get('mat_canela', 'calca')
        j.add(torno([(rk * 0.95, jy + 0.02), (rk * 0.95, (jy + topo_pe) / 2 + 0.03), (rk * boca, topo_pe + 0.025)], 12, False, False), mc, M((px, 0, 0)), liso)
        j.add(esfera(rk * 1.02, 12, 8), S.get('mat_coxa', 'calca'), M((px, jy, 0)), liso)
        if S.get('barra', True):
            j.add(torno([(rk * boca * 1.02, topo_pe), (rk * boca * 1.06, topo_pe + 0.02), (rk * boca * 1.04, topo_pe + 0.05)], 12), 'calca_dobra', M((px, 0, 0)), liso)
        else:
            j.add(torno([(rk * boca, topo_pe), (0, topo_pe + 0.001)], 12), mc, M((px, 0, 0)), liso)
        pzf = S.get('pe_frente', 0.05)
        pl = S.get('pe_larg', 1.15)
        if S.get('pe') == 'pata':
            j.add(esfera(0.1, 12, 8), 'claro', M((px, base + 0.05, pzf), esc=(pl, 0.55, 1.35)), liso)
        else:
            j.add(esfera(0.085, 12, 8), 'sapato', M((px, base + alto_pe * 0.55, pzf), esc=(pl, alto_pe * 6.0, 1.75)), liso)
            j.add(esfera(0.1, 12, 6), 'sola', M((px, base + 0.022, pzf), esc=(pl * 0.95, 0.24, 1.72)), liso)
        partes[j.nome] = j

    if S.get('extras'):
        S['extras'](partes, ctx)
    return partes


# ---------------- detalhes por personagem ----------------

def lenco_e_gola(tronco, c, mat_gola='cor', lenco=True):
    q, th, pz, pt = c['q'], c['th'], c['pz'], c['pt']
    pesc = c['S'].get('pescoco', 0.06)
    gz = interp(pt, th - 0.05) * pz
    for s in (-1, 1):
        tronco.add(cone(0.055, 0.13, 6), mat_gola, M((s * 0.06, q + th - 0.005, gz - 0.02), (0.35, 0, math.pi + s * 0.75), (1, 1, 0.28)))
    if lenco:
        tronco.add(toro(pesc + 0.045, 0.034, 16, 7), 'destaque', M((0, q + th - 0.005, 0.01), (math.pi / 2 - 0.38, 0, 0), (1.1, 1, 1)))
        nz = gz + 0.03
        tronco.add(esfera(0.058, 10, 7), 'destaque', M((0.01, q + th - 0.06, nz), (0, 0, 0.3), (1.3, 0.95, 0.75)))
        for s, ang in ((-1, 0.28), (1, -0.38)):
            tronco.add(torno([(0.014, 0), (0.062, -0.1), (0.055, -0.17), (0, -0.2)], 8), 'destaque',
                       M((s * 0.026 + 0.01, q + th - 0.075, nz - 0.01), (-0.18, 0, ang), (1, 1, 0.3)))


def botoes(tronco, c, ys):
    for yb in ys:
        y = c['th'] * yb
        tronco.add(esfera(0.013, 8, 5), 'botao', M((0, c['q'] + y, interp(c['pt'], y) * c['pz'] + 0.003)))


# --- principal: rapaz loiro, camisa clara, lenço ---
def cab_lider(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    # calota curta (deixa orelhas e lado do rosto à mostra) + topete jogado + nuca
    cab.add(calota(R * 1.07, math.pi * 0.6, 20, 10), 'cabelo', M((0, cy + R * 0.03, -R * 0.06), (-0.5, 0, 0), (ce[0] * 1.02, ce[1], ce[2])))
    cab.add(esfera(R * 0.55, 14, 9), 'cabelo', M((R * 0.25, cy + R * 0.68, R * 0.52), (0.6, 0, -0.5), (1.5, 0.55, 0.8)))
    cab.add(esfera(R * 0.42, 12, 8), 'cabelo_escuro', M((-R * 0.35, cy + R * 0.74, R * 0.46), (0.6, 0, 0.55), (1.35, 0.5, 0.8)))
    cab.add(cone(R * 0.15, R * 0.5, 8), 'cabelo_escuro', M((R * 0.05, cy + R * 1.0, -R * 0.1), (-0.5, 0, -0.5)))
    for s in (-1, 1):
        cab.add(capsula(R * 0.07, R * 0.22, 8, 2), 'cabelo', M((s * R * ce[0] * 0.93, cy + R * 0.12, R * 0.22), esc=(0.6, 1, 1)))
    cab.add(esfera(R * 0.86, 16, 10), 'cabelo', M((0, cy + R * 0.12, -R * 0.42), esc=(ce[0] * 1.08, 0.9, 0.62)))


def tronco_lider(t, c):
    lenco_e_gola(t, c)
    botoes(t, c, (0.62, 0.4, 0.2))


# --- frontend: moça ruiva, vestido roxo, faixa no cabelo ---
def cab_ruiva(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    cab.add(calota(R * 1.08, math.pi * 0.5, 20, 10), 'cabelo', M((0, cy + R * 0.02, -R * 0.05), (-0.35, 0, 0), (ce[0] * 1.04, ce[1], ce[2])))
    # volume atrás até os ombros, com pontas viradas para fora
    cab.add(esfera(R * 1.0, 18, 12), 'cabelo', M((0, cy - R * 0.25, -R * 0.38), esc=(1.12, 1.08, 0.78)))
    for s in (-1, 1):
        cab.add(capsula(R * 0.3, R * 0.75, 12, 4), 'cabelo', M((s * R * 0.86, cy - R * 0.42, -R * 0.08), (0, 0, s * 0.12), (1, 1, 1.1)))
        cab.add(esfera(R * 0.28, 10, 7), 'cabelo_escuro', M((s * R * 1.02, cy - R * 0.92, -R * 0.05), (0, 0, s * 0.6), (1.3, 0.7, 1.0)))
    # franja varrida
    cab.add(esfera(R * 0.62, 14, 9), 'cabelo', M((-R * 0.2, cy + R * 0.66, R * 0.5), (0.65, 0, 0.45), (1.55, 0.5, 0.8)))
    cab.add(esfera(R * 0.4, 12, 8), 'cabelo_escuro', M((R * 0.42, cy + R * 0.58, R * 0.58), (0.7, 0, -0.6), (1.2, 0.45, 0.8)))
    # faixa no cabelo (cor de detalhe)
    cab.add(toro(R * 1.07, R * 0.075, 22, 7, math.pi * 1.1, -math.pi * 0.05), 'destaque', M((0, cy + R * 0.12, -R * 0.02), (-0.38, 0, 0), (ce[0] * 1.02, 1, 1)))
    for s in (-1, 1):
        cab.add(esfera(R * 0.09, 8, 6), 'destaque', M((s * R * 1.08, cy + R * 0.12, R * 0.05)))


def corpo_ruiva(corpo, c):
    q, pz = c['q'], c['pz']
    corpo.add(torno([(0.0, q + 0.08), (0.16, q + 0.08), (0.22, q - 0.04), (0.3, q - 0.2)], 18, True, False), 'cor', M(esc=(1, 1, 0.88)))
    corpo.add(toro(0.29, 0.02, 20, 6), 'cor_sombra', M((0, q - 0.2, 0), (math.pi / 2, 0, 0), (1, 0.88, 1)))


def tronco_ruiva(t, c):
    q, th, pz, pt = c['q'], c['th'], c['pz'], c['pt']
    pesc = c['S']['pescoco']
    t.add(torno([(pesc + 0.03, th - 0.03), (pesc + 0.035, th + 0.02)], 14), 'lenco', M((0, q, 0)))
    t.add(cone(0.05, 0.1, 6), 'lenco', M((0.06, q + th - 0.04, interp(pt, th - 0.05) * pz + 0.02), (math.pi, 0, 0.4), (1, 1, 0.5)))
    t.add(torno([(interp(pt, th * 0.18) * 1.03, th * 0.15), (interp(pt, th * 0.18) * 1.04, th * 0.22)], 18), 'cor_sombra', M((0, q, 0), esc=(1, 1, pz)))


# --- executor: magrelo curvado, camiseta verde folgada, cavanhaque ---
def cab_magrelo(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    cab.add(calota(R * 1.05, math.pi * 0.6, 18, 9), 'cabelo', M((0, cy + R * 0.12, -R * 0.06), (-0.5, 0, 0), (ce[0], ce[1], ce[2])))
    for i in range(9):
        a = (i / 9) * math.pi * 2
        cab.add(cone(R * 0.2, R * 0.55, 6), 'cabelo' if i % 2 else 'cabelo_escuro',
                M((math.sin(a) * R * 0.62, cy + R * 0.95, math.cos(a) * R * 0.5 - R * 0.12), (math.cos(a) * 0.8, 0, -math.sin(a) * 0.8)))
    cab.add(esfera(R * 0.8, 14, 9), 'cabelo', M((0, cy + R * 0.1, -R * 0.45), esc=(ce[0] * 1.05, 1.0, 0.6)))
    # queixo comprido + cavanhaque
    cab.add(esfera(R * 0.38, 12, 8), 'pele', M((0, cy - R * 0.8, R * 0.42), esc=(1, 1.15, 0.9)))
    cab.add(cone(R * 0.17, R * 0.45, 8), 'cabelo', M((0, cy - R * 1.02, R * 0.62), (math.pi + 0.35, 0, 0), (1, 1, 0.8)))
    for s in (-1, 1):
        cab.add(capsula(R * 0.06, R * 0.3, 8, 2), 'cabelo', M((s * R * ce[0] * 0.92, cy - R * 0.05, R * 0.2), esc=(0.6, 1, 1)))


def tronco_magrelo(t, c):
    q, th, pz = c['q'], c['th'], c['pz']
    t.add(toro(c['S']['pescoco'] + 0.03, 0.02, 14, 6), 'cor_sombra', M((0, q + th - 0.01, 0), (math.pi / 2, 0, 0), (1, 1, 1)))
    # barra solta da camiseta (folgada)
    t.add(torno([(0.25, 0.0), (0.26, 0.05)], 18), 'cor_sombra', M((0, q - 0.01, 0), esc=(1, 1, pz * 1.02)))


# --- rápido: cachorrão marrom de coleira ---
def cab_cao(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    cab.add(capsula(R * 0.34, R * 0.45, 14, 5), 'claro', M((0, cy - R * 0.32, R * 0.78), (math.pi / 2 - 0.12, 0, 0), (1.15, 1, 0.9)))
    cab.add(esfera(R * 0.16, 12, 8), 'focinho', M((0, cy - R * 0.14, R * 1.36), esc=(1.35, 1, 1)))
    cab.add(esfera(R * 0.32, 12, 8), 'pelo', M((0, cy + R * 0.62, R * 0.25), esc=(1.6, 0.55, 1)))
    cab.add(cone(R * 0.16, R * 0.4, 6), 'pelo_escuro', M((R * 0.05, cy + R * 0.9, R * 0.05), (-0.3, 0, -0.3)))
    for s in (-1, 1):
        cab.add(esfera(R * 0.14, 8, 6), 'claro', M((s * R * 0.42, cy - R * 0.05, R * 0.82), esc=(1, 0.8, 0.4)))


def tronco_cao(t, c):
    q, th = c['q'], c['th']
    t.add(esfera(0.17, 14, 10), 'claro', M((0, q + th * 0.45, 0.1), esc=(0.9, 1.15, 0.75)))
    t.add(torno([(0.15, th - 0.03), (0.155, th + 0.04)], 16), 'destaque', M((0, q, 0.01)))
    t.add(esfera(0.045, 8, 6), 'plaquinha', M((0, q + th - 0.04, 0.16), esc=(1, 1, 0.5)))


def extras_cao(partes, c):
    R, cy, q = c['R'], c['cy'], c['q']
    o = Parte('orelhas', (0, cy + R * 0.55, -0.02))
    for s in (-1, 1):
        o.add(capsula(R * 0.24, R * 0.7, 12, 4), 'pelo_escuro', M((s * R * 0.85, cy + R * 0.15, -R * 0.05), (0, 0, s * 0.22), (1, 1, 0.5)))
    partes['orelhas'] = o
    k = Parte('cauda', (0, q + 0.05, -0.18))
    k.add(capsula(0.045, 0.22, 10, 3, 0.03), 'pelo', M((0, q + 0.17, -0.25), (-0.6, 0, 0)))
    partes['cauda'] = k


# --- especialista: baixinha de óculos redondos e gola alta ---
def cab_baixinha(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    cab.add(calota(R * 1.08, math.pi * 0.5, 20, 10), 'cabelo', M((0, cy + R * 0.04, -R * 0.04), (-0.3, 0, 0), (ce[0] * 1.03, ce[1], ce[2])))
    # chanel: lados retos até o queixo e franja reta
    cab.add(esfera(R * 1.02, 18, 12), 'cabelo', M((0, cy - R * 0.12, -R * 0.3), esc=(1.12, 0.95, 0.85)))
    for s in (-1, 1):
        cab.add(capsula(R * 0.25, R * 0.55, 12, 4), 'cabelo', M((s * R * 0.92, cy - R * 0.32, R * 0.05), esc=(0.85, 1, 1.25)))
    cab.add(capsula(R * 0.2, R * 1.1, 12, 4), 'cabelo', M((0, cy + R * 0.6, R * 0.6), (0, 0, math.pi / 2), (1, 1, 0.75)))
    # óculos redondos
    oy, oz, ox = c['S']['olhoY'] * R, c['S']['olhoZ'] * R, c['S']['olhoX'] * R
    for s in (-1, 1):
        cab.add(toro(R * 0.27, R * 0.035, 20, 6), 'aro', M((s * ox, cy + oy, oz + 0.03)))
        cab.add(capsula(R * 0.025, R * 0.4, 6, 2), 'aro', M((s * R * 0.9, cy + oy, oz * 0.55), (math.pi / 2, 0, 0)))
    cab.add(capsula(R * 0.03, R * 0.1, 6, 2), 'aro', M((0, cy + oy + R * 0.02, oz + 0.05), (0, 0, math.pi / 2)))


def corpo_baixinha(corpo, c):
    q = c['q']
    corpo.add(torno([(0.0, q + 0.06), (0.17, q + 0.06), (0.24, q - 0.06), (0.27, q - 0.14)], 18, True, False), 'saia', M(esc=(1, 1, 0.88)))


def tronco_baixinha(t, c):
    q, th, pz, pt = c['q'], c['th'], c['pz'], c['pt']
    pesc = c['S']['pescoco']
    # gola alta (cor de detalhe) e frisos do suéter
    t.add(torno([(pesc + 0.035, th - 0.06), (pesc + 0.04, th + 0.05), (pesc + 0.03, th + 0.1), (pesc - 0.005, th + 0.1)], 16), 'destaque', M((0, q, 0)))
    for f in (0.3, 0.5, 0.7):
        y = th * f
        r = interp(pt, y)
        t.add(torno([(r * 1.012, y - 0.008), (r * 1.012, y + 0.008)], 18), 'friso', M((0, q, 0), esc=(1, 1, pz)))


# --- ajudantes: mascote cachorro-quente ---
def tronco_salsicha(t, c):
    q, th = c['q'], c['th']
    t.add(capsula(0.17, th * 0.75, 18, 5), 'cor', M((0, q + th * 0.5, 0)))
    for s in (-1, 1):
        t.add(capsula(0.13, th * 0.62, 14, 5), 'pao', M((s * 0.17, q + th * 0.42, -0.02), (0, 0, s * 0.05), (1, 1, 1.3)))
    for i in range(6):
        y = th * 0.16 + i * th * 0.11
        t.add(capsula(0.02, 0.1, 8, 2), 'destaque', M(((0.04 if i % 2 else -0.04), q + y, 0.165), (0, 0, 1.1 if i % 2 else -1.1), (1, 1, 0.7)))


def corpo_salsicha(corpo, c):
    q = c['q']
    corpo.add(esfera(0.2, 16, 10), 'pao', M((0, q + 0.02, -0.02), esc=(1.35, 0.55, 1.0)))


def cab_salsicha(cab, c):
    cy = c['cy']
    cab.add(torno([(0.168, -0.12), (0.17, 0.0)] + [(0.17 * math.cos(t), 0.17 * math.sin(t) * 1.15) for t in [i * math.pi / 2 / 6 for i in range(1, 7)]], 18, False, False), 'cor', M((0, cy, 0)))


# ---------------- elenco ----------------

PERFIL_C = [(0.0, 0.02), (0.2, 0.03), (0.225, 0.14), (0.225, 0.28), (0.2, 0.4), (0.12, 0.47), (0.0, 0.49)]
ELENCO = {
    'lider': dict(
        cores={'pele': '#f3c99b', 'cabelo': '#f5d061', 'cabelo_escuro': '#d9a92e', 'cor': '#f1f5f9', 'cor_sombra': '#d5dde8',
               'calca': '#2563eb', 'calca_dobra': '#3b82f6', 'destaque': '#f97316', 'sapato': '#3a2418', 'sola': '#efe7da', 'sobrancelha': '#a8741f'},
        P=dict(quadril=0.56, coxa=0.24, canela=0.22, troncoH=0.44, cabecaY=0.8, cabecaR=0.42, ombroX=0.22, ombroY=0.37, braco=0.2, antebraco=0.17, pernaX=0.1),
        tronco_perfil=PERFIL_C, prof=0.8, pescoco=0.06, cabeca=cab_lider, tronco=tronco_lider,
        olhos=olhos_chibi(1.0), olhoY=0.0, olhoZ=0.86, olhoX=0.36, bocaY=-0.42, sobrY=0.13,
        rBraco=0.072, rAnte=0.066, mao=0.08, rCoxa=0.1, rCanela=0.095, manga='longa',
    ),
    'ruiva': dict(
        cores={'pele': '#f6d3b3', 'cabelo': '#e8590c', 'cabelo_escuro': '#c2410c', 'cor': '#7c3aed', 'cor_sombra': '#6d28d9',
               'calca': '#c4b5fd', 'calca_dobra': '#a78bfa', 'destaque': '#c084fc', 'sapato': '#6d28d9', 'sola': '#4c1d95',
               'sobrancelha': '#9a3412', 'lenco': '#86efac'},
        P=dict(quadril=0.56, coxa=0.24, canela=0.22, troncoH=0.42, cabecaY=0.78, cabecaR=0.41, ombroX=0.2, ombroY=0.35, braco=0.2, antebraco=0.17, pernaX=0.09),
        tronco_perfil=[(0.0, 0.02), (0.17, 0.03), (0.16, 0.14), (0.2, 0.28), (0.19, 0.38), (0.11, 0.45), (0.0, 0.47)],
        prof=0.8, pescoco=0.055, cinto=False, pelve=False, cabeca=cab_ruiva, corpo=corpo_ruiva, tronco=tronco_ruiva,
        olhos=olhos_chibi(1.0, cilios=True), olhoY=0.0, olhoZ=0.86, olhoX=0.36, bocaY=-0.42, sobrY=0.135, nariz=0.03,
        rBraco=0.062, rAnte=0.056, mao=0.072, rCoxa=0.085, rCanela=0.075, barra=False, boca_calca=1.0, manga='longa',
        pe_alt=0.09, pe_larg=1.0,
    ),
    'magrelo': None,  # definido abaixo (versão "A ajustado")
    'cao': None,      # definido abaixo (versão "A ajustado")
    'baixinha': dict(
        cores={'pele': '#f3c99b', 'cabelo': '#7a4a24', 'cabelo_escuro': '#5a3418', 'cor': '#f97316', 'cor_sombra': '#ea580c',
               'calca': '#f97316', 'calca_dobra': '#ea580c', 'destaque': '#f97316', 'sapato': '#7f1d1d', 'sola': '#450a0a',
               'sobrancelha': '#5a3418', 'aro': '#111827', 'saia': '#c2410c', 'friso': '#ea580c'},
        P=dict(quadril=0.45, coxa=0.2, canela=0.17, troncoH=0.38, cabecaY=0.74, cabecaR=0.41, ombroX=0.21, ombroY=0.31, braco=0.17, antebraco=0.15, pernaX=0.09),
        tronco_perfil=[(0.0, 0.02), (0.21, 0.03), (0.23, 0.12), (0.23, 0.24), (0.21, 0.33), (0.12, 0.4), (0.0, 0.42)],
        prof=0.82, pescoco=0.06, cinto=False, pelve=False, cabeca=cab_baixinha, corpo=corpo_baixinha, tronco=tronco_baixinha,
        olhos=olhos_chibi(0.85), olhoY=0.02, olhoZ=0.86, olhoX=0.36, bocaY=-0.44, sobrY=0.16, sobr_ang=0.05, nariz=0.03,
        rBraco=0.07, rAnte=0.062, mao=0.07, rCoxa=0.085, rCanela=0.08, manga='longa', barra=False, boca_calca=1.0,
        pe_alt=0.09, pe_larg=1.05,
    ),
    'salsicha': dict(
        cores={'cor': '#c4512d', 'cor_sombra': '#a8401f', 'pao': '#e9b46a', 'destaque': '#ffd21f', 'luva': '#ffffff',
               'calca': '#c4512d', 'sapato': '#b91c1c', 'sola': '#f2f2f2', 'sobrancelha': '#5a1f1f', 'pele': '#c4512d'},
        P=dict(quadril=0.45, coxa=0.2, canela=0.17, troncoH=0.62, cabecaY=0.62, cabecaR=0.2, ombroX=0.25, ombroY=0.38, braco=0.18, antebraco=0.16, pernaX=0.1),
        tronco_perfil=PERFIL_C, torso_padrao=False, cabeca_padrao=False, cinto=False, pelve=False, prof=0.8,
        corpo=corpo_salsicha, tronco=tronco_salsicha, cabeca=cab_salsicha,
        olhos=olhos_chibi(0.72), olhoY=0.2, olhoZ=0.78, olhoX=0.34, bocaY=-0.22, bocaZ=0.84, boca_esc=0.8, sobrY=0.1,
        rBraco=0.05, rAnte=0.045, mao=0.075, mat_mao='luva', mao_estilo='luva', manga='curta_pelo', mat_manga='cor', mat_braco='cor',
        rCoxa=0.06, rCanela=0.055, barra=False, boca_calca=1.0, pe_alt=0.1, pe_larg=1.15,
    ),
}


# ---------------- magrelo e cachorrão: versão "A ajustado" ----------------
# As versões antigas (V1) ficam só como base de gerar_opcoes_mc.py; o app usa
# MAGRELO e CAO, montados por cima delas.

MAGRELO_V1 = dict(
    cores={'pele': '#f1c27d', 'cabelo': '#8b5a2b', 'cabelo_escuro': '#6b4220', 'cor': '#84cc16', 'cor_sombra': '#65a30d',
           'calca': '#7c4a1e', 'calca_dobra': '#8f5a2a', 'destaque': '#84cc16', 'sapato': '#3f2a1a', 'sola': '#2a1c10', 'sobrancelha': '#5a3a1a'},
    P=dict(quadril=0.68, coxa=0.31, canela=0.29, troncoH=0.5, cabecaY=0.84, cabecaR=0.36, ombroX=0.2, ombroY=0.43, braco=0.25, antebraco=0.23, pernaX=0.085),
    tronco_perfil=[(0.0, -0.02), (0.25, -0.01), (0.24, 0.12), (0.2, 0.3), (0.2, 0.42), (0.12, 0.49), (0.0, 0.51)],
    prof=0.72, pescoco=0.045, pescocoH=0.2, quadrilL=0.16, cinto=False, cabeca=cab_magrelo, tronco=tronco_magrelo,
    cabeca_esc=(0.9, 1.15, 0.95), queixo=0.2, nariz=0.05, nariz_esc=(0.9, 1.0, 1.3), bochechas=False,
    olhos=olhos_chibi(0.85, palpebra='pele'), olhoY=0.1, olhoZ=0.84, olhoX=0.36, bocaY=-0.5, sobrY=0.105, sobr_ang=-0.15,
    rBraco=0.05, rAnte=0.045, mao=0.07, rCoxa=0.07, rCanela=0.065, manga='curta', boca_calca=1.25, barra=False,
    pe_alt=0.1, pe_larg=1.1, pe_frente=0.08,
)
CAO_V1 = dict(
    cores={'pelo': '#a86b32', 'pelo_escuro': '#6b3f1d', 'claro': '#d9b07c', 'focinho': '#1b1b1b', 'destaque': '#2563eb',
           'plaquinha': '#facc15', 'sobrancelha': '#4a2a10'},
    P=dict(quadril=0.5, coxa=0.22, canela=0.2, troncoH=0.42, cabecaY=0.74, cabecaR=0.4, ombroX=0.21, ombroY=0.33, braco=0.2, antebraco=0.16, pernaX=0.11),
    tronco_perfil=[(0.0, 0.0), (0.22, 0.02), (0.25, 0.15), (0.23, 0.3), (0.17, 0.4), (0.08, 0.45), (0.0, 0.46)],
    prof=0.85, pescoco=0.1, mat_pescoco='pelo', mat_tronco='pelo', mat_pelve='pelo', mat_cabeca='pelo', mat_coxa='pelo', mat_canela='pelo',
    mat_manga='pelo', mat_braco='pelo', mat_mao='claro', mao_estilo='pata', manga='curta_pelo', cinto=False, barra=False, boca_calca=1.0,
    orelhas_humanas=False, bochechas=False, nariz=0, cabeca=cab_cao, tronco=tronco_cao, extras=extras_cao, pe='pata',
    olhos=olhos_chibi(0.8), olhoY=0.26, olhoZ=0.84, olhoX=0.3, bocaY=-0.62, bocaZ=1.08, sobrY=0.1,
    rBraco=0.075, rAnte=0.07, mao=0.085, rCoxa=0.11, rCanela=0.095, pe_larg=1.1, pe_frente=0.07,
)


def aleat(i, k=1.0):
    """Ruído fixo (o resultado não muda entre execuções)."""
    x = math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return x - math.floor(x)


def calombos(R, n=5, amp=0.09):
    """Deforma uma esfera em calombos (volume de cabelo bagunçado)."""
    def f(v):
        a = math.atan2(v.x, v.z)
        k = 1 + amp * math.sin(n * a + 0.7) * (0.6 + 0.4 * math.sin(3 * v.y / R + 1.1))
        v.x *= k
        v.z *= k
        v.y *= 1 + amp * 0.6 * math.sin(n * a * 1.3)
        return v
    return f


def pontas(cab, R, cy, n, y, raio, prof, comp, larg, mats, livre=0.75, abrir=0.35, semente=1, z0=0.0):
    """Pontas de cabelo caindo em volta da cabeça (deixa a frente livre)."""
    for i in range(n):
        a = livre + (2 * math.pi - 2 * livre) * (i + 0.5) / n + (aleat(i, semente) - 0.5) * 0.2
        L = comp * (0.75 + 0.5 * aleat(i, semente + 2))
        cab.add(cone(larg, L, 7), mats[i % len(mats)],
                M((math.sin(a) * raio, cy + y, math.cos(a) * prof + z0), (math.pi - abrir * math.cos(a), 0, -abrir * math.sin(a)), (1, 1, 0.65)))


def dedos_maos(partes, c, mat, n=3, pads=None):
    P, S, q = c['P'], c['S'], c['q']
    mh = S['mao']
    for lado, L in ((1, 'E'), (-1, 'D')):
        ox_ = P['ombroX'] * lado
        cy_ = q + P['ombroY'] - P['braco']
        my = cy_ - P['antebraco'] - mh * 0.45
        p = partes[f'braco{L}_c']
        for k in range(n):
            dx = (k - (n - 1) / 2) * mh * 0.55
            p.add(esfera(mh * 0.36, 8, 6), mat, M((ox_ + dx * 0.35, my - mh * 0.78, mh * 0.35 + dx * 0.0), esc=(1, 0.9, 1)))
        if pads:
            p.add(esfera(mh * 0.42, 8, 6), pads, M((ox_ - lado * mh * 0.62, my - mh * 0.05, 0), esc=(0.3, 1, 0.9)))


def dedos_pes(partes, c, mat, n=3, frente=0.07, pads=None):
    P = c['P']
    for lado, L in ((1, 'E'), (-1, 'D')):
        px = P['pernaX'] * lado
        p = partes[f'perna{L}_j']
        for k in range(n):
            dx = (k - (n - 1) / 2) * 0.05
            p.add(esfera(0.042, 8, 6), mat, M((px + dx, 0.06, frente + 0.12), esc=(1, 0.8, 1.1)))
        if pads:
            p.add(esfera(0.05, 8, 6), pads, M((px, 0.075, frente + 0.155), esc=(1, 0.6, 0.35)))


def barra_manga(partes, c, mat, folga=1.55):
    P, S, q = c['P'], c['S'], c['q']
    rb, B = S['rBraco'], P['braco']
    for lado, L in ((1, 'E'), (-1, 'D')):
        ox_, oy_ = P['ombroX'] * lado, q + P['ombroY']
        partes[f'braco{L}_o'].add(toro(rb * folga, 0.012, 14, 6), mat, M((ox_, oy_ - B * 0.5, 0), (math.pi / 2, 0, 0)))


def joelhos(partes, c, mat, r):
    P, q = c['P'], c['q']
    for lado, L in ((1, 'E'), (-1, 'D')):
        px = P['pernaX'] * lado
        partes[f'perna{L}_j'].add(esfera(r, 10, 7), mat, M((px, q - P['coxa'], r * 0.35), esc=(1, 0.9, 0.9)))


def manchas(parte, lista, mat='mancha'):
    for (x, y, z, r, ex, ey, rot) in lista:
        parte.add(esfera(r, 12, 8), mat, M((x, y, z), rot, (ex, ey, 0.35)))


def pomo(t, c):
    q, th = c['q'], c['th']
    t.add(esfera(0.022, 8, 6), 'pele', M((0, q + th + 0.07, c['S']['pescoco'] * 0.85), esc=(1, 1.3, 0.8)))


def camiseta_folgada(t, c, gola='v'):
    q, th, pz, pt = c['q'], c['th'], c['pz'], c['pt']
    pesc = c['S']['pescoco']
    # barra larga e solta, caindo abaixo do quadril
    t.add(torno([(pt[1][0] * 1.0, pt[1][1] - 0.005), (pt[1][0] * 1.04, pt[1][1] + 0.05)], 20), 'cor_sombra', M((0, q, 0), esc=(1, 1, pz * 1.02)))
    # dobras verticais da camiseta (frente e lados)
    for k, ang in enumerate((-0.5, 0.35, 2.4, -2.6)):
        y0 = th * 0.12
        rr = interp(pt, y0)
        t.add(capsula(0.018, th * 0.35, 8, 2), 'cor_sombra', M((math.sin(ang) * rr * 0.98, q + y0 + th * 0.12, math.cos(ang) * rr * pz * 0.98), (0, 0, 0.08 * (1 if k % 2 else -1)), (1, 1, 0.5)))
    gz = interp(pt, th - 0.04) * pz
    if gola == 'v':
        for s in (-1, 1):
            t.add(capsula(0.014, 0.13, 8, 2), 'destaque', M((s * 0.035, q + th - 0.06, gz + 0.004), (0.25, 0, s * 0.42), (1, 1, 0.6)))
        t.add(toro(pesc + 0.032, 0.014, 16, 6, math.pi * 1.2, math.pi * 0.9), 'destaque', M((0, q + th - 0.005, -0.01), (math.pi / 2 - 0.25, 0, 0)))
        t.add(esfera(0.04, 8, 6), 'pele', M((0, q + th - 0.05, gz - 0.012), esc=(0.9, 1.4, 0.4)))
    elif gola == 'redonda':
        t.add(toro(pesc + 0.035, 0.016, 16, 6), 'destaque', M((0, q + th - 0.01, 0.0), (math.pi / 2 - 0.2, 0, 0)))
    else:  # canoa
        t.add(toro(pesc + 0.085, 0.017, 20, 6), 'destaque', M((0, q + th - 0.012, -0.005), (math.pi / 2 - 0.12, 0, 0), (1.15, 1, 0.8)))


def orelhas_cao(partes, c, comp, larg, abre=0.18, mat='pelo_escuro', x=0.82, y=0.15):
    R, cy = c['R'], c['cy']
    o = Parte('orelhas', (0, cy + R * 0.55, -0.02))
    # abas finas penduradas do lado de fora da cabeça (planas em X, largas em Z)
    ce = c['ce']
    for s in (-1, 1):
        topo_y = cy + R * y
        o.add(capsula(larg, comp, 14, 5, larg * 0.7), mat,
              M((s * (R * ce[0] * x + larg * 0.2 + comp * 0.5 * math.sin(abre)), topo_y - comp * 0.5, -R * 0.05), (0.08, 0, s * abre), (0.36, 1, 1)))
        o.add(esfera(larg * 0.8, 10, 7), mat, M((s * R * ce[0] * (x - 0.06), topo_y + larg * 0.3, -R * 0.05), esc=(0.6, 0.7, 1)))
    partes['orelhas'] = o


def cab_magrelo_A2(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    # nuca e volume mais alto e mais estreito, com calombos fortes (contorno irregular)
    cab.add(esfera(R * 0.9, 16, 10), 'cabelo', M((0, cy + R * 0.05, -R * 0.42), esc=(ce[0] * 1.05, 1.05, 0.64)))
    cab.add(esfera(R * 1.0, 24, 14), 'cabelo', M((0, cy + R * 0.5, -R * 0.12), (-0.25, 0, 0), (ce[0] * 1.06, 0.72, 1.0)), True, calombos(R, 7, 0.14))
    # tufos espetados para cima, cada um para um lado
    for i, (x, z, rz, rx, L) in enumerate(((-0.35, 0.15, 0.6, 0.3, 0.42), (0.0, 0.05, -0.1, -0.2, 0.5), (0.35, 0.1, -0.7, 0.25, 0.4), (-0.1, -0.35, 0.3, -0.7, 0.4))):
        cab.add(capsula(R * 0.14, R * L, 10, 3, R * 0.04), 'cabelo_escuro' if i % 2 else 'cabelo',
                M((x * R, cy + R * 1.08, z * R), (rx, 0, rz)))
    pontas(cab, R, cy, 14, R * 0.15, R * ce[0] * 1.0, R * 0.86, R * 0.55, R * 0.17, ['cabelo', 'cabelo_escuro'], livre=1.15, abrir=0.35, semente=7, z0=-R * 0.1)
    # franja varrida para o lado, mechas de tamanhos diferentes (deixa ver a testa)
    for i, (x, L, rz) in enumerate(((-0.42, 0.34, 0.5), (-0.22, 0.55, 0.5), (0.02, 0.45, 0.45), (0.28, 0.32, 0.4), (0.5, 0.38, 0.2))):
        cab.add(capsula(R * 0.12, R * L, 10, 3, R * 0.035), 'cabelo' if i % 2 else 'cabelo_escuro',
                M((x * R, cy + R * 0.68, R * (0.72 - abs(x) * 0.3)), (-0.75, 0, rz), (1, 1, 0.6)))
    # queixo pequeno e delicado + cavanhaque curto acompanhando
    cab.add(esfera(R * 0.2, 12, 8), 'pele', M((0, cy - R * 0.78, R * 0.52), esc=(0.95, 0.95, 0.85)))
    for i in range(5):
        x = (i - 2) * R * 0.045
        L = R * (0.1 + 0.07 * (1 - abs(i - 2) / 2))
        cab.add(capsula(R * 0.022, L, 6, 2, R * 0.01), 'cabelo_escuro' if i % 2 else 'cabelo',
                M((x, cy - R * 0.92 - L * 0.3, R * 0.6), (0.3, 0, x * 1.5), (1, 1, 1)))
    for s in (-1, 1):  # costeletas
        cab.add(capsula(R * 0.055, R * 0.28, 8, 2), 'cabelo', M((s * R * ce[0] * 0.92, cy - R * 0.02, R * 0.18), esc=(0.6, 1, 1)))


def tronco_magrelo_A(t, c):
    camiseta_folgada(t, c, 'v')
    pomo(t, c)


def extras_magrelo_A(partes, c):
    barra_manga(partes, c, 'destaque', 1.6)
    joelhos(partes, c, 'calca', 0.072)


def cab_cao_A2(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    # focinho longo, mais fino embaixo, e queixo pequeno
    cab.add(capsula(R * 0.27, R * 0.72, 16, 5, R * 0.24), 'claro', M((0, cy - R * 0.25, R * 0.97), (math.pi / 2 - 0.1, 0, 0), (1.0, 1, 0.78)))
    cab.add(esfera(R * 0.3, 12, 8), 'pelo', M((0, cy - R * 0.08, R * 0.95), (0.12, 0, 0), (0.82, 0.5, 1.9)))
    cab.add(esfera(R * 0.21, 14, 9), 'focinho', M((0, cy - R * 0.17, R * 1.66), esc=(1.35, 0.95, 1)))
    cab.add(esfera(R * 0.06, 8, 5), 'brilho', M((R * 0.08, cy - R * 0.08, R * 1.83), esc=(1, 0.7, 0.5)))
    cab.add(esfera(R * 0.13, 12, 8), 'claro', M((0, cy - R * 0.47, R * 1.08), esc=(1.0, 0.6, 1.0)))  # queixinho
    for s in (-1, 1):
        for k in range(3):  # pontinhos de bigode
            cab.add(esfera(R * 0.022, 6, 4), 'pelo_escuro', M((s * R * (0.14 + 0.06 * k), cy - R * (0.28 + 0.04 * (k % 2)), R * (1.42 - 0.04 * k))))
    cab.add(esfera(R * 0.32, 12, 8), 'pelo_escuro', M((-R * 0.25, cy + R * 0.48, R * 0.45), (0.5, 0, 0.4), (1.1, 0.55, 0.7)))  # mancha no olho
    cab.add(cone(R * 0.13, R * 0.35, 6), 'pelo_escuro', M((R * 0.02, cy + R * 0.93, R * 0.1), (-0.3, 0, -0.25)))


def plaquinha_cao(t, y, z):
    t.add(toro(0.016, 0.005, 10, 5), 'plaquinha', M((0, y + 0.03, z)))
    t.add(esfera(0.045, 10, 6), 'plaquinha', M((0, y - 0.02, z + 0.01), esc=(1, 1, 0.35)))


def tronco_cao_A(t, c):
    q, th = c['q'], c['th']
    t.add(esfera(0.16, 14, 10), 'claro', M((0, q + th * 0.5, 0.1), esc=(0.85, 1.2, 0.72)))
    t.add(torno([(0.13, th - 0.02), (0.14, th + 0.05)], 16), 'destaque', M((0, q, 0.0)))
    plaquinha_cao(t, q + th - 0.04, 0.16)
    manchas(t, [(0.08, q + th * 0.55, -0.17, 0.09, 1.2, 1, (0.2, 0.3, 0)), (-0.12, q + th * 0.25, -0.15, 0.07, 1, 1.2, (0, -0.4, 0)),
                (0.18, q + th * 0.6, 0.0, 0.06, 1, 1.3, (0, 1.4, 0))])


def extras_cao_A(partes, c):
    R, q = c['R'], c['q']
    orelhas_cao(partes, c, R * 0.95, R * 0.26, 0.08, x=0.98, y=0.45)
    k = Parte('cauda', (0, q + 0.05, -0.18))
    k.add(capsula(0.035, 0.18, 10, 3, 0.03), 'pelo', M((0, q + 0.12, -0.24), (-0.9, 0, 0)))
    k.add(capsula(0.03, 0.12, 10, 3, 0.02), 'pelo', M((0, q + 0.27, -0.3), (-0.1, 0, 0)))
    k.add(esfera(0.035, 8, 6), 'pelo_escuro', M((0, q + 0.35, -0.29)))
    partes['cauda'] = k
    dedos_maos(partes, c, 'claro')
    dedos_pes(partes, c, 'claro')
    manchas(partes['pernaD_q'], [(-c['P']['pernaX'] - 0.05, q - 0.08, 0.04, 0.05, 1, 1.2, (0, -1.2, 0))])


MAGRELO = dict(
    MAGRELO_V1,
    cores=dict(MAGRELO_V1['cores'], **{
        'cabelo': '#8a5a2c', 'cabelo_escuro': '#5e3b1c', 'cor': '#7cc316', 'cor_sombra': '#5f9a12', 'destaque': '#84cc16',
        'calca': '#6d4220', 'calca_dobra': '#7c4c25', 'sapato': '#4a3020', 'sola': '#e8dcc8', 'sobrancelha': '#4a2d14',
        'sarda': '#c98a52', 'boca_int': '#7a2a2a'}),
    tronco_perfil=[(0.0, -0.13), (0.27, -0.12), (0.27, 0.0), (0.24, 0.16), (0.21, 0.32), (0.21, 0.42), (0.12, 0.49), (0.0, 0.51)],
    cabeca=cab_magrelo_A2, tronco=tronco_magrelo_A, extras=extras_magrelo_A,
    olhos=olhos_chibi(0.9, palpebra='pele'), olhoY=0.12, sobrY=0.12, sobr_ang=-0.25, sobr=(0.1, 0.024),
    nariz=0.055, nariz_esc=(0.85, 1.0, 1.4), boca_calca=1.45, pe_larg=1.3, pe_frente=0.1, pe_alt=0.11,
    queixo=0.0, cabeca_esc=(0.92, 1.08, 0.95), bocaY=-0.46,
)

CAO = dict(
    CAO_V1,
    cores=dict(CAO_V1['cores'], **{
        'pelo': '#b07136', 'pelo_escuro': '#6e401c', 'claro': '#e2bb86', 'focinho': '#1b1b1b', 'mancha': '#5a3417',
        'lingua': '#f27c8b', 'almofada': '#f4a6b0', 'plaquinha': '#facc15', 'destaque': '#2563eb', 'sobrancelha': '#3e220c'}),
    P=dict(quadril=0.54, coxa=0.24, canela=0.22, troncoH=0.44, cabecaY=0.76, cabecaR=0.38, ombroX=0.2, ombroY=0.35, braco=0.21, antebraco=0.17, pernaX=0.1),
    tronco_perfil=[(0.0, 0.0), (0.2, 0.02), (0.23, 0.15), (0.21, 0.3), (0.15, 0.4), (0.08, 0.45), (0.0, 0.46)],
    cabeca=cab_cao_A2, tronco=tronco_cao_A, extras=extras_cao_A, cabeca_esc=(0.95, 1.0, 0.95),
    olhos=olhos_chibi(0.95), olhoY=0.32, olhoZ=0.82, olhoX=0.31, bocaY=-0.44, bocaZ=1.33, sobrY=0.12, sobr_ang=-0.1, sobr=(0.09, 0.025),
    mao=0.08, rBraco=0.065, rAnte=0.06, rCoxa=0.095, rCanela=0.08,
)

ELENCO['magrelo'] = MAGRELO
ELENCO['cao'] = CAO


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def exportar(nome, S):
    limpar()
    cores = dict(BASE_CORES)
    cores.update(S['cores'])
    col = bpy.context.scene.collection
    partes = montar(S)
    obs = [p.criar(col, cores) for p in partes.values()]
    for o in obs:
        o.select_set(True)
    bpy.context.scene['goatoffice'] = json.dumps({'versao': 1, 'personagem': nome, 'P': S['P']})
    caminho = os.path.join(SAIDA, f'{nome}.glb')
    bpy.ops.export_scene.gltf(filepath=caminho, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_cameras=False, export_lights=False, export_animations=False,
                              export_extras=True)
    faces = sum(len(o.data.polygons) for o in obs)
    print(f'[elenco] {nome}: {caminho} ({os.path.getsize(caminho) // 1024} KB, {faces} faces)')


if __name__ == '__main__':
    for nome, S in ELENCO.items():
        if SO and nome not in SO:
            continue
        exportar(nome, S)
