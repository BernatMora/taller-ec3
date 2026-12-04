// Cálculo en situación de incendio (EN 1991-1-2, EN 1993-1-2). Unidades: °C, s, m, W.

export const ISO = (tmin) => 20 + 345 * Math.log10(8 * tmin + 1);
export const EXTERIOR = (tmin) => 660 * (1 - 0.687 * Math.exp(-0.32 * tmin) - 0.313 * Math.exp(-3.8 * tmin)) + 20;
export const HIDROCARBUROS = (tmin) => 1080 * (1 - 0.325 * Math.exp(-0.167 * tmin) - 0.675 * Math.exp(-2.5 * tmin)) + 20;

// Calor específico del acero (EN 1993-1-2 §3.4.1.2), J/kgK
export function caAcero(t) {
  if (t < 600) return 425 + 7.73e-1 * t - 1.69e-3 * t ** 2 + 2.22e-6 * t ** 3;
  if (t < 735) return 666 + 13002 / (738 - t);
  if (t < 900) return 545 + 17820 / (t - 731);
  return 650;
}

// Tabla 3.1 EN 1993-1-2: [θ, ky, kp, kE]
const T31 = [[20, 1, 1, 1], [100, 1, 1, 1], [200, 1, 0.807, 0.9], [300, 1, 0.613, 0.8], [400, 1, 0.42, 0.7], [500, 0.78, 0.36, 0.6],
  [600, 0.47, 0.18, 0.31], [700, 0.23, 0.075, 0.13], [800, 0.11, 0.05, 0.09], [900, 0.06, 0.0375, 0.0675], [1000, 0.04, 0.025, 0.045],
  [1100, 0.02, 0.0125, 0.0225], [1200, 0, 0, 0]];
function interp(t, col) {
  if (t <= 20) return 1;
  for (let i = 1; i < T31.length; i++) if (t <= T31[i][0]) { const [a, b] = [T31[i - 1], T31[i]]; return a[col] + (b[col] - a[col]) * (t - a[0]) / (b[0] - a[0]); }
  return 0;
}
export const kyTheta = (t) => interp(t, 1);
export const kpTheta = (t) => interp(t, 2);
export const kETheta = (t) => interp(t, 3);

const SIGMA = 5.67e-8;
export function flujoNeto(tg, tm, { ac = 25, em = 0.7, ef = 1, phi = 1 } = {}) {
  const c = ac * (tg - tm), r = phi * em * ef * SIGMA * ((tg + 273) ** 4 - (tm + 273) ** 4);
  return { c, r, net: c + r };
}

// Acero sin proteger, método paso a paso (EN 1993-1-2 §4.2.5.1). Devuelve θa a tFin (min) y la historia cada minuto.
export function aceroSinProteger({ AmV, ksh = 1, tFin, dt = 5, curva = ISO, ac = 25, em = 0.7, rho = 7850 }) {
  let ta = 20; const hist = [[0, 20, 20]];
  const n = Math.round(tFin * 60 / dt);
  for (let i = 0; i < n; i++) {
    const tg = curva(i * dt / 60);
    ta += ksh * AmV / (caAcero(ta) * rho) * flujoNeto(tg, ta, { ac, em }).net * dt;
    if ((i + 1) * dt % 60 === 0) hist.push([(i + 1) * dt / 60, curva((i + 1) * dt / 60), ta]);
  }
  return { ta, hist };
}

// Acero protegido (EN 1993-1-2 §4.2.5.2, ec. 4.27)
export function aceroProtegido({ ApV, dp, lp, cp, rhop, tFin, dt = 5, curva = ISO, rho = 7850 }) {
  let ta = 20; const hist = [[0, 20, 20]];
  const n = Math.round(tFin * 60 / dt);
  let tgPrev = curva(0);
  for (let i = 0; i < n; i++) {
    const tg = curva((i + 1) * dt / 60), ca = caAcero(ta);
    const phi = cp * rhop / (ca * rho) * dp * ApV;
    let d = lp * ApV / dp / (ca * rho) * (tg - ta) / (1 + phi / 3) * dt - (Math.exp(phi / 10) - 1) * (tg - tgPrev);
    if (tg > tgPrev && d < 0) d = 0;
    ta += d; tgPrev = tg;
    if ((i + 1) * dt % 60 === 0) hist.push([(i + 1) * dt / 60, tg, ta]);
  }
  return { ta, hist };
}

// Temperatura crítica (EN 1993-1-2 §4.2.4, ec. 4.22)
export const tempCritica = (mu0) => 39.19 * Math.log(1 / (0.9674 * mu0 ** 3.833) - 1) + 482;

