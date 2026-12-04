// Cálculo matricial de pórticos planos (método de la rigidez) y carga crítica elástica (αcr).
// Unidades: mm, N. Nudos {x, y}; barras {i, j, A, I, q (N/mm, vertical hacia abajo en proyección horizontal = carga por unidad de longitud global)}.
// Apoyos: {n, ux, uy, rz} (true = coaccionado). Cargas en nudos: {n, Fx, Fy, Mz}.
const E0 = 210000;

function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c]; if (Math.abs(d) < 1e-12) throw new Error("Estructura inestable (mecanismo)");
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / d; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x;
}

function kLocal(E, A, I, L) {
  const a = E * A / L, b = 12 * E * I / L ** 3, c = 6 * E * I / L ** 2, d = 4 * E * I / L, e = 2 * E * I / L;
  return [[a, 0, 0, -a, 0, 0], [0, b, c, 0, -b, c], [0, c, d, 0, -c, e], [-a, 0, 0, a, 0, 0], [0, -b, -c, 0, b, -c], [0, c, e, 0, -c, d]];
}
function kgLocal(N, L) { // N > 0 tracción
  const f = N / (30 * L);
  return [[0, 0, 0, 0, 0, 0], [0, 36, 3 * L, 0, -36, 3 * L], [0, 3 * L, 4 * L * L, 0, -3 * L, -L * L], [0, 0, 0, 0, 0, 0], [0, -36, -3 * L, 0, 36, -3 * L], [0, 3 * L, -L * L, 0, -3 * L, 4 * L * L]].map((r) => r.map((v) => v * f));
}
const rot = (c, s) => { const T = Array.from({ length: 6 }, () => Array(6).fill(0)); for (const o of [0, 3]) { T[o][o] = c; T[o][o + 1] = s; T[o + 1][o] = -s; T[o + 1][o + 1] = c; T[o + 2][o + 2] = 1; } return T; };
const mul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
const tr = (A) => A[0].map((_, j) => A.map((r) => r[j]));
const mv = (A, x) => A.map((r) => r.reduce((s, v, k) => s + v * x[k], 0));

/** Subdivide cada barra en n elementos (para la carga crítica). */
function discretizar(m, n) {
  const nodos = m.nodos.map((p) => ({ ...p })), elems = [];
  m.barras.forEach((b, ib) => {
    const p = m.nodos[b.i], q = m.nodos[b.j]; let prev = b.i;
    for (let k = 1; k <= n; k++) {
      let id; if (k === n) id = b.j; else { nodos.push({ x: p.x + (q.x - p.x) * k / n, y: p.y + (q.y - p.y) * k / n }); id = nodos.length - 1; }
      elems.push({ ...b, i: prev, j: id, barra: ib }); prev = id;
    }
  });
  return { ...m, nodos, elems };
}

function ensamblar(md, axiles) {
  const nd = md.nodos.length * 3, K = Array.from({ length: nd }, () => Array(nd).fill(0)), KG = axiles ? Array.from({ length: nd }, () => Array(nd).fill(0)) : null, F = Array(nd).fill(0);
  const info = md.elems.map((e, k) => {
    const p = md.nodos[e.i], q = md.nodos[e.j], L = Math.hypot(q.x - p.x, q.y - p.y), c = (q.x - p.x) / L, s = (q.y - p.y) / L, T = rot(c, s);
    const kl = kLocal(e.E ?? E0, e.A, e.I, L), kg = mul(mul(tr(T), kl), T), dof = [3 * e.i, 3 * e.i + 1, 3 * e.i + 2, 3 * e.j, 3 * e.j + 1, 3 * e.j + 2];
    for (let a = 0; a < 6; a++) for (let b2 = 0; b2 < 6; b2++) K[dof[a]][dof[b2]] += kg[a][b2];
    if (axiles) { const g = mul(mul(tr(T), kgLocal(axiles[k], L)), T); for (let a = 0; a < 6; a++) for (let b2 = 0; b2 < 6; b2++) KG[dof[a]][dof[b2]] += g[a][b2]; }
    // Carga vertical uniforme q (por unidad de longitud de barra) y horizontal qx: fuerzas de empotramiento en local
    const qg = [e.qx || 0, -(e.q || 0)], ql = [c * qg[0] + s * qg[1], -s * qg[0] + c * qg[1]];
    const fl = [ql[0] * L / 2, ql[1] * L / 2, ql[1] * L * L / 12, ql[0] * L / 2, ql[1] * L / 2, -ql[1] * L * L / 12];
    const fgl = mv(tr(T), fl); dof.forEach((d, a) => (F[d] += fgl[a]));
    return { L, T, kl, dof, fl };
  });
  for (const c of md.cargas || []) { F[3 * c.n] += c.Fx || 0; F[3 * c.n + 1] += c.Fy || 0; F[3 * c.n + 2] += c.Mz || 0; }
  const fijos = new Set(); for (const a of md.apoyos) { if (a.ux) fijos.add(3 * a.n); if (a.uy) fijos.add(3 * a.n + 1); if (a.rz) fijos.add(3 * a.n + 2); }
  const libres = [...Array(nd).keys()].filter((d) => !fijos.has(d));
  return { K, KG, F, info, libres, nd };
}

