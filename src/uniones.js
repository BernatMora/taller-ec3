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
export const COEF_SOLDADURA = { S235: 0.38, S275: 0.42, S355: 0.48, S460: 0.55 };

/**
 * Unión articulada viga-pilar con chapa frontal (SN014 cortante, SN015 atado). Unidades: mm, N/mm², kN.
 * v: perfil de la viga; ch: {hp, bp, tp, fy, fu}; t: tornillo(); geo: {n1, n2, e1, p1, e2, e2c, p3, a}; tfc, fyc del apoyo.
 */
export function chapaFrontalArticulada(v, ch, t, geo, { acero_viga, fyv, fyc, tfc, gM2 = 1.25, gMu = 1.1 }) {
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
  const VRd8 = (0.9 * ch.hp * v.tw * fyv) / Math.sqrt(3) / 1e3;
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