// Tiempo hasta alcanzar una temperatura del acero (min)
export function tiempoHasta(calc, args, theta, tMax = 240) {
  const r = calc({ ...args, tFin: tMax });
  for (let i = 1; i < r.hist.length; i++) if (r.hist[i][2] >= theta) {
    const [t0, , a0] = r.hist[i - 1], [t1, , a1] = r.hist[i];
    return t0 + (t1 - t0) * (theta - a0) / (a1 - a0);
  }
  return Infinity;
}

// Factor de sección de un perfil en I (m⁻¹). caras: 3 (losa encima) o 4. tipo: "contorno" o "cajon".
export function factorSeccionI(p, { caras = 4, tipo = "contorno" } = {}) {
  const per = tipo === "cajon"
    ? (caras === 4 ? 2 * (p.b + p.h) : p.b + 2 * p.h)
    : (caras === 4 ? 4 : 3) * p.b + 2 * (p.h - p.tw - 4 * p.r) + 2 * Math.PI * p.r;
  return per / p.A * 1000;
}

// Clasificación en situación de incendio (ε × 0,85, EN 1993-1-2 §4.2.2)
export function claseFuego(p, fy, modo = "flexion") {
  const eps = 0.85 * Math.sqrt(235 / fy);
  const cf = (p.b - p.tw - 2 * p.r) / 2, cw = p.h - 2 * p.tf - 2 * p.r;
  const la = [9, 10, 14].map((k) => k * eps), lw = (modo === "flexion" ? [72, 83, 124] : [33, 38, 42]).map((k) => k * eps);
  const ca = cf / p.tf <= la[0] ? 1 : cf / p.tf <= la[1] ? 2 : cf / p.tf <= la[2] ? 3 : 4;
  const cw_ = cw / p.tw <= lw[0] ? 1 : cw / p.tw <= lw[1] ? 2 : cw / p.tw <= lw[2] ? 3 : 4;
  return { eps, cf, cw, rAla: cf / p.tf, rAlma: cw / p.tw, limAla: la[0], limAlma: lw[0], clase: Math.max(ca, cw_) };
}

export const etaFi = (G, Q, psi) => (G + psi * Q) / (1.35 * G + 1.5 * Q);

// Temperatura del acero para un elemento en I (sin proteger con ksh, o protegido)
export function temperaturaI(p, d) {
  const prot = !!d.protegido, param = d.curva === "parametrica";
  const curva = param ? curvaParametrica({ G: d.Gamma, tmax: d.tmaxP / 60, x: d.xP ?? 1 }).theta : ISO;
  const tFin = param ? Math.max(240, d.tiempo) : d.tiempo;
  const AmV = factorSeccionI(p, { caras: d.caras, tipo: prot ? d.tipoProt : "contorno" });
  const AmVb = factorSeccionI(p, { caras: d.caras, tipo: "cajon" });
  const ksh = prot ? 1 : Math.min(1, 0.9 * AmVb / AmV);
  const r = prot ? aceroProtegido({ ApV: AmV, dp: d.dp / 1000, lp: d.lp, cp: d.cp, rhop: d.rhop, tFin, dt: 30, curva })
    : aceroSinProteger({ AmV, ksh, tFin, curva });
  if (!param) return { prot, param, AmV, AmVb, ksh, ta: r.ta, hist: r.hist, tg: ISO(d.tiempo), curva };
  let im = 0; r.hist.forEach((h, i) => { if (h[2] > r.hist[im][2]) im = i; });
  const tgMax = Math.max(...r.hist.map((h) => h[1]));
  return { prot, param, AmV, AmVb, ksh, ta: r.hist[im][2], tAtMax: r.hist[im][0], hist: r.hist, tg: tgMax, curva };
}

export function vigaFuego(p, d) {
  const { fy, L, gk, qk, psi } = d;
  const vd = 1.35 * gk + 1.5 * qk, MEd = vd * L ** 2 / 8, VEd = vd * L / 2;
  const eta = etaFi(gk, qk, psi), MfiEd = eta * MEd, VfiEd = eta * VEd;
  const T = temperaturaI(p, d), ky = kyTheta(T.ta);
  const cl = claseFuego(p, fy, "flexion");
  const k1 = d.caras === 4 ? 1 : T.prot ? 0.85 : 0.7, k2 = d.continua ? 0.85 : 1;
  const W = cl.clase <= 2 ? p.Wply : p.Wely;
  const MfiRd = ky * W * fy / (k1 * k2) / 1e6;
  const Av = Math.max(p.A - 2 * p.b * p.tf + (p.tw + 2 * p.r) * p.tf, (p.h - 2 * p.tf) * p.tw);
  const VfiRd = ky * Av * fy / Math.sqrt(3) / 1e3;
  const Mfi0 = W * fy / (k1 * k2) / 1e6, mu0 = MfiEd / Mfi0, tcr = tempCritica(mu0);
  return { vd, MEd, VEd, eta, MfiEd, VfiEd, ...T, ky, cl, k1, k2, W, MfiRd, Av, VfiRd, Mfi0, mu0, tcr };
}