/** Análisis lineal: desplazamientos de nudos, esfuerzos en extremos de barra (N, V, M en local) y reacciones. */
export function analizar(m, n = 1) {
  const md = discretizar(m, n), { K, F, info, libres, nd } = ensamblar(md);
  const x = solve(libres.map((r) => libres.map((c) => K[r][c])), libres.map((r) => F[r]));
  const u = Array(nd).fill(0); libres.forEach((d, k) => (u[d] = x[k]));
  const esf = info.map((it) => { const ue = it.dof.map((d) => u[d]), ul = mv(it.T, ue); const f = mv(it.kl, ul).map((v, a) => v - it.fl[a]); return { N: -f[0], Vi: f[1], Mi: -f[2], Vj: -f[4], Mj: f[5], L: it.L }; });
  const R = mv(K, u).map((v, d) => v - F[d]);
  const desp = md.nodos.map((_, k) => ({ ux: u[3 * k], uy: u[3 * k + 1], rz: u[3 * k + 2] }));
  return { md, u, desp, esf, R };
}

/** Factor de carga crítica elástica αcr (pandeo global) para las cargas del modelo, por iteración inversa. */
export function alfaCr(m, n = 4) {
  const lin = analizar(m, n), axiles = lin.esf.map((e) => e.N); // tracción positiva
  const { K, KG, libres } = ensamblar(lin.md, axiles);
  const Kf = libres.map((r) => libres.map((c) => K[r][c])), Gf = libres.map((r) => libres.map((c) => -KG[r][c]));
  let x = libres.map((_, i) => 1 + (i % 3) * 0.1), lam = 0;
  for (let it = 0; it < 200; it++) {
    const y = solve(Kf, mv(Gf, x)), nrm = Math.max(...y.map(Math.abs));
    const nuevo = 1 / (y.reduce((s, v, i) => s + v * x[i], 0) / x.reduce((s, v) => s + v * v, 0));
    x = y.map((v) => v / nrm);
    if (Math.abs(nuevo - lam) < 1e-7 * Math.abs(nuevo)) { lam = nuevo; break; }
    lam = nuevo;
  }
  const modo = lin.md.nodos.map((_, k) => { const i = libres.indexOf(3 * k), j = libres.indexOf(3 * k + 1); return { ux: i >= 0 ? x[i] : 0, uy: j >= 0 ? x[j] : 0 }; });
  return { alfa: lam, modo, lin };
}

/** Pórtico regular de varias plantas y vanos. vanos y alturas en m; perfiles {A, I} en mm (uno o uno por planta; los pilares pueden ser {ext, int}).
 *  q: carga vertical uniforme por planta (N/mm = kN/m). H: fuerza horizontal en el nudo izquierdo de cada planta (N).
 *  enNudos: las cargas verticales se aplican concentradas en los nudos (como hace el SX008 para el cálculo de αcr). */
