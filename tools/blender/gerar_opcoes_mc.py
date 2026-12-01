# Opções novas do magrelo (Executor) e do cachorrão (Rápido) no estilo C.
# Mesma divisão de partes do elenco (compatível com public/js/boneco.js).
#
# Uso:
#   set DISABLE_TELEMETRY=true
#   blender.exe --background --factory-startup --python tools/blender/gerar_opcoes_mc.py -- tools/blender/saida
# Gera saida/magrelo_{A,B,C}.glb e saida/cao_{A,B,C}.glb. Depois:
#   node tools/blender/montar_opcoes_mc.js
import copy
import json
import math
import os
import sys

import bpy

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gerar_elenco as E  # noqa: E402
from geo import M, Parte, calota, capsula, caixa, cone, esfera, interp, toro, torno  # noqa: E402

SAIDA = E.SAIDA


def aleat(i, k=1.0):
    """Ruído fixo (o resultado não muda entre execuções)."""
    x = math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return x - math.floor(x)


# ---------------- peças comuns ----------------

def mechas(cab, R, cy, n, altura, raio_h, prof, comp, larg, mats, frente_livre=0.9, inclinar=0.7, semente=1, z0=0.0):
    """Tufos que nascem no alto da cabeça e caem para fora (cabelo bagunçado)."""
    for i in range(n):
        a = -math.pi + frente_livre + (2 * math.pi - 2 * frente_livre) * (i + 0.5) / n
        a += (aleat(i, semente) - 0.5) * 0.25
        h = altura + (aleat(i, semente + 1) - 0.5) * R * 0.12
        L = comp * (0.85 + 0.3 * aleat(i, semente + 2))
        th = inclinar * (0.85 + 0.3 * aleat(i, semente + 3))
        cab.add(capsula(larg, L, 10, 3, larg * 0.45), mats[i % len(mats)],
                M((math.sin(a) * raio_h, cy + h, math.cos(a) * prof + z0), (-th * math.cos(a), 0, th * math.sin(a)), (1, 1, 0.7)))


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


# ======================= MAGRELO =======================
BASE_MAG = E.MAGRELO_V1


def mag_cores(**kw):
    c = dict(BASE_MAG['cores'])
    c.update({'cabelo': '#8a5a2c', 'cabelo_escuro': '#5e3b1c', 'cor': '#7cc316', 'cor_sombra': '#5f9a12', 'destaque': '#84cc16',
              'calca': '#6d4220', 'calca_dobra': '#7c4c25', 'sapato': '#4a3020', 'sola': '#e8dcc8', 'sobrancelha': '#4a2d14',
              'sarda': '#c98a52', 'boca_int': '#7a2a2a'})
    c.update(kw)
    return c


def magrelo_base(**kw):
    S = copy.deepcopy({k: v for k, v in BASE_MAG.items() if not callable(v)})
    for k, v in BASE_MAG.items():
        if callable(v):
            S[k] = v
    S.update(kw)
    return S


def pomo(t, c):
    q, th = c['q'], c['th']
    t.add(esfera(0.022, 8, 6), 'pele', M((0, q + th + 0.07, c['S']['pescoco'] * 0.85), esc=(1, 1.3, 0.8)))


def camiseta_folgada(t, c, gola='v'):
    q, th, pz, pt = c['q'], c['th'], c['pz'], c['pt']
    pesc = c['S']['pescoco']
    # barra larga e solta, caindo abaixo do quadril
    r0 = pt[0][0] if pt[0][0] > 0 else pt[1][0]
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


def pernas_magras(partes, c):
    pass


# --- A: desleixado ---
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


def mop(cab, R, cy, ce, esc=(1.12, 0.8, 1.08), y=0.42, z=-0.08, n=5):
    cab.add(esfera(R * 1.0, 24, 14), 'cabelo', M((0, cy + R * y, R * z), (-0.2, 0, 0), (ce[0] * esc[0], esc[1], esc[2])), True, calombos(R, n))