const CURVA_FUEGO = (l, a) => { const ph = 0.5 * (1 + a * l + l ** 2); return 1 / (ph + Math.sqrt(ph ** 2 - l ** 2)); };
export function pilarFuego(p, d) {
  const { fy, L, NGk, NQk, psi, kL } = d;
  const NEd = 1.35 * NGk + 1.5 * NQk, eta = etaFi(NGk, NQk, psi), NfiEd = eta * NEd;
  const T = temperaturaI(p, d), ky = kyTheta(T.ta), kE = kETheta(T.ta);
  const cl = claseFuego(p, fy, "compresion");
  const Lfi = kL * L, Ncr = Math.PI ** 2 * 210000 * p.Iz / (Lfi * 1000) ** 2 / 1e3;
  const lam = Math.sqrt(p.A * fy / 1e3 / Ncr), lamT = lam * Math.sqrt(ky / kE);
  const alfa = 0.65 * Math.sqrt(235 / fy), chi = Math.min(1, CURVA_FUEGO(lamT, alfa)), phi = 0.5 * (1 + alfa * lamT + lamT ** 2);
  const NbfiRd = chi * p.A * ky * fy / 1e3;
  return { NEd, eta, NfiEd, ...T, ky, kE, cl, Lfi, Ncr, lam, lamT, alfa, phi, chi, NbfiRd };
}

// Curva paramétrica (EN 1991-1-2 Anexo A). G = Γ, tmax en horas, x = 1 (ventilación) o tlim·Γ/t*max (combustible)
export function curvaParametrica({ G, tmax, x = 1, Glim = G }) {
  const tsMax = tmax * (x === 1 ? G : Glim);
  const calent = (ts) => 20 + 1325 * (1 - 0.324 * Math.exp(-0.2 * ts) - 0.204 * Math.exp(-1.7 * ts) - 0.472 * Math.exp(-19 * ts));
  const thMax = calent(tsMax);
  const tsMaxG = tmax * G;
  const vel = tsMaxG <= 0.5 ? 625 : tsMaxG < 2 ? 250 * (3 - tsMaxG) : 250;
  const theta = (tmin) => {
    const th = tmin / 60;
    if (th <= tmax) return calent(th * (x === 1 ? G : Glim));
    return Math.max(20, thMax - vel * (th * G - tsMaxG * x));
  };
  return { tsMax, thMax, vel, theta };
}

// Datos del compartimento → parámetros de la curva paramétrica (SX042)
const E1 = [[25, 1.1], [250, 1.5], [2500, 1.9], [5000, 2.0], [10000, 2.13]];
export function compartimento(d) {
  const { a, b, h, hop, bop, nop, qfk, dq2 = 1, dn = 1, rhoS, cS, lS, rhoW, cW, lW, tlimMin = 20 } = d;
  const Af = a * b, At = 2 * Af + 2 * (a + b) * h, Av = nop * hop * bop;
  let dq1 = E1[E1.length - 1][1];
  if (Af <= 25) dq1 = 1.1; else for (let i = 1; i < E1.length; i++) if (Af <= E1[i][0]) { dq1 = E1[i - 1][1] + (E1[i][1] - E1[i - 1][1]) * (Af - E1[i - 1][0]) / (E1[i][0] - E1[i - 1][0]); break; }
  const qfd = qfk * dq1 * dq2 * dn;
  const bS = Math.sqrt(rhoS * cS * lS), bW = Math.sqrt(rhoW * cW * lW);
  const Aw = 2 * (a + b) * h - Av;
  const bm = (2 * Af * bS + Aw * bW) / (At - Av);
  const O = Av * Math.sqrt(hop) / At;
  const G = (O / bm) ** 2 / (0.04 / 1160) ** 2;
  const qtd = qfd * Af / At, tlim = tlimMin / 60;
  const tvent = 0.2e-3 * qtd / O, tmax = Math.max(tvent, tlim), ventilacion = tvent >= tlim;
  const Olim = 0.1e-3 * qtd / tlim, Glim = (Olim / bm) ** 2 / (0.04 / 1160) ** 2;
  const x = ventilacion ? 1 : tlim * G / (tmax * G);
  const c = curvaParametrica({ G, tmax, x, Glim });
  const okO = O >= 0.02 && O <= 0.2, okB = bm >= 100 && bm <= 2200, okQ = qtd >= 50 && qtd <= 1000;
  return { Af, At, Av, dq1, qfd, bS, bW, bm, O, G, qtd, tvent, tlim, tmax, ventilacion, Olim, Glim, x, ...c, okO, okB, okQ };
}