export function porticoRegular({ vanos, alturas, pilar, viga, base = "empotrada", q = [], H = [], enNudos = false }) {
  const nodos = [], barras = [], apoyos = [], cargas = [], nx = vanos.length + 1, xs = [0]; vanos.forEach((v) => xs.push(xs[xs.length - 1] + v * 1000));
  const ys = [0]; alturas.forEach((h) => ys.push(ys[ys.length - 1] + h * 1000));
  ys.forEach((y) => xs.forEach((x) => nodos.push({ x, y })));
  const id = (i, f) => f * nx + i, porPlanta = (v, f) => (Array.isArray(v) ? v[f] : v);
  for (let i = 0; i < nx; i++) apoyos.push({ n: id(i, 0), ux: true, uy: true, rz: base === "empotrada" });
  for (let f = 0; f < alturas.length; f++) for (let i = 0; i < nx; i++) {
    const pp = porPlanta(pilar, f), sec = pp.ext ? (i === 0 || i === nx - 1 ? pp.ext : pp.int) : pp;
    barras.push({ i: id(i, f), j: id(i, f + 1), A: sec.A, I: sec.I, tipo: "pilar" });
  }
  for (let f = 1; f <= alturas.length; f++) for (let i = 0; i < vanos.length; i++) {
    const vv = porPlanta(viga, f - 1), qq = q[f - 1] || 0;
    barras.push({ i: id(i, f), j: id(i + 1, f), A: vv.A, I: vv.I, tipo: "viga", q: enNudos ? 0 : qq });
    if (enNudos) { const P = qq * vanos[i] * 1000 / 2; cargas.push({ n: id(i, f), Fy: -P }, { n: id(i + 1, f), Fy: -P }); }
  }
  for (let f = 1; f <= alturas.length; f++) if (H[f - 1]) cargas.push({ n: id(0, f), Fx: H[f - 1] });
  return { nodos, barras, apoyos, cargas, nx, xs, ys, id };
}

/** Imperfección global (EN 1993-1-1 §5.3.2(3)): h altura total (m), m pilares de la fila. */
export function imperfeccionGlobal(h, m) {
  const ah = Math.min(1, Math.max(2 / 3, 2 / Math.sqrt(h))), am = Math.sqrt(0.5 * (1 + 1 / m));
  return { ah, am, phi: ah * am / 200 };
}

/** Comprobación de αcr de un pórtico regular según §5.2.1: fuerzas de imperfección, αcr por plantas (5.2) y por pandeo global. */
export function estabilidadPortico(d) {
  const { vanos, alturas, q, m = vanos.length + 1, Hext = [] } = d;
  const htot = alturas.reduce((a, b) => a + b, 0), Lt = vanos.reduce((a, b) => a + b, 0) * 1000;
  const imp = imperfeccionGlobal(htot, m);
  const Himp = q.map((qq) => imp.phi * qq * Lt); // N
  const H = Himp.map((h, f) => h + (Hext[f] || 0));
  const mod = porticoRegular({ ...d, H });
  const an = analizar(mod, 1);
  const nf = alturas.length, plantas = [];
  for (let f = nf; f >= 1; f--) {
    const ux = (k) => an.desp[mod.id(0, k)].ux; // nudo donde actúa H, como en los SX
    const delta = ux(f) - ux(f - 1);
    let HEd = 0, VEd = 0; for (let k = f; k <= nf; k++) { HEd += H[k - 1]; VEd += q[k - 1] * Lt; }
    plantas.push({ planta: f, h: alturas[f - 1] * 1000, delta, HEd, VEd, alfa: (HEd / VEd) * (alturas[f - 1] * 1000 / delta) });
  }
  const modCr = porticoRegular({ ...d, H: H.map(() => 0), enNudos: !!d.enNudos });
  const cr = alfaCr(modCr, d.nDiv || 4);
  return { htot, Lt, imp, Himp, H, an, mod, plantas, alfaMin: Math.min(...plantas.map((p) => p.alfa)), cr, alfaCr: cr.alfa, amplif: cr.alfa > 1 ? 1 / (1 - 1 / cr.alfa) : Infinity };
}