def cab_mag_A(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    # esfregão de cabelo: volume com calombos + pontas caindo dos lados e atrás
    cab.add(esfera(R * 0.92, 16, 10), 'cabelo', M((0, cy + R * 0.02, -R * 0.4), esc=(ce[0] * 1.08, 1.08, 0.66)))
    mop(cab, R, cy, ce)
    pontas(cab, R, cy, 14, R * 0.12, R * ce[0] * 1.0, R * 0.88, R * 0.5, R * 0.17, ['cabelo', 'cabelo_escuro'], livre=1.25, abrir=0.3, semente=3, z0=-R * 0.1)
    # franja picada caindo na testa
    for i, x in enumerate((-0.42, -0.18, 0.08, 0.34)):
        cab.add(cone(R * 0.15, R * (0.3 + 0.08 * (i % 2)), 7), 'cabelo' if i % 2 else 'cabelo_escuro',
                M((x * R, cy + R * 0.62, R * 0.76 - abs(x) * R * 0.25), (math.pi - 0.4, 0, x * 0.5), (1, 1, 0.55)))
    # queixo comprido e cavanhaque ralo (fiapos)
    cab.add(esfera(R * 0.36, 12, 8), 'pele', M((0, cy - R * 0.82, R * 0.42), esc=(1, 1.15, 0.9)))
    for i in range(7):
        x = (i - 3) * R * 0.055
        L = R * (0.22 + 0.12 * (1 - abs(i - 3) / 3))
        cab.add(capsula(R * 0.028, L, 6, 2, R * 0.012), 'cabelo_escuro' if i % 2 else 'cabelo',
                M((x, cy - R * 1.02 - L * 0.3, R * 0.6), (0.35, 0, x * 1.2), (1, 1, 1)))
    for s in (-1, 1):  # costeletas
        cab.add(capsula(R * 0.06, R * 0.32, 8, 2), 'cabelo', M((s * R * ce[0] * 0.92, cy - R * 0.05, R * 0.18), esc=(0.6, 1, 1)))


def tronco_mag_A(t, c):
    camiseta_folgada(t, c, 'v')
    pomo(t, c)


def extras_mag_A(partes, c):
    barra_manga(partes, c, 'destaque', 1.6)
    joelhos(partes, c, 'calca', 0.072)


MAG_A = magrelo_base(
    cores=mag_cores(),
    tronco_perfil=[(0.0, -0.13), (0.27, -0.12), (0.27, 0.0), (0.24, 0.16), (0.21, 0.32), (0.21, 0.42), (0.12, 0.49), (0.0, 0.51)],
    cabeca=cab_mag_A, tronco=tronco_mag_A, extras=extras_mag_A,
    olhos=E.olhos_chibi(0.9, palpebra='pele'), olhoY=0.12, sobrY=0.12, sobr_ang=-0.25, sobr=(0.1, 0.024),
    nariz=0.055, nariz_esc=(0.85, 1.0, 1.4), boca_calca=1.45, pe_larg=1.3, pe_frente=0.1, pe_alt=0.11,
)


# --- B: franjão ---
def cab_mag_B(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    cab.add(calota(R * 1.07, math.pi * 0.5, 20, 9), 'cabelo', M((0, cy + R * 0.08, -R * 0.04), (-0.35, 0, 0), (ce[0] * 1.02, ce[1], ce[2])))
    cab.add(esfera(R * 0.95, 16, 10), 'cabelo', M((0, cy - R * 0.05, -R * 0.4), esc=(ce[0] * 1.08, 1.1, 0.65)))
    # franjão: mechas compridas penteadas para a frente, cobrindo a testa até as sobrancelhas
    for i in range(7):
        x = (i - 3) * 0.17
        cab.add(capsula(R * 0.15, R * 0.5, 10, 3, R * 0.05), 'cabelo' if i % 2 else 'cabelo_escuro',
                M((x * R, cy + R * 0.56, R * (0.8 - abs(x) * 0.4)), (-0.85, 0, -x * 0.35), (1, 1, 0.6)))
    pontas(cab, R, cy, 12, -R * 0.05, R * ce[0] * 1.0, R * 0.85, R * 0.55, R * 0.16, ['cabelo', 'cabelo_escuro'], livre=1.35, abrir=0.15, semente=5, z0=-R * 0.15)
    for s in (-1, 1):  # costeletas compridas
        cab.add(capsula(R * 0.08, R * 0.45, 8, 2), 'cabelo', M((s * R * ce[0] * 0.92, cy - R * 0.15, R * 0.18), esc=(0.6, 1, 1)))
    cab.add(esfera(R * 0.36, 12, 8), 'pele', M((0, cy - R * 0.82, R * 0.42), esc=(1, 1.15, 0.9)))
    # cavanhaque em ponta e bigodinho ralo
    cab.add(cone(R * 0.15, R * 0.55, 10), 'cabelo_escuro', M((0, cy - R * 1.02, R * 0.6), (math.pi + 0.25, 0, 0), (1, 1, 0.75)))


def tronco_mag_B(t, c):
    camiseta_folgada(t, c, 'redonda')
    pomo(t, c)


def extras_mag_B(partes, c):
    barra_manga(partes, c, 'destaque', 1.75)


MAG_B = magrelo_base(
    cores=mag_cores(cabelo='#7a4a22', cabelo_escuro='#4f2f14', cor='#6fb515', cor_sombra='#558c10'),
    tronco_perfil=[(0.0, -0.1), (0.28, -0.09), (0.27, 0.02), (0.23, 0.18), (0.21, 0.32), (0.21, 0.42), (0.12, 0.49), (0.0, 0.51)],
    cabeca=cab_mag_B, tronco=tronco_mag_B, extras=extras_mag_B,
    olhos=E.olhos_chibi(0.85, palpebra='pele'), olhoY=0.06, sobrY=0.12, sobr_ang=0.2, sobr=(0.09, 0.022),
    nariz=0.065, nariz_esc=(0.8, 0.95, 1.7), boca_calca=1.35, pe_larg=1.25, pe_frente=0.09, rBraco=0.045, rAnte=0.04,
)


# --- C: varapau ---
def cab_mag_C(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    cab.add(calota(R * 1.05, math.pi * 0.58, 20, 9), 'cabelo', M((0, cy + R * 0.1, -R * 0.06), (-0.5, 0, 0), (ce[0], ce[1], ce[2])))
    cab.add(esfera(R * 0.85, 16, 10), 'cabelo', M((0, cy + R * 0.05, -R * 0.45), esc=(ce[0] * 1.05, 1.0, 0.6)))
    # topete alto jogado para trás, em camadas
    cab.add(esfera(R * 0.62, 14, 9), 'cabelo', M((0, cy + R * 0.95, R * 0.12), (-0.7, 0, 0), (1.05, 0.7, 1.35)))
    cab.add(esfera(R * 0.45, 12, 8), 'cabelo_escuro', M((R * 0.08, cy + R * 1.22, -R * 0.12), (-0.9, 0, 0.1), (0.95, 0.65, 1.3)))
    cab.add(cone(R * 0.2, R * 0.5, 8), 'cabelo', M((0, cy + R * 1.2, -R * 0.45), (-2.2, 0, 0)))
    for s in (-1, 1):  # orelhas de abano
        cab.add(esfera(R * 0.27, 10, 8), 'pele', M((s * R * ce[0] * 1.08, cy - R * 0.02, -R * 0.04), (0, -s * 0.5, 0), (0.35, 1, 0.8)))
        cab.add(esfera(R * 0.15, 8, 6), 'orelha', M((s * R * ce[0] * 1.13, cy - R * 0.02, R * 0.0), (0, -s * 0.5, 0), (0.3, 1, 0.7)))
        for k in range(3):  # sardas
            cab.add(esfera(R * 0.03, 6, 4), 'sarda', M((s * R * (0.42 + 0.09 * k), cy - R * (0.12 + 0.05 * (k % 2)), R * ce[2] * 0.86 - k * R * 0.03), esc=(1, 1, 0.4)))
    cab.add(esfera(R * 0.34, 12, 8), 'pele', M((0, cy - R * 0.84, R * 0.4), esc=(0.95, 1.2, 0.9)))
    # barbicha
    cab.add(capsula(R * 0.07, R * 0.38, 8, 3, R * 0.03), 'cabelo_escuro', M((0, cy - R * 1.15, R * 0.55), (0.25, 0, 0)))


def tronco_mag_C(t, c):
    camiseta_folgada(t, c, 'canoa')
    pomo(t, c)


def extras_mag_C(partes, c):
    barra_manga(partes, c, 'destaque', 1.5)
    joelhos(partes, c, 'calca', 0.07)


MAG_C = magrelo_base(
    cores=mag_cores(cabelo='#93602e', cabelo_escuro='#6a4220'),
    P=dict(quadril=0.76, coxa=0.35, canela=0.33, troncoH=0.5, cabecaY=0.84, cabecaR=0.35, ombroX=0.2, ombroY=0.43, braco=0.27, antebraco=0.25, pernaX=0.085),
    tronco_perfil=[(0.0, -0.08), (0.25, -0.07), (0.25, 0.04), (0.21, 0.2), (0.2, 0.32), (0.22, 0.42), (0.13, 0.49), (0.0, 0.51)],
    cabeca=cab_mag_C, tronco=tronco_mag_C, extras=extras_mag_C, orelhas_humanas=False,
    olhos=E.olhos_chibi(0.88), olhoY=0.08, sobrY=0.14, sobr_ang=0.05, nariz=0.05, nariz_esc=(0.9, 1.0, 1.4),
    boca_calca=1.35, pe_larg=1.3, pe_frente=0.1, rCoxa=0.065, rCanela=0.06,
)


# ======================= CACHORRÃO =======================
BASE_CAO = E.CAO_V1


def cao_cores(**kw):
    c = dict(BASE_CAO['cores'])
    c.update({'pelo': '#b07136', 'pelo_escuro': '#6e401c', 'claro': '#e2bb86', 'focinho': '#1b1b1b', 'mancha': '#5a3417',
              'lingua': '#f27c8b', 'almofada': '#f4a6b0', 'plaquinha': '#facc15', 'destaque': '#2563eb', 'sobrancelha': '#3e220c'})
    c.update(kw)
    return c


def cao_base(**kw):
    S = {k: (copy.deepcopy(v) if not callable(v) else v) for k, v in BASE_CAO.items()}
    S.update(kw)
    return S


def orelhas(partes, c, comp, larg, abre=0.18, mat='pelo_escuro', x=0.82, y=0.15):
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


# --- A: focinho comprido ---
def cab_cao_A(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    # focinho longo, um pouco caído, com bochechas e nariz grande
    cab.add(capsula(R * 0.3, R * 0.75, 16, 5, R * 0.26), 'claro', M((0, cy - R * 0.3, R * 0.95), (math.pi / 2 - 0.12, 0, 0), (1.05, 1, 0.92)))
    cab.add(esfera(R * 0.3, 12, 8), 'pelo', M((0, cy - R * 0.1, R * 0.95), (0.12, 0, 0), (0.85, 0.5, 1.9)))
    cab.add(esfera(R * 0.21, 14, 9), 'focinho', M((0, cy - R * 0.2, R * 1.68), esc=(1.35, 0.95, 1)))
    cab.add(esfera(R * 0.06, 8, 5), 'brilho', M((R * 0.08, cy - R * 0.11, R * 1.85), esc=(1, 0.7, 0.5)))
    cab.add(esfera(R * 0.22, 12, 8), 'claro', M((0, cy - R * 0.62, R * 0.95), esc=(1.1, 0.6, 1.1)))  # queixo
    for s in (-1, 1):
        for k in range(3):  # pontinhos de bigode
            cab.add(esfera(R * 0.022, 6, 4), 'pelo_escuro', M((s * R * (0.15 + 0.06 * k), cy - R * (0.33 + 0.04 * (k % 2)), R * (1.42 - 0.04 * k))))
    cab.add(esfera(R * 0.32, 12, 8), 'pelo_escuro', M((-R * 0.25, cy + R * 0.48, R * 0.45), (0.5, 0, 0.4), (1.1, 0.55, 0.7)))  # mancha no olho
    cab.add(cone(R * 0.13, R * 0.35, 6), 'pelo_escuro', M((R * 0.02, cy + R * 0.93, R * 0.1), (-0.3, 0, -0.25)))


def tronco_cao_A(t, c):
    q, th = c['q'], c['th']
    t.add(esfera(0.16, 14, 10), 'claro', M((0, q + th * 0.5, 0.1), esc=(0.85, 1.2, 0.72)))
    t.add(torno([(0.13, th - 0.02), (0.14, th + 0.05)], 16), 'destaque', M((0, q, 0.0)))
    t.add(*torus_tag(t, q + th - 0.04, 0.16))
    manchas(t, [(0.08, q + th * 0.55, -0.17, 0.09, 1.2, 1, (0.2, 0.3, 0)), (-0.12, q + th * 0.25, -0.15, 0.07, 1, 1.2, (0, -0.4, 0)),
                (0.18, q + th * 0.6, 0.0, 0.06, 1, 1.3, (0, 1.4, 0))])


def torus_tag(t, y, z):
    t.add(toro(0.016, 0.005, 10, 5), 'plaquinha', M((0, y + 0.03, z)))
    return esfera(0.045, 10, 6), 'plaquinha', M((0, y - 0.02, z + 0.01), esc=(1, 1, 0.35))


def extras_cao_A(partes, c):
    R, q = c['R'], c['q']
    orelhas(partes, c, R * 0.95, R * 0.26, 0.08, x=0.98, y=0.45)
    k = Parte('cauda', (0, q + 0.05, -0.18))
    k.add(capsula(0.035, 0.18, 10, 3, 0.03), 'pelo', M((0, q + 0.12, -0.24), (-0.9, 0, 0)))
    k.add(capsula(0.03, 0.12, 10, 3, 0.02), 'pelo', M((0, q + 0.27, -0.3), (-0.1, 0, 0)))
    k.add(esfera(0.035, 8, 6), 'pelo_escuro', M((0, q + 0.35, -0.29)))
    partes['cauda'] = k
    dedos_maos(partes, c, 'claro')
    dedos_pes(partes, c, 'claro')
    manchas(partes['pernaD_q'], [(-c['P']['pernaX'] - 0.05, q - 0.08, 0.04, 0.05, 1, 1.2, (0, -1.2, 0))])


CAO_A = cao_base(
    cores=cao_cores(),
    P=dict(quadril=0.54, coxa=0.24, canela=0.22, troncoH=0.44, cabecaY=0.76, cabecaR=0.38, ombroX=0.2, ombroY=0.35, braco=0.21, antebraco=0.17, pernaX=0.1),
    tronco_perfil=[(0.0, 0.0), (0.2, 0.02), (0.23, 0.15), (0.21, 0.3), (0.15, 0.4), (0.08, 0.45), (0.0, 0.46)],
    cabeca=cab_cao_A, tronco=tronco_cao_A, extras=extras_cao_A, cabeca_esc=(0.95, 1.0, 0.95),
    olhos=E.olhos_chibi(0.95), olhoY=0.32, olhoZ=0.82, olhoX=0.31, bocaY=-0.52, bocaZ=1.35, sobrY=0.12, sobr_ang=-0.1, sobr=(0.09, 0.025),
    mao=0.08, rBraco=0.065, rAnte=0.06, rCoxa=0.095, rCanela=0.08,
)


# --- B: filhotão ---
def cab_cao_B(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    for s in (-1, 1):  # bochechas do focinho
        cab.add(esfera(R * 0.27, 14, 9), 'claro', M((s * R * 0.2, cy - R * 0.32, R * 0.82), esc=(1, 0.85, 0.9)))
    cab.add(esfera(R * 0.24, 12, 8), 'claro', M((0, cy - R * 0.5, R * 0.78), esc=(1.1, 0.6, 0.9)))
    cab.add(esfera(R * 0.15, 12, 8), 'focinho', M((0, cy - R * 0.14, R * 1.06), esc=(1.4, 1, 1)))
    cab.add(esfera(R * 0.045, 8, 5), 'brilho', M((R * 0.06, cy - R * 0.08, R * 1.18), esc=(1, 0.7, 0.5)))
    cab.add(esfera(R * 0.3, 12, 8), 'claro', M((0, cy + R * 0.25, R * 0.82), esc=(0.6, 1.2, 0.4)))  # risca clara na testa
    for k, x in enumerate((-0.12, 0.05, 0.18)):  # topetinho
        cab.add(capsula(R * 0.07, R * 0.2, 8, 2, R * 0.03), 'pelo', M((x * R, cy + R * 1.0, R * 0.1), (-0.3, 0, -x * 2.5)))


def tronco_cao_B(t, c):
    q, th = c['q'], c['th']
    t.add(esfera(0.17, 14, 10), 'claro', M((0, q + th * 0.36, 0.1), esc=(0.95, 1.05, 0.78)))
    # lenço no pescoço (cor de detalhe)
    t.add(torno([(0.15, th - 0.03), (0.16, th + 0.03)], 16), 'destaque', M((0, q, 0.0)))
    t.add(cone(0.15, 0.2, 3, ), 'destaque', M((0, q + th - 0.01, 0.2), (math.pi + 0.25, 0, 0), (1, 1, 0.3)))


def extras_cao_B(partes, c):
    R, q = c['R'], c['q']
    orelhas(partes, c, R * 1.05, R * 0.32, 0.1, x=1.0, y=0.42)
    k = Parte('cauda', (0, q + 0.05, -0.18))
    for i in range(4):
        k.add(esfera(0.065 - i * 0.006, 10, 7), 'pelo' if i < 3 else 'claro', M((0, q + 0.09 + i * 0.06, -0.24 - i * 0.025)))
    partes['cauda'] = k
    dedos_maos(partes, c, 'claro', pads='almofada')
    dedos_pes(partes, c, 'claro', pads='almofada')


CAO_B = cao_base(
    cores=cao_cores(pelo='#c0844a', pelo_escuro='#7a4a22', claro='#f0d2a4', destaque='#e53935'),
    P=dict(quadril=0.46, coxa=0.2, canela=0.18, troncoH=0.4, cabecaY=0.76, cabecaR=0.45, ombroX=0.21, ombroY=0.31, braco=0.18, antebraco=0.15, pernaX=0.11),
    tronco_perfil=[(0.0, 0.0), (0.23, 0.02), (0.26, 0.14), (0.24, 0.28), (0.17, 0.37), (0.08, 0.41), (0.0, 0.42)],
    cabeca=cab_cao_B, tronco=tronco_cao_B, extras=extras_cao_B, cabeca_esc=(1.05, 0.95, 0.95),
    olhos=E.olhos_chibi(1.05), olhoY=0.12, olhoZ=0.84, olhoX=0.34, bocaY=-0.42, bocaZ=0.98, sobrY=0.15, sobr_ang=0.15,
    mao=0.09, rBraco=0.08, rAnte=0.075, rCoxa=0.11, rCanela=0.1,
)


# --- C: desengonçado ---
def cab_cao_C(cab, c):
    R, cy, ce = c['R'], c['cy'], c['ce']
    cab.add(capsula(R * 0.3, R * 0.85, 16, 5, R * 0.25), 'claro', M((0, cy - R * 0.32, R * 1.0), (math.pi / 2 - 0.05, 0, 0), (1.0, 1, 0.95)))
    cab.add(esfera(R * 0.3, 12, 8), 'pelo', M((0, cy - R * 0.08, R * 0.95), (0.08, 0, 0), (0.8, 0.5, 2.1)))
    cab.add(esfera(R * 0.2, 14, 9), 'focinho', M((0, cy - R * 0.2, R * 1.82), esc=(1.3, 0.9, 1)))
    cab.add(esfera(R * 0.06, 8, 5), 'brilho', M((R * 0.08, cy - R * 0.11, R * 2.0), esc=(1, 0.7, 0.5)))
    cab.add(esfera(R * 0.18, 10, 7), 'claro', M((0, cy - R * 0.66, R * 1.05), esc=(1, 0.8, 1.1)))  # queixinho
    for i in range(4):  # topete de pelo
        a = (i - 1.5) * 0.35
        cab.add(capsula(R * 0.08, R * 0.32, 8, 2, R * 0.03), 'pelo_escuro', M((math.sin(a) * R * 0.3, cy + R * 0.98, -R * 0.05 + i * R * 0.03), (-0.35, 0, -a)))


def tronco_cao_C(t, c):
    q, th = c['q'], c['th']
    t.add(esfera(0.13, 14, 10), 'claro', M((0, q + th * 0.5, 0.1), esc=(0.8, 1.3, 0.7)))
    # coleira larga com plaquinha de osso
    t.add(torno([(0.1, th + 0.04), (0.105, th + 0.11)], 16), 'destaque', M((0, q, 0.0)))
    for s in (-1, 1):
        t.add(esfera(0.022, 8, 5), 'plaquinha', M((s * 0.035, q + th + 0.005, 0.12)))
        t.add(esfera(0.022, 8, 5), 'plaquinha', M((s * 0.035, q + th - 0.03, 0.12)))
    t.add(capsula(0.018, 0.06, 8, 2), 'plaquinha', M((0, q + th - 0.012, 0.12), (0, 0, math.pi / 2)))
    manchas(t, [(0.03, q + th * 0.62, -0.14, 0.1, 1.3, 0.8, (0.3, 0, 0)), (0.14, q + th * 0.3, -0.06, 0.07, 1, 1, (0, 1.0, 0))])


def extras_cao_C(partes, c):
    R, q = c['R'], c['q']
    orelhas(partes, c, R * 0.7, R * 0.25, 0.18, x=0.98, y=0.55)
    k = Parte('cauda', (0, q + 0.05, -0.16))
    k.add(capsula(0.03, 0.3, 10, 3, 0.02), 'pelo', M((0, q + 0.18, -0.26), (-0.55, 0, 0)))
    k.add(esfera(0.03, 8, 6), 'pelo_escuro', M((0, q + 0.33, -0.34)))
    partes['cauda'] = k
    dedos_maos(partes, c, 'claro')
    dedos_pes(partes, c, 'claro')
    joelhos(partes, c, 'pelo', 0.08)


CAO_C = cao_base(
    cores=cao_cores(pelo='#a8692f', pelo_escuro='#5e3415', claro='#dcb07a'),
    P=dict(quadril=0.62, coxa=0.29, canela=0.27, troncoH=0.46, cabecaY=0.9, cabecaR=0.36, ombroX=0.19, ombroY=0.37, braco=0.24, antebraco=0.2, pernaX=0.09),
    tronco_perfil=[(0.0, 0.0), (0.18, 0.02), (0.21, 0.15), (0.2, 0.3), (0.14, 0.4), (0.07, 0.46), (0.0, 0.47)],
    pescoco=0.075, pescocoH=0.26, cabeca=cab_cao_C, tronco=tronco_cao_C, extras=extras_cao_C, cabeca_esc=(0.92, 1.0, 0.98),
    olhos=E.olhos_chibi(0.92, palpebra='pelo'), olhoY=0.3, olhoZ=0.82, olhoX=0.3, bocaY=-0.55, bocaZ=1.45, sobrY=0.13, sobr_ang=-0.2,
    mao=0.08, rBraco=0.058, rAnte=0.054, rCoxa=0.08, rCanela=0.07,
)

# ---------- A ajustado: aprovado; a definição oficial fica em gerar_elenco.py ----------
MAG_A2 = E.MAGRELO
CAO_A2 = E.CAO

OPCOES = {'magrelo_A2': MAG_A2, 'cao_A2': CAO_A2, 'magrelo_A': MAG_A, 'magrelo_B': MAG_B, 'magrelo_C': MAG_C, 'cao_A': CAO_A, 'cao_B': CAO_B, 'cao_C': CAO_C}


def exportar(nome, S):
    E.limpar()
    cores = dict(E.BASE_CORES)
    cores.update(S['cores'])
    col = bpy.context.scene.collection
    partes = E.montar(S)
    obs = [p.criar(col, cores) for p in partes.values()]
    for o in obs:
        o.select_set(True)
    bpy.context.scene['goatoffice'] = json.dumps({'versao': 1, 'personagem': nome, 'P': S['P']})
    caminho = os.path.join(SAIDA, f'{nome}.glb')
    bpy.ops.export_scene.gltf(filepath=caminho, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_cameras=False, export_lights=False, export_animations=False,
                              export_extras=True)
    faces = sum(len(o.data.polygons) for o in obs)
    print(f'[opcoes] {nome}: {os.path.getsize(caminho) // 1024} KB, {faces} faces')


for nome, S in OPCOES.items():
    exportar(nome, S)