// Viga con carga puntual y arriostramientos en apoyos y bajo la carga; vuelco en incendio (SX048)
import { Mcr as McrEC3 } from "./ec3.js";
export function vigaFuegoVuelco(p, d) {
  const { fy, L, c, Gk, Qk, psi, C1 } = d;
  const dd = L - c, F = 1.35 * Gk + 1.5 * Qk;
  const MEd = F * c * dd / L, VEd = F * Math.max(c, dd) / L;
  const eta = etaFi(Gk, Qk, psi), MfiEd = eta * MEd, VfiEd = eta * VEd;
  const Lc = Math.max(c, dd);
  const Mcr = McrEC3(p, Lc * 1000, { C1 }).Mcr;
  const T = temperaturaI(p, d), ky = kyTheta(T.ta), kE = kETheta(T.ta);
  const cl = claseFuego(p, fy, "flexion");
  const W = cl.clase <= 2 ? p.Wply : p.Wely;
  const lLT = Math.sqrt(W * fy / (Mcr * 1e6)), lLTt = lLT * Math.sqrt(ky / kE);
  const alfa = 0.65 * Math.sqrt(235 / fy), phi = 0.5 * (1 + alfa * lLTt + lLTt ** 2);
  const chi = Math.min(1, 1 / (phi + Math.sqrt(phi ** 2 - lLTt ** 2)));
  const MbfiRd = chi * W * ky * fy / 1e6;
  const Av = Math.max(p.A - 2 * p.b * p.tf + (p.tw + 2 * p.r) * p.tf, (p.h - 2 * p.tf) * p.tw);
  const VfiRd = ky * Av * fy / Math.sqrt(3) / 1e3;
  return { F, MEd, VEd, eta, MfiEd, VfiEd, Lc, Mcr, ...T, ky, kE, cl, W, lLT, lLTt, alfa, phi, chi, MbfiRd, Av, VfiRd };
}

// Viga cajón soldada sin proteger, 4 caras (SX036). Medidas en mm, cargas en kN/m.
export function vigaCajonFuego(d) {
  const { fy, b, h, tf, tw, L, gk, qk, psi, tiempo } = d;
  const hw = h - 2 * tf, Af = b * tf, Aw = hw * tw, A = 2 * Af + 2 * Aw;
  const eps = 0.85 * Math.sqrt(235 / fy);
  const rAla = (b - 2 * tw) / tf, rAlma = hw / tw;
  const clase = rAla <= 33 * eps && rAlma <= 72 * eps ? 1 : rAla <= 38 * eps && rAlma <= 83 * eps ? 2 : rAla <= 42 * eps && rAlma <= 124 * eps ? 3 : 4;
  const MfiEd = (gk + psi * qk) * L ** 2 / 8;
  const AmV = tf === tw ? 1000 / tf : 2 * (b + h) / A * 1000;
  const r = aceroSinProteger({ AmV, ksh: 1, tFin: tiempo });
  const Wpl = 2 * (2 * Aw * hw / 4 / 2 + Af * (h - tf) / 2);
  const Mfi0 = Wpl * fy / 1e6, mu0 = MfiEd / Mfi0, tcr = tempCritica(mu0);
  const ky = kyTheta(r.ta), MfiRd = ky * Mfi0;
  return { hw, Af, Aw, A, eps, rAla, rAlma, clase, MfiEd, AmV, ta: r.ta, hist: r.hist, tg: ISO(tiempo), Wpl, Mfi0, mu0, tcr, ky, MfiRd };
}

