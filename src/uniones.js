// Uniones y apoyos (EN 1993-1-8 y notas SN de ASCEM).
import { GAMMA } from "./ec3.js";

/**
 * Placa base de "corta proyección" bajo compresión centrada (SN037 §4).
 * p: perfil (h, b, tw, tf); placa bp × hp (mm); fck (N/mm²); fyp de la placa; alfa = √(Ac1/Ac0) (≤ 3); βj = 2/3.
 */
export function placaBaseCompresion(p, { NEd, fck, fyp, bp, hp, gc = 1.5, acc = 1.0, alfa = 1.5, betaj = 2 / 3 }) {
  const N = NEd * 1e3;
  const fcd = (acc * fck) / gc;
  const fjd = alfa * betaj * fcd;
  const A1 = (1 / (p.h * p.b)) * (N / fcd) ** 2;
  const A2 = N / fcd;
  const Ac0req = Math.max(A1, A2);
  const cortaProyeccion = Ac0req < 0.95 * p.h * p.b;
  const Ap = bp * hp;
  const A = 2, B = -(p.b - p.tw + p.h);
  const C = (0.5 * N) / fjd - (2 * p.b * p.tf + 4 * p.tf ** 2 + 0.5 * p.h * p.tw - p.tf * p.tw);
  const c = (-B - Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  const vuelo_b = (bp - p.b) / 2, vuelo_h = (hp - p.h) / 2;
  const Af = (p.b + 2 * Math.min(vuelo_b, c)) * (Math.min(vuelo_h, c) + p.tf + c);
  const Aw = (p.h - 2 * (p.tf + c)) * (2 * c + p.tw);
  const NRd = ((2 * Af + Aw) * fjd) / 1e3;
  const tmin = c / Math.sqrt(fyp / (3 * fjd * GAMMA.M0));
  return { fcd, fjd, A1, A2, Ac0req, cortaProyeccion, Ap, B, C, c, limSolape: (p.h - 2 * p.tf) / 2, limAncho: (bp - p.tw) / 2, Af, Aw, NRd, tmin };
}

// ---------- Tornillos (EN 1993-1-8 Tabla 3.1 y 3.4) ----------
export const TORNILLOS = { // d: [As mm², diámetro arandela dw mm]
  M12: [84.3, 24], M16: [157, 30], M20: [245, 37], M22: [303, 39], M24: [353, 44], M27: [459, 50], M30: [561, 56],
};
export const GRADOS = { // fyb, fub, αv (plano de corte por la rosca)
  "4.6": [240, 400, 0.6], "5.6": [300, 500, 0.6], "6.8": [480, 600, 0.5], "8.8": [640, 800, 0.6], "10.9": [900, 1000, 0.5],
};
export function tornillo(m, grado) {
  const d = parseInt(m.slice(1), 10);
  const [As, dw] = TORNILLOS[m];
  const [fyb, fub, av] = GRADOS[grado];
  return { m, d, d0: d <= 24 ? d + 2 : d + 3, As, dw, fyb, fub, av };
}

/** Garganta mínima de soldadura de la chapa al alma para unión "articulada" dúctil (SN014). */
export const COEF_SOLDADURA = { S235: 0.38, S275: 0.39, S355: 0.45 }; // SN014 §11 (S460 no está en la SN)

/**
 * Unión articulada viga-pilar con chapa frontal (SN014 cortante, SN015 atado). Unidades: mm, N/mm², kN.
 * v: perfil de la viga; ch: {hp, bp, tp, fy, fu}; t: tornillo(); geo: {n1, n2, e1, p1, e2, e2c, p3, a}; tfc, fyc del apoyo.
 */
export function chapaFrontalArticulada(v, ch, t, geo, { acero_viga, fyv, fyc, tfc, gM2 = 1.25, gMu = 1.1, nAlmas = 1, hAlma = null }) {
  const n = geo.n1 * geo.n2;
  const ductil = t.d / 2.8 * Math.sqrt(t.fub / ch.fy);
  const ductilOK = ch.tp <= ductil || tfc <= t.d / 2.8 * Math.sqrt(t.fub / fyc);
  const amin = (COEF_SOLDADURA[acero_viga] ?? 0.38) * v.tw;
  const FvRd = (t.av * t.fub * t.As) / gM2 / 1e3;
  const VRd1 = 0.8 * n * FvRd;
  const ab = Math.min(geo.e1 / (3 * t.d0), geo.p1 / (3 * t.d0) - 0.25, t.fub / ch.fu, 1);
  const k1 = Math.min(2.8 * geo.e2 / t.d0 - 1.7, geo.n2 > 1 ? 1.4 * geo.p3 / t.d0 - 1.7 : Infinity, 2.5);
  const FbRd = (k1 * ab * ch.fu * t.d * ch.tp) / gM2 / 1e3;
  const VRd2 = n * FbRd;
  const VRd8 = (nAlmas * 0.9 * (hAlma ?? ch.hp) * v.tw * fyv) / Math.sqrt(3) / 1e3;
  const VRd = Math.min(VRd1, VRd2, VRd8);
  // Atado
  const ew = t.dw / 4;
  const mp = (geo.p3 - v.tw - 2 * 0.8 * geo.a * Math.SQRT2) / 2;
  const np = Math.min(geo.e2, geo.e2c, 1.25 * mp);
  const Mpl = (0.25 * ch.hp * ch.tp ** 2 * ch.fu) / gMu / 1e6; // kNm
  const F1 = ((8 * np - 2 * ew) * Mpl * 1e3) / (2 * mp * np - ew * (mp + np));
  const FtRd = (0.9 * t.fub * t.As) / gMu / 1e3;
  const F2 = (2 * Mpl * 1e3 + np * n * FtRd) / (mp + np);
  return { n, ductil, ductilOK, amin, FvRd, VRd1, ab, k1, FbRd, VRd2, VRd8, VRd, ew, mp, np, Mpl, F1, FtRd, sumFt: n * FtRd, F2, NRd2: Math.min(F1, F2) };
}

// ---------- Cartela (fin plate) soldada al pilar y atornillada al alma de la viga: SN017 / SN018 ----------
/** Garganta mínima de la soldadura de la cartela: a ≥ coef·tp (SN017 §15). Solo S235 contrastado (0,46). */
export const COEF_SOLDADURA_CARTELA = { S235: 0.46 };

/**
 * Unión articulada con cartela, una sola fila vertical de tornillos (n2 = 1).
 * v: viga; t: tornillo; pl: { tp, fu } cartela; geo: { n1, e1, p1, e2, e2b, z } (mm); fuv: fu de la viga.
 */
export function cartelaArticulada(v, t, pl, geo, fuv, { gM2 = 1.25, gMu = 1.1 } = {}) {
  const { n1, e1, p1, e2, e2b, z } = geo, n = n1, d = t.d, d0 = t.d0;
  const alfa = 0, beta = (6 * z) / (n * (n + 1) * p1);
  const grupo = (Fver, Fhor) => n / Math.sqrt(((1 + alfa * n) / Fver) ** 2 + ((beta * n) / Fhor) ** 2);
  const FvRd = (t.av * t.fub * t.As) / gM2 / 1000;
  const VRd1 = (n * FvRd) / Math.sqrt((1 + alfa * n) ** 2 + (beta * n) ** 2);
  const Fb = (k1, ab, fu, tt, g = gM2) => (k1 * ab * fu * d * tt) / g / 1000;
  // Cartela
  const cv = { ab: Math.min(e1 / (3 * d0), p1 / (3 * d0) - 0.25, t.fub / pl.fu, 1), k1: Math.min(2.8 * e2 / d0 - 1.7, 2.5) };
  const ch = { ab: Math.min(e2 / (3 * d0), t.fub / pl.fu, 1), k1: Math.min(2.8 * e1 / d0 - 1.7, 1.4 * p1 / d0 - 1.7, 2.5) };
  const FbPv = Fb(cv.k1, cv.ab, pl.fu, pl.tp), FbPh = Fb(ch.k1, ch.ab, pl.fu, pl.tp);
  const VRd2 = grupo(FbPv, FbPh);
  // Alma de la viga
  const wv = { ab: Math.min(p1 / (3 * d0) - 0.25, t.fub / fuv, 1), k1: Math.min(2.8 * e2b / d0 - 1.7, 2.5) };
  const wh = { ab: Math.min(e2b / (3 * d0), t.fub / fuv, 1), k1: Math.min(1.4 * p1 / d0 - 1.7, 2.5) };
  const FbWv = Fb(wv.k1, wv.ab, fuv, v.tw), FbWh = Fb(wh.k1, wh.ab, fuv, v.tw);
  const VRd8 = grupo(FbWv, FbWh);
  // Atado (γM,u = 1,1)
  const FvRdu = (t.av * t.fub * t.As) / gMu / 1000, NRdu1 = n * FvRdu;
  const NRdu2 = n * Fb(ch.k1, ch.ab, pl.fu, pl.tp, gMu), NRdu5 = n * Fb(wh.k1, wh.ab, fuv, v.tw, gMu);
  const VRd = Math.min(VRd1, VRd2, VRd8), NRdu = Math.min(NRdu1, NRdu2, NRdu5);
  return { beta, FvRd, VRd1, cv, ch, FbPv, FbPh, VRd2, wv, wh, FbWv, FbWh, VRd8, FvRdu, NRdu1, NRdu2, NRdu5, VRd, NRdu, ductil: VRd < VRd1 || VRd === VRd1 };
}

// ---------- Empalme de pilar sin contacto con platabandas atornilladas (SN023, SX018) ----------
import { chiPandeo, ALFA_CURVA, E as E_ACERO } from "./ec3.js";

/** Grupo de tornillos en categoría A (EN 1993-1-8 §3.7): resistencia según Fv frente a Fb mín/máx. */
export function grupoTornillos(nBorde, nInt, Fv, FbMin, FbMax, factorCorte = 1) {
  const n = nBorde + nInt;
  if (Fv >= FbMax) return { V: nBorde * FbMin + nInt * FbMax, caso: "ΣF<sub>b,Rd</sub>" };
  if (Fv >= FbMin) return { V: n * FbMin, caso: "n·(F<sub>b,Rd</sub>)<sub>mín</sub>" };
  return { V: factorCorte * n * Fv, caso: `${factorCorte > 1 ? factorCorte + "·" : ""}n·F<sub>v,Rd</sub>` };
}

const betaP = (d, tpa) => (tpa > d / 3 ? Math.min(1, (9 * d) / (8 * d + 3 * tpa)) : 1);

/** Pandeo de una platabanda entre tornillos: L = 0,6·p1,j, curva c, sección rectangular. */
function pandeoChapa(b, t, p1j, fy, eps) {
  const A = b * t, compacta = p1j / t <= 9 * eps;
  if (compacta) return { A, compacta, chi: 1, lambda: 0, NRd: (A * fy) / 1000 };
  const i = t / Math.sqrt(12), Lcr = 0.6 * p1j;
  const lambda = Lcr / i / (Math.PI * Math.sqrt(E_ACERO / fy));
  const { chi } = chiPandeo(lambda, ALFA_CURVA.c);
  return { A, compacta, chi, lambda, Lcr, NRd: (chi * A * fy) / 1000 };
}

/**
 * sup: pilar superior; t: tornillo; fp: platabanda de ala { b, t, e1, p1, p1j, e2, p2, n, filas };
 * wp: platabanda de alma { b, t, e1, p1, p1j, e2, p2, n, filas }; ew: { e1 } en el alma del pilar;
 * tpa: espesor del forro del ala; acc: { fy, fu, eps }; cargas: { NG, NQ, M, Nu }.
 */
export function empalmePilar(sup, t, fp, wp, ew, tpa, acc, cargas, { gM2 = 1.25, gMu = 1.1 } = {}) {
  const { fy, fu, eps } = acc, d = t.d, d0 = t.d0;
  const Af = sup.b * sup.tf, Aw = sup.A - 2 * Af;
  const NEd = cargas.NG + cargas.NQ;
  const Nfc = cargas.M / (sup.h / 1000) + (NEd * Af) / sup.A;
  const Nft = cargas.M / (sup.h / 1000) - (cargas.NG * Af) / sup.A;
  const pfp = pandeoChapa(fp.b, fp.t, fp.p1j, fy, eps);
  // Tornillos de la platabanda del ala (corte simple, con forro)
  const bp = betaP(d, tpa);
  const FvFp = (bp * t.av * t.fub * t.As) / gM2 / 1000;
  const k1fp = Math.min(2.8 * fp.e2 / d0 - 1.7, 1.4 * fp.p2 / d0 - 1.7, 2.5);
  const abB = (e1) => Math.min(e1 / (3 * d0), t.fub / fu, 1), abI = (p1) => Math.min(p1 / (3 * d0) - 0.25, t.fub / fu, 1);
  const Fb = (k1, ab, tt, fuu = fu, g = gM2) => (k1 * ab * fuu * d * tt) / g / 1000;
  const fpMin = Fb(k1fp, abB(fp.e1), fp.t), fpMax = Fb(k1fp, abI(fp.p1), fp.t);
  const porFila = fp.n / fp.filas;
  const gFp = grupoTornillos(porFila, fp.n - porFila, FvFp, fpMin, fpMax);
  // Platabanda del alma
  const Nwp = (NEd * Aw) / (2 * sup.A);
  const pwp = pandeoChapa(wp.b, wp.t, wp.p1j, fy, eps);
  const FvW = (t.av * t.fub * t.As) / gM2 / 1000; // sin forro grueso (βp = 1)
  const k1wp = Math.min(2.8 * wp.e2 / d0 - 1.7, 1.4 * wp.p2 / d0 - 1.7, 2.5);
  const wpMin = Fb(k1wp, abB(wp.e1), wp.t), wpMax = Fb(k1wp, abI(wp.p1), wp.t);
  const porFilaW = wp.n / wp.filas;
  const gWp = grupoTornillos(porFilaW, wp.n - porFilaW, FvW, wpMin, wpMax);
  // Alma del pilar superior (doble cortadura)
  const Nw = (NEd * Aw) / sup.A;
  const k1w = Math.min(1.4 * wp.p2 / d0 - 1.7, 2.5);
  const abBw = Math.min(ew.e1 / (3 * d0), t.fub / fu, 1), abIw = Math.min(wp.p1 / (3 * d0) - 0.25, t.fub / fu, 1);
  const wMin = Fb(k1w, abBw, sup.tw), wMax = Fb(k1w, abIw, sup.tw);
  const gW = grupoTornillos(porFilaW, wp.n - porFilaW, FvW, wMin, wMax, 2);
  // Atado (solo platabandas de ala)
  const Anet = fp.b * fp.t - 2 * d0 * fp.t;
  const Nnet = (0.9 * Anet * fu) / gMu / 1000;
  const FvU = (bp * t.av * t.fub * t.As) / gMu / 1000;
  const FbUb = Fb(k1fp, abB(fp.e1), fp.t, fu, gMu), FbUi = Fb(k1fp, abI(fp.p1), fp.t, fu, gMu);
  const sumFbU = porFila * FbUb + (fp.n - porFila) * FbUi;
  const NRdufp = Math.min(Nnet, fp.n * FvU, sumFbU);
  return {
    Af, Aw, NEd, Nfc, Nft, pfp, bp, FvFp, k1fp, fpMin, fpMax, gFp, Nwp, pwp, FvW, k1wp, wpMin, wpMax, gWp,
    Nw, k1w, wMin, wMax, gW, Anet, Nnet, FvU, FbUb, FbUi, sumFbU, NRdufp, NRdu: 2 * NRdufp,
  };
}

// ---------- Unión de alero (jarret) con chapa frontal extendida y cartabón (SX031, SN041) ----------
/**
 * Método simplificado de SN041: cada fila de tornillos se estudia por separado (sin grupos), del lado de la seguridad.
 * c: pilar, b: dintel (el cartabón se corta del mismo perfil). d: geometría (mm), cargas (kN, kNm). Filas: 1 en el vuelo,
 * 2 bajo el ala traccionada, 3…nt a paso p, y nv filas a cortante abajo.
 */
export function jarretPortico(c, b, t, d) {
  const { fy, fu, tp, bp, hp, ex, d1, d2, p, p2, w, ep, ec, th, atf, aw, acf, epl, nt, alfa, Wh, hh, ts = 0, rigidizador = false, e1v, nv = 1 } = d;
  const g2 = 1.25, E = 210000, s2 = Math.SQRT2, eps = Math.sqrt(235 / fy), cosT = Math.cos(th * Math.PI / 180);
  const FtRd = 0.9 * t.fub * t.As / g2 / 1e3, sumFt = 2 * FtRd;
  const mx = d1 - ex - 0.8 * s2 * atf, mp1 = (w - b.tw - 2 * 0.8 * s2 * aw) / 2;
  const mp2 = d2 - (d1 - ex) - b.tf / cosT - 0.8 * s2 * atf, mc1 = (w - 0.8 * 2 * c.r - c.tw) / 2;
  const emin = Math.min(ec, ep), npc = Math.min(emin, 1.25 * mc1), npe = Math.min(emin, 1.25 * mp1);
  const Avc = Math.max(c.A - 2 * c.b * c.tf + c.tf * (c.tw + 2 * c.r), c.h * c.tw);
  const lam1 = mp1 / (mp1 + ep), lam2 = mp2 / (mp1 + ep);
  const tstub = (leff, tf, fyp, m, n) => {
    const Mpl = 0.25 * leff * tf * tf * fyp;
    const F1 = 4 * Mpl / m / 1e3, F2 = (2 * Mpl + n * sumFt * 1e3) / (m + n) / 1e3, F3 = sumFt;
    return { leff, Mpl, F1, F2, F3, F: Math.min(F1, F2, F3) };
  };
  const omega = (beff) => 1 / Math.sqrt(1 + 1.3 * (beff * c.tw / Avc) ** 2);
  const filas = [];
  for (let i = 1; i <= nt; i++) {
    const base = [2 * Math.PI * mc1, 4 * mc1 + 1.25 * ec, Math.PI * mc1 + p / 2, 2 * mc1 + 0.625 * ec + p / 2];
    const ultima = i === nt && nt > 2;
    let lc;
    if (i === 1) lc = Math.min(2 * Math.PI * mc1, 4 * mc1 + 1.25 * ex, Math.PI * mc1 + 0.5 * p, 2 * mc1 + 0.625 * ec + 0.5 * p, ex + d2 / 2);
    else if (i === 2) lc = Math.min(...base, Math.PI * mc1 + d2 / 2, 2 * mc1 + 0.625 * ec + d2 / 2, d2 / 2 + p / 2);
    else if (ultima) lc = Math.min(...base, p2 / 2 + p / 2);
    else lc = Math.min(...base, p);
    let lb;
    if (i === 1) lb = Math.min(2 * Math.PI * mx, Math.PI * mx + w, Math.PI * mx + 2 * ep, 4 * mx + 1.25 * ex, ep + 2 * mx + 0.625 * ex, 0.5 * bp, 0.5 * w + 2 * mx + 0.625 * ex);
    else if (i === 2) lb = Math.min(2 * Math.PI * mp1, alfa * mp1);
    else lb = Math.min(2 * Math.PI * mp1, 4 * mp1 + 1.25 * ep);
    const fc = tstub(lc, c.tf, fy, mc1, npc), pl = tstub(lb, tp, fy, mp1, npe);
    const om = omega(lc), Fwc = om * lc * c.tw * fy / 1e3;
    const Fwb = i === 1 ? Infinity : lb * b.tw * fy / 1e3;
    let Ffc = fc.F, Fwb2 = Fwb;
    if (ultima) { const prev = filas[i - 2]; Ffc = Math.min(Ffc, prev.fc.F); Fwb2 = Math.min(Fwb, prev.Ft); }
    const Ft = Math.min(Ffc, Fwc, pl.F, Fwb2);
    filas.push({ i, lc, lb, fc, pl, om, Fwc, Fwb, Ffc, Fwb2, Ft, ultima });
  }
  const sumaFt = filas.reduce((s, f) => s + f.Ft, 0);
  // Zona comprimida
  const sp = s2 * tp;
  const beffc = b.tf + 2 * s2 * acf + 5 * (c.tf + c.r) + sp, omc = omega(beffc), kwc = 0.7, dc = c.h - 2 * c.tf - 2 * c.r;
  const lamp = 0.932 * Math.sqrt(beffc * dc * fy / (E * c.tw ** 2)), rho = lamp > 0.72 ? Math.min(1, (lamp - 0.2) / lamp ** 2) : 1;
  const Fcwc1 = omc * kwc * beffc * c.tw * fy / 1e3, Fcwc2 = omc * kwc * rho * beffc * c.tw * fy / 1e3, Fcwc = Math.min(Fcwc1, Fcwc2);
  const McRdh = Wh * fy / 1e6, Fcfh1 = McRdh * 1e3 / (hh - b.tf), Fcfh2 = b.b * b.tf * fy / 0.8 / 1e3, Fcfh = Math.min(Fcfh1, Fcfh2);
  const FcRd = rigidizador ? Fcfh : Math.min(Fcwc, Fcfh);
  // Panel de alma
  const Vwp = 0.9 * fy * Avc / Math.sqrt(3) / 1e3;
  const bs = ts ? Math.min(40 * eps * ts, c.h - 2 * c.r - 2 * ts - 2 * c.tf) : 0, Avcm = Avc + bs * c.tw, Vwpm = 0.9 * fy * Avcm / Math.sqrt(3) / 1e3;
  const limite = Math.min(FcRd, Vwpm);
  let acum = 0; const Fr = filas.map((f) => { const x = Math.max(0, Math.min(f.Ft, limite - acum)); acum += x; return x; });
  // Brazos: desde el centro del ala comprimida del cartabón
  const zc = hp - epl - b.tf / 2, ytop = [ex, ex + d2]; for (let i = 3; i <= nt; i++) ytop.push(ytop[i - 2] + p);
  const h = ytop.map((y) => zc - y);
  const MjRd = Fr.reduce((s, F, k) => s + F * h[k], 0) / 1e3;
  // Cortante
  const Fv = 0.6 * t.fub * t.As / g2 / 1e3;
  const k1 = Math.min(2.8 * ec / t.d0 - 1.7, 1.4 * w / t.d0 - 1.7, 2.5), ad = Math.min(e1v / (3 * t.d0), p / (3 * t.d0) - 0.25), ab = Math.min(ad, t.fub / fu, 1);
  const Fbc = k1 * ab * fu * t.d * c.tf / g2 / 1e3, Fbp = k1 * ab * fu * t.d * tp / g2 / 1e3;
  const Fmin = Math.min(Fv, Fbc, Fbp), VRd = 2 * nv * Fmin;
  return { FtRd, sumFt, mx, mp1, mp2, mc1, npc, npe, Avc, lam1, lam2, filas, sumaFt, sp, beffc, omc, kwc, dc, lamp, rho, Fcwc1, Fcwc2, Fcwc, McRdh, Fcfh1, Fcfh2, Fcfh, FcRd, Vwp, bs, Avcm, Vwpm, limite, Fr, h, MjRd, Fv, k1, ad, ab, Fbc, Fbp, Fmin, VRd, ok19: filas.every((f) => f.Ft <= 1.9 * FtRd) };
}

// ---------- Angular de arriostramiento atornillado a una cartela (SX034) ----------
/** a: {A (mm²), t} del angular, fu; t: tornillo(); geo: {n1, e1, p1, e2}; tg: espesor de la cartela; soldadura {a, l, fu, bw, ang (°)} */
export function angularCartela(a, t, geo, { NEd, tg, aw, lw, ang, fu, bw = 0.85 }) {
  const g2 = 1.25, { n1, e1, p1, e2 } = geo;
  const Fv = t.av * t.fub * t.As / g2 / 1e3, NRd1 = n1 * Fv;
  const k1 = Math.min(2.8 * e2 / t.d0 - 1.7, 2.5);
  const abE = Math.min(e1 / (3 * t.d0), t.fub / fu, 1), abI = Math.min(p1 / (3 * t.d0) - 0.25, t.fub / fu, 1);
  const tb = Math.min(a.t, tg);
  const FbE = k1 * abE * fu * t.d * tb / g2 / 1e3, FbI = k1 * abI * fu * t.d * tb / g2 / 1e3, NRd2 = n1 * Math.min(FbE, n1 > 1 ? FbI : FbE);
  // EN 1993-1-8 §3.10.3: β para 2 o ≥ 3 tornillos
  const [b25, b5] = n1 === 2 ? [0.4, 0.7] : [0.5, 0.7];
  const beta = n1 === 1 ? null : Math.min(b5, Math.max(b25, b25 + (b5 - b25) * (p1 - 2.5 * t.d0) / (2.5 * t.d0)));
  const Anet = a.A - a.t * t.d0;
  const NRd3 = n1 === 1 ? 2 * (e2 - 0.5 * t.d0) * a.t * fu / g2 / 1e3 : beta * Anet * fu / g2 / 1e3;
  const NRd = Math.min(NRd1, NRd2, NRd3);
  const fvw = fu / Math.sqrt(3) / (bw * g2), Fw = fvw * aw, NRdw = 2 * Fw * lw / 1e3, NEdh = NEd * Math.sin(ang * Math.PI / 180);
  return { Fv, NRd1, k1, abE, abI, FbE, FbI, NRd2, beta, Anet, NRd3, NRd, fvw, Fw, NRdw, NEdh };
}