/** Pórtico a dos aguas de una nave. d = {L (m), hAlero (m), alfa (°), pilar {A, I, masa}, dintel {A, I, masa},
 *  g (kN/m por metro de faldón), s (kN/m en proyección horizontal), gG, gQ, base: "articulada"|"empotrada", Heq (N en cabeza del pilar izquierdo)} */
export function porticoNave(d) {
  const L = d.L * 1000, h = d.hAlero * 1000, a = (d.alfa * Math.PI) / 180, f = (L / 2) * Math.tan(a);
  const nodos = [{ x: 0, y: 0 }, { x: 0, y: h }, { x: L / 2, y: h + f }, { x: L, y: h }, { x: L, y: 0 }];
  const ppP = (d.pilar.masa * 9.81) / 1000, ppD = (d.dintel.masa * 9.81) / 1000; // kN/m
  const qD = d.gG * (d.g + ppD) + d.gQ * d.s * Math.cos(a); // por metro de barra (la nieve va en proyección horizontal)
  const qP = d.gG * ppP;
  const barras = [
    { i: 0, j: 1, ...d.pilar, q: qP, tipo: "pilar" }, { i: 1, j: 2, ...d.dintel, q: qD, tipo: "dintel" },
    { i: 2, j: 3, ...d.dintel, q: qD, tipo: "dintel" }, { i: 4, j: 3, ...d.pilar, q: qP, tipo: "pilar" },
  ];
  const emp = d.base === "empotrada";
  const apoyos = [{ n: 0, ux: true, uy: true, rz: emp }, { n: 4, ux: true, uy: true, rz: emp }];
  const cargas = d.Heq ? [{ n: 1, Fx: d.Heq }] : [];
  return { nodos, barras, apoyos, cargas, f, qD, qP, ppP, ppD };
}

/** Análisis de la nave (SX030): esfuerzos ELU, αcr, imperfección y flechas ELS. */
export function analisisNave(d) {
  const elu = porticoNave({ ...d, gG: d.gG ?? 1.35, gQ: d.gQ ?? 1.5 });
  const an = analizar(elu, 1);
  const VEd = Math.abs(an.R[1] + an.R[13]) / 1e3; // kN, suma de reacciones verticales (positivas hacia arriba)
  const H1 = an.R[0] / 1e3, V1 = an.R[1] / 1e3, H2 = an.R[12] / 1e3, V2 = an.R[13] / 1e3;
  const cr = alfaCr(elu, 8);
  const htot = d.hAlero + elu.f / 1000, imp = imperfeccionGlobal(htot, 2);
  const Heq = imp.phi * Math.abs(V1);
  const eluImp = analizar(porticoNave({ ...d, gG: d.gG ?? 1.35, gQ: d.gQ ?? 1.5, Heq: Heq * 1e3 }), 1);
  const esf = eluImp.esf;
  const Mrodilla = Math.abs(esf[0].Mj) / 1e6, Npilar = Math.abs(esf[0].N) / 1e3, Vpilar = Math.abs(esf[0].Vi) / 1e3;
  const Mrodilla2 = Math.abs(esf[3].Mj) / 1e6;
  const Mcumbrera = Math.abs(esf[1].Mj) / 1e6;
  // ELS: flecha en cumbrera con G + S y con S
  const els = (gG, gQ, g = d.g) => analizar(porticoNave({ ...d, g, gG, gQ }), 1).desp[2].uy;
  const wGS = -els(1, 1), wS = -(els(1, 1) - els(1, 0));
  return { htot, elu, an, H1, V1, H2, V2, VEd, cr, alfaCr: cr.alfa, imp, Heq, Mrodilla, Mrodilla2, Mcumbrera, Npilar, Vpilar, wGS, wS };
}

/** Sección en I armada (PRS) sin acuerdos: hw, b, tw, tf en mm. */
export function seccionPRS(hw, b, tw, tf) {
  const h = hw + 2 * tf, A = 2 * b * tf + hw * tw, I = (b * h ** 3 - (b - tw) * hw ** 3) / 12;
  return { h, A, I, masa: (A * 7850) / 1e6 };
}