// Losa mixta en incendio, método del Anexo D de EN 1994-1-2 (hormigón normal). SX037.
const D1 = [-28.8, 1.55, -12.6, 0.33, -735, 48.0];
const D2 = { // [b0, b1, b2, b3, b4] por tiempo: ala inferior, alma, ala superior
  60: [[951, -1197, -2.32, 86.4, -150.7], [661, -833, -2.96, 537.7, -351.9], [340, -3269, -2.62, 1148.4, -679.8]],
  90: [[1018, -839, -1.55, 65.1, -108.1], [816, -959, -2.21, 464.9, -340.2], [618, -2786, -1.79, 767.9, -472.0]],
  120: [[1063, -679, -1.13, 46.7, -82.8], [925, -949, -1.82, 344.2, -267.4], [770, -2460, -1.67, 592.6, -379.0]],
};
const D3 = { 60: [1191, -250, -240, -5.01, 1.04, -925], 90: [1342, -256, -235, -5.30, 1.39, -1267], 120: [1387, -238, -227, -4.79, 1.68, -1326] };
const KS_FRIO = [[20, 1], [300, 1], [400, 0.94], [500, 0.67], [600, 0.4], [700, 0.12], [800, 0.11], [900, 0.08], [1000, 0.05], [1100, 0.03], [1200, 0]];
// k0,2p,θ para secciones esbeltas (EN 1993-1-2 Tabla E.1): se usa para la chapa grecada
const TE1 = [[20, 1], [100, 1], [200, 0.89], [300, 0.78], [400, 0.65], [500, 0.53], [600, 0.3], [700, 0.13], [800, 0.07], [900, 0.05], [1000, 0.03], [1100, 0.02], [1200, 0]];
export function k02Theta(t) {
  if (t <= 20) return 1;
  for (let i = 1; i < TE1.length; i++) if (t <= TE1[i][0]) { const [a, b] = [TE1[i - 1], TE1[i]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); }
  return 0;
}
export function kyArmaduraFrio(t) {
  if (t <= 20) return 1;
  for (let i = 1; i < KS_FRIO.length; i++) if (t <= KS_FRIO[i][0]) { const [a, b] = [KS_FRIO[i - 1], KS_FRIO[i]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); }
  return 0;
}
export function losaMixtaFuego(d) {
  const { ht, h1, h2, l1, l2, l3, fyp, Ainf, Aalma, Asup, phiBar, fyBar, u1, u2, u3, alfa, fc, tiempo, L, g, q, psi } = d;
  const qd = 1.35 * g + 1.5 * q, MEd = qd * L ** 2 / 8, eta = (g + psi * q) / qd, MfiEd = eta * MEd;
  const ArL = h2 * (l1 + l2) / 2 / (l2 + 2 * Math.sqrt(h2 ** 2 + ((l1 - l2) / 2) ** 2));
  const phi = (Math.sqrt(h2 ** 2 + (l3 + (l1 - l2) / 2) ** 2) - Math.sqrt(h2 ** 2 + ((l1 - l2) / 2) ** 2)) / l3;
  const [a0, a1, a2, a3, a4, a5] = D1;
  const ti = a0 + a1 * h1 + a2 * phi + a3 * ArL + a4 / l3 + a5 * ArL / l3;
  const tb = D2[tiempo] ? tiempo : 90;
  const temp = (b) => b[0] + b[1] / l3 + b[2] * ArL + b[3] * phi + b[4] * phi ** 2;
  const [tInf, tAlma, tSup] = D2[tb].map(temp);
  const zz = 1 / (1 / Math.sqrt(u1) + 1 / Math.sqrt(u2) + 1 / Math.sqrt(u3));
  const c = D3[tb];
  const tBar = c[0] + c[1] * u3 / h2 + c[2] * zz + c[3] * ArL + c[4] * alfa + c[5] / l3;
  const Abar = Math.PI * phiBar ** 2 / 4;
  const partes = [
    { n: "Ala inferior de la chapa", t: tInf, k: k02Theta(tInf), A: Ainf, fy: fyp, z: ht },
    { n: "Alma de la chapa", t: tAlma, k: k02Theta(tAlma), A: Aalma, fy: fyp, z: ht - h2 / 2 },
    { n: "Ala superior de la chapa", t: tSup, k: k02Theta(tSup), A: Asup, fy: fyp, z: ht - h2 },
    { n: "Armadura", t: tBar, k: kyArmaduraFrio(tBar), A: Abar, fy: fyBar, z: ht - u3 },
  ].map((p) => ({ ...p, Z: p.A * p.k * p.fy / 1e3 }));
  const Ztot = partes.reduce((s, p) => s + p.Z, 0);
  const paso = l1 + l3;
  const zpl = Ztot * 1e3 / (0.85 * paso * fc);
  const Mnerv = (partes.reduce((s, p) => s + p.Z * p.z, 0) - Ztot * zpl / 2) / 1e3; // kNm por nervio
  const MfiRd = Mnerv / (paso / 1000);
  return { qd, MEd, eta, MfiEd, ArL, phi, ti, tInf, tAlma, tSup, zz, tBar, Abar, partes, Ztot, paso, zpl, Mnerv, MfiRd };
}

