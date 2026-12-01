// Grade simples de navegação (A*) para os bonecos não atravessarem móveis.

export class Nav {
  constructor({ minX, maxX, minZ, maxZ, celula = 0.4 }) {
    this.minX = minX; this.minZ = minZ; this.celula = celula;
    this.w = Math.ceil((maxX - minX) / celula);
    this.h = Math.ceil((maxZ - minZ) / celula);
    this.bloq = new Uint8Array(this.w * this.h);
  }

  _ix(x) { return Math.floor((x - this.minX) / this.celula); }
  _iz(z) { return Math.floor((z - this.minZ) / this.celula); }
  _cx(i) { return this.minX + (i + 0.5) * this.celula; }
  _cz(j) { return this.minZ + (j + 0.5) * this.celula; }

  bloquear(x0, z0, x1, z1, folga = 0.3) {
    const a = Math.max(0, this._ix(Math.min(x0, x1) - folga));
    const b = Math.min(this.w - 1, this._ix(Math.max(x0, x1) + folga));
    const c = Math.max(0, this._iz(Math.min(z0, z1) - folga));
    const d = Math.min(this.h - 1, this._iz(Math.max(z0, z1) + folga));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) this.bloq[j * this.w + i] = 1;
  }

  liberar(x0, z0, x1, z1) {
    const a = Math.max(0, this._ix(Math.min(x0, x1)));
    const b = Math.min(this.w - 1, this._ix(Math.max(x0, x1)));
    const c = Math.max(0, this._iz(Math.min(z0, z1)));
    const d = Math.min(this.h - 1, this._iz(Math.max(z0, z1)));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) this.bloq[j * this.w + i] = 0;
  }

  _livreIJ(i, j) {
    return i >= 0 && j >= 0 && i < this.w && j < this.h && !this.bloq[j * this.w + i];
  }

  livre(x, z) { return this._livreIJ(this._ix(x), this._iz(z)); }

  _maisProximaLivre(i, j) {
    if (this._livreIJ(i, j)) return [i, j];
    for (let r = 1; r < 20; r++) {
      let melhor = null, md = Infinity;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        if (this._livreIJ(i + di, j + dj)) {
          const d = di * di + dj * dj;
          if (d < md) { md = d; melhor = [i + di, j + dj]; }
        }
      }
      if (melhor) return melhor;
    }
    return [i, j];
  }

  _linhaLivre(x0, z0, x1, z1) {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const passos = Math.ceil(dist / (this.celula * 0.4));
    for (let k = 1; k < passos; k++) {
      const t = k / passos;
      if (!this.livre(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return true;
  }

  // Devolve lista de pontos {x, z} do início (exclusive) até o destino.
  caminho(de, para) {
    const [si, sj] = this._maisProximaLivre(this._ix(de.x), this._iz(de.z));
    const [gi, gj] = this._maisProximaLivre(this._ix(para.x), this._iz(para.z));
    const W = this.w, N = W * this.h;
    const g = new Float32Array(N).fill(Infinity);
    const veio = new Int32Array(N).fill(-1);
    const fechado = new Uint8Array(N);
    const aberto = [];
    const s = sj * W + si, alvo = gj * W + gi;
    const heur = (i, j) => Math.hypot(i - gi, j - gj);
    g[s] = 0;
    aberto.push([heur(si, sj), s]);
    let achou = false;
    while (aberto.length) {
      // fila simples: grade pequena, basta escolher o menor
      let mi = 0;
      for (let k = 1; k < aberto.length; k++) if (aberto[k][0] < aberto[mi][0]) mi = k;
      const [, atual] = aberto[mi];
      aberto[mi] = aberto[aberto.length - 1]; aberto.pop();
      if (fechado[atual]) continue;
      fechado[atual] = 1;
      if (atual === alvo) { achou = true; break; }
      const ci = atual % W, cj = (atual - ci) / W;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (!this._livreIJ(ni, nj)) continue;
        if (di && dj && (!this._livreIJ(ci + di, cj) || !this._livreIJ(ci, cj + dj))) continue;
        const n = nj * W + ni;
        if (fechado[n]) continue;
        const ng = g[atual] + (di && dj ? 1.4142 : 1);
        if (ng < g[n]) { g[n] = ng; veio[n] = atual; aberto.push([ng + heur(ni, nj), n]); }
      }
    }
    const pts = [];
    if (achou) {
      for (let c = alvo; c !== -1 && c !== s; c = veio[c]) {
        const i = c % W;
        pts.push({ x: this._cx(i), z: this._cz((c - i) / W) });
      }
      pts.reverse();
    }
    // suaviza: pula pontos da grade quando há linha reta livre
    const out = [];
    let ax = de.x, az = de.z, k = 0;
    while (k < pts.length) {
      let melhor = k;
      for (let m = pts.length - 1; m > k; m--) {
        if (this._linhaLivre(ax, az, pts[m].x, pts[m].z)) { melhor = m; break; }
      }
      out.push(pts[melhor]);
      ax = pts[melhor].x; az = pts[melhor].z;
      k = melhor + 1;
    }
    // o último trecho (até o assento exato) pode entrar em área de móvel
    out.push({ x: para.x, z: para.z });
    return out;
  }
}