// Viga mixta con perfil parcialmente embebido, EN 1994-1-2 Anexo F (SX038)
const F1 = { 30: 10, 60: 20, 90: 30, 120: 40, 180: 55 };
const F2 = { 30: 0, 60: 10, 90: 30, 120: 40, 180: 60 };
const F3 = { 30: [3600, 0, 20], 60: [9500, 0, 30], 90: [14000, 75000, 40], 120: [23000, 110000, 45], 180: [35000, 250000, 55] };
const F4 = { 30: [1.12, 84, 22, 0.5, 0.8], 60: [0.21, 26, 24, 0.12, 0.4], 90: [0.12, 17, 38, 0.06, 0.12], 120: [0.1, 15, 40, 0.05, 0.1], 180: [0.03, 3, 50, 0.03, 0.06] };
const F5 = { 30: [0.062, 0.16, 0.126], 60: [0.034, -0.04, 0.101], 90: [0.026, -0.154, 0.09], 120: [0.026, -0.284, 0.082], 180: [0.024, -0.562, 0.076] };
export const MINIMOS_F = { 30: [60, 120, 17500], 60: [80, 150, 24000], 90: [100, 170, 35000], 120: [120, 200, 50000], 180: [150, 250, 80000] };
export function vigaEmbebidaFuego(p, d) {
  const { fy, hc, beff, hpRe = 0, As, fys, u1, us1, bc, fc, L, gk, qk, psi, tiempo: R } = d;
  const h = p.h, b = p.b, ew = p.tw, ef = p.tf;
  const MfiEd = (gk + psi * qk) * L ** 2 / 8;
  const [hcMin, hMin, AMin] = MINIMOS_F[R];
  const okMin = hc >= hcMin && h >= hMin && Math.min(b, bc) >= hMin && h * Math.min(b, bc) >= AMin;
  const hch = hc - Math.max(F1[R], hpRe);
  const bfi = ef / 2 + F2[R] + (b - bc) / 2, bfiu = b - 2 * bfi;
  const [a1, a2, hlMin] = F3[R];
  const hl = Math.max(a1 / bc + a2 * ew / (bc * h), hlMin);
  const a0 = 0.018 * ef + 0.7;
  const [c1, c2, c3, kaMin, kaMax] = F4[R];
  const ka0 = (c1 - c2 / bc + h / (c3 * bc)) * a0, ka = Math.min(kaMax, Math.max(kaMin, ka0));
  const Am = 2 * h + bc, V = h * bc;
  const u = 1 / (1 / u1 + 1 / us1 + 1 / (bc - ew - us1));
  const [a3, a4, a5] = F5[R];
  const kr0 = (u * a3 + a4) * a5 / Math.sqrt(Am / V), kr = Math.min(1, Math.max(0.1, kr0));
  const hh = h - 2 * ef - hl;
  const Cc = beff * hch * 0.85 * fc / 1e3;
  const T = {
    fu: bfiu * ef * fy / 1e3, wu: ew * hh * fy / 1e3, wl: ew * hl * (1 + ka) / 2 * fy / 1e3,
    fl: b * ef * ka * fy / 1e3, r: As * kr * fys / 1e3,
  };
  const sumT = T.fu + T.wu + T.wl + T.fl + T.r;
  const enLosa = Cc >= sumT;
  const zpl = Math.min(sumT, Cc) * 1e3 / (0.85 * fc * beff), zc = zpl / 2;
  const zwl = hl * (2 * ka + 1) / (3 * (ka + 1));
  const z = { fu: hc + ef / 2 - zc, wu: hc + ef + hh / 2 - zc, wl: hc + ef + hh + zwl - zc, fl: hc + h - ef / 2 - zc, r: hc + h - ef - u1 - zc };
  const MfiRd = (T.fu * z.fu + T.wu * z.wu + T.wl * z.wl + T.fl * z.fl + T.r * z.r) / 1e3;
  return { MfiEd, okMin, hcMin, hMin, AMin, hch, bfi, bfiu, hl, a0, ka0, ka, Am, V, u, kr0, kr, hh, Cc, T, sumT, enLosa, zpl, zc, zwl, z, MfiRd };
}

// Pilar mixto con perfil parcialmente embebido, EN 1994-1-2 Anexo G (SX039). Pandeo respecto al eje débil.
const interpTab = (tab, x) => {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [a, b] = [tab[i - 1], tab[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
  return tab[tab.length - 1][1];
};
const G1 = { 30: [550, 9.65], 60: [680, 9.55], 90: [805, 6.15], 120: [900, 4.65] };
const G2 = { 30: 350, 60: 770, 90: 1100, 120: 1250 };
const G4 = { 30: [[4, 136], [23, 300], [46, 400]], 60: [[4, 214], [9, 300], [21, 400], [50, 600]], 90: [[4, 256], [6, 300], [13, 400], [33, 600], [54, 800]], 120: [[4, 265], [5, 300], [9, 400], [23, 600], [38, 800], [41, 900], [43, 1000]] };
const G5 = { 30: [1, 1, 1, 1, 1], 60: [0.789, 0.883, 0.976, 1, 1], 90: [0.314, 0.434, 0.572, 0.696, 0.822], 120: [0.17, 0.223, 0.288, 0.367, 0.436] };
const G6 = { 30: [0.83, 0.865, 0.888, 0.914, 0.935], 60: [0.604, 0.647, 0.689, 0.729, 0.763], 90: [0.193, 0.283, 0.406, 0.522, 0.619], 120: [0.11, 0.128, 0.173, 0.233, 0.285] };
const G7 = { 30: [1, 1, 0.8, 1], 60: [0.9, 1, 0.8, 0.9], 90: [0.8, 1, 0.8, 0.8], 120: [1, 1, 0.8, 1] };
const KC33 = [[20, 1], [100, 1], [200, 0.95], [300, 0.85], [400, 0.75], [500, 0.6], [600, 0.45], [700, 0.3], [800, 0.15], [900, 0.08], [1000, 0.04], [1100, 0.01], [1200, 0]];
const ECU33 = [[20, 2.5], [100, 4], [200, 5.5], [300, 7], [400, 10], [500, 15], [600, 25], [1200, 25]];
export function pilarEmbebidoFuego(p, d) {
  const { fy, nBar, phiBar, fs, u1, u2, fc, L, kL, Gk, Qk, psi, tiempo: R } = d;
  const h = p.h, b = p.b, ew = p.tw, ef = p.tf, Ea = 210000;
  const NfiEd = Gk + psi * Qk;
  const As = nBar * Math.PI * phiBar ** 2 / 4, Ac = h * b - p.A - As, rho = As / (Ac + As);
  const lth = kL * L * 1000;
  const okApl = lth <= 13.5 * b && h >= 230 && h <= 1100 && b >= 230 && b <= 1100 && rho >= 0.01 && rho <= 0.06 && R <= 120;
  const AmV = 2 * (h + b) / (h * b) * 1000;
  const [th0, kt] = G1[R], tf = th0 + kt * AmV, kyf = kyTheta(tf), kEf = kETheta(tf);
  const Nf = 2 * b * ef * kyf * fy / 1e3, EIf = kEf * Ea * ef * b ** 3 / 6 / 1e3;
  const Ht = G2[R], fw = Math.sqrt(1 - 0.16 * Ht / h);
  const hwfi = 0.5 * (h - 2 * ef) * (1 - fw), fyw = fy * fw;
  const Nw = ew * (h - 2 * ef - 2 * hwfi) * fyw / 1e3, EIw = Ea * (h - 2 * ef - 2 * hwfi) * ew ** 3 / 12 / 1e3;
  const bcfi = R === 30 ? 4 : R === 60 ? 15 : R === 90 ? 0.5 * AmV + 22.5 : 2 * AmV + 24;
  const tc = interpTab(G4[R], AmV), kc = interpTab(KC33, tc), ecu = interpTab(ECU33, tc) / 1000, Ecsec = kc * fc / ecu;
  const Isz = nBar * Math.PI * phiBar ** 2 / 4 * (b / 2 - u2) ** 2;
  const Nc = 0.86 * ((h - 2 * ef - 2 * bcfi) * (b - ew - 2 * bcfi) - As) * kc * fc / 1e3;
  const EIc = Ecsec * ((h - 2 * ef - 2 * bcfi) * ((b - 2 * bcfi) ** 3 - ew ** 3) / 12 - Isz) / 1e3;
  const u = Math.sqrt(u1 * u2), us = [40, 45, 50, 55, 60].map((x, i) => [x, G5[R][i]]), uE = [40, 45, 50, 55, 60].map((x, i) => [x, G6[R][i]]);
  const kys = interpTab(us, u), kEs = interpTab(uE, u);
  const Ns = As * kys * fs / 1e3, EIs = kEs * 210000 * Isz / 1e3;
  const Npl = Nf + Nw + Nc + Ns;
  const [pf, pw, pc, ps] = G7[R];
  const EIeff = pf * EIf + pw * EIw + pc * EIc + ps * EIs;
  const Ncr = Math.PI ** 2 * EIeff / lth ** 2;
  const lam = Math.sqrt(Npl / Ncr), phi = 0.5 * (1 + 0.49 * (lam - 0.2) + lam ** 2), chi = Math.min(1, 1 / (phi + Math.sqrt(phi ** 2 - lam ** 2)));
  const NfiRd = chi * Npl;
  return { NfiEd, As, Ac, rho, lth, okApl, AmV, tf, kyf, kEf, Nf, EIf, Ht, hwfi, fyw, Nw, EIw, bcfi, tc, kc, ecu, Ecsec, Isz, Nc, EIc, u, kys, kEs, Ns, EIs, Npl, phis: G7[R], EIeff, Ncr, lam, phi, chi, NfiRd };
}

// Armaduras estiradas en frío, EN 1994-1-2 Tabla 3.4: [θ, ky, kp, kE]
const T34 = [[20, 1, 1, 1], [100, 1, 0.96, 1], [200, 1, 0.92, 0.87], [300, 1, 0.81, 0.72], [400, 0.94, 0.63, 0.56], [500, 0.67, 0.44, 0.4], [600, 0.4, 0.26, 0.24],
  [700, 0.12, 0.08, 0.08], [800, 0.11, 0.06, 0.06], [900, 0.08, 0.05, 0.05], [1000, 0.05, 0.03, 0.03], [1100, 0.03, 0.02, 0.02], [1200, 0, 0, 0]];
const k34 = (t, col) => interpTab(T34.map((r) => [r[0], r[col]]), t);

// Ley tensión-deformación del acero en incendio (EN 1993-1-2 §3.2): tensión y módulo tangente
function aceroSigma(eps, fap, fay, E) {
  const eap = fap / E, eay = 0.02;
  if (eps <= eap) return { s: E * eps, Et: E };
  if (eps >= eay) return { s: fay, Et: 0 };
  const c = (fay - fap) ** 2 / (E * (eay - eap) - 2 * (fay - fap));
  const a2 = (eay - eap) * (eay - eap + c / E), b = Math.sqrt(c * (eay - eap) * E + c * c);
  const r = Math.sqrt(a2 - (eay - eps) ** 2);
  return { s: fap - c + (b / Math.sqrt(a2)) * r, Et: (b * (eay - eps)) / (Math.sqrt(a2) * r), a: Math.sqrt(a2), b, c };
}
function hormigonSigma(eps, fc, ecu) {
  const x = eps / ecu;
  return { s: fc * 3 * x / (2 + x ** 3), Et: 6 * fc / ecu * (1 - x ** 3) / (2 + x ** 3) ** 2 };
}

// Pilar de tubo cuadrado relleno de hormigón armado, EN 1994-1-2 Anexo H (SX040).
// Temperaturas por capas cuadradas concéntricas (dato de un cálculo térmico).
export function tuboRellenoFuego(d) {
  const { b, t, nBar, phiBar, capaBar, fay, fsy, Es = 200000, fc, Lth, capas, tAcero, NfiEd = 0 } = d; // capas: [[do, di, θ], ...] de dentro a fuera
  const Ea = 210000, bi = b - 2 * t;
  const Aa = d.Aa || b * b - bi * bi, Ia = d.Ia ? d.Ia * 1e4 : (b ** 4 - bi ** 4) / 12; // Ia en cm⁴ si se da
  const Ab = Math.PI * phiBar ** 2 / 4, As = nBar * Ab;
  const cb = capas[capaBar - 1], a = (cb[0] + cb[1]) / 4; // distancia de las barras al eje
  const Is = nBar * Math.PI * phiBar ** 4 / 64 + (nBar - 2) * Ab * a ** 2; // como el SX: 6 barras fuera del eje
  const tBar = cb[2];
  const capasC = capas.map(([dO, dI, th], i) => {
    let A = dO ** 2 - dI ** 2, I = (dO ** 4 - dI ** 4) / 12;
    if (i === capaBar - 1) { A -= As; I -= Is; }
    return { dO, dI, th, A, I, fc: kcTheta(th) * fc, ecu: interpTab(ECU33, th) / 1000 };
  });
  const tubo = { fap: kpTheta(tAcero) * fay, fay: kyTheta(tAcero) * fay, E: kETheta(tAcero) * Ea };
  const barra = { fap: k34(tBar, 2) * fsy, fay: k34(tBar, 1) * fsy, E: k34(tBar, 3) * Es };
  const evalua = (eps) => {
    const sa = aceroSigma(eps, tubo.fap, tubo.fay, tubo.E), ss = aceroSigma(eps, barra.fap, barra.fay, barra.E);
    const sc = capasC.map((c) => hormigonSigma(eps, c.fc, c.ecu));
    const EI = sa.Et * Ia + ss.Et * Is + sc.reduce((s, x, i) => s + x.Et * capasC[i].I, 0);
    const Ncr = Math.PI ** 2 * EI / (Lth * 1000) ** 2 / 1e3;
    const Npl = (Aa * sa.s + As * ss.s + sc.reduce((s, x, i) => s + x.s * capasC[i].A, 0)) / 1e3;
    return { eps, Ncr, Npl, sa, ss, sc };
  };
  // Ncr baja y Npl sube con la deformación: se busca el cruce
  let lo = 1e-5, hi = 0.02;
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2, e = evalua(m); if (e.Ncr > e.Npl) lo = m; else hi = m; }
  const sol = evalua((lo + hi) / 2), ini = evalua(0.0005);
  const okApl = Lth <= 4.5 && b >= 140 && b <= 400 && As / (bi * bi) <= 0.05;
  return { Aa, Ia, As, Is, a, tBar, capas: capasC, tubo, barra, sol, ini, NfiRd: sol.Npl, okApl, NfiEd, rho: As / (bi * bi) };
}
export const kcTheta = (t) => interpTab(KC33, t);
