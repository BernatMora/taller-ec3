// Perfiles tubulares cuadrados y rectangulares (SHS y RHS).
// Acabados en caliente EN 10210-2: radio exterior 1,5t e interior 1,0t.
// Conformados en frío EN 10219-2: t ≤ 6 → 2t y 1t ; 6 < t ≤ 10 → 2,5t y 1,5t ; t > 10 → 3t y 2t.
// Las propiedades se calculan con las esquinas redondeadas (fórmulas exactas de la sección).

const PI = Math.PI;
// Enjuta de esquina (cuadrado r×r menos cuarto de círculo) para r = 1:
const AS1 = 1 - PI / 4;
const CS1 = (10 - 3 * PI) / (12 - 3 * PI); // distancia del cdg al vértice, en cada dirección
// Momento de inercia de la enjuta respecto a un eje por el vértice, paralelo a un lado
const IV1 = 1 / 3 - (PI / 16 + (PI / 4) * (1 - 4 / (3 * PI)) ** 2 - (PI / 4) * (4 / (3 * PI)) ** 2);
const IS1 = IV1 - AS1 * CS1 ** 2; // respecto a su propio cdg

/** Rectángulo de lados B (paralelo al eje) y H (canto) con esquinas de radio r: A, I, S (momento estático de media sección). */
function rectRedondo(B, H, r) {
  const As = AS1 * r * r, d = H / 2 - CS1 * r;
  return {
    A: B * H - 4 * As,
    I: (B * H ** 3) / 12 - 4 * (IS1 * r ** 4 + As * d * d),
    S: (B * H * H) / 8 - 2 * As * d,
  };
}

export function radiosTubo(t, conformado) {
  if (!conformado) return { ro: 1.5 * t, ri: t };
  if (t <= 6) return { ro: 2 * t, ri: t };
  if (t <= 10) return { ro: 2.5 * t, ri: 1.5 * t };
  return { ro: 3 * t, ri: 2 * t };
}

/** h canto (eje y fuerte), b ancho, t espesor (mm). */
export function propiedadesTubo(h, b, t, { conformado = false } = {}) {
  const { ro, ri } = radiosTubo(t, conformado);
  const ey = rectRedondo(b, h, ro), iy = rectRedondo(b - 2 * t, h - 2 * t, ri);
  const ez = rectRedondo(h, b, ro), iz = rectRedondo(h - 2 * t, b - 2 * t, ri);
  const A = ey.A - iy.A, Iy = ey.I - iy.I, Iz = ez.I - iz.I;
  const Wply = 2 * (ey.S - iy.S), Wplz = 2 * (ez.S - iz.S);
  // Torsión (EN 10210-2 Anexo B): Ah área encerrada por la línea media, p su perímetro
  const rm = (ro + ri) / 2, Ah = (b - t) * (h - t) - (4 - PI) * rm * rm, pm = 2 * ((b - t) + (h - t)) - 2 * (4 - PI) * rm;
  const It = (t ** 3 * pm) / 3 + 2 * (2 * Ah * t / pm) * Ah;
  // Perímetro exterior (para el factor de sección en incendio)
  const Pext = 2 * (h + b) - 2 * (4 - PI) * ro;
  return {
    h, b, t, ro, ri, A, Iy, Iz, It,
    Wely: (2 * Iy) / h, Welz: (2 * Iz) / b, Wply, Wplz,
    iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A),
    Avz: (A * h) / (b + h), Avy: (A * b) / (b + h),
    Pext, AmV: (Pext / A) * 1000, // m⁻¹
    masa: (A * 7850) / 1e6,
  };
}

// Catálogo usual (h, b, espesores disponibles en mm)
const CATALOGO = [
  [80, 80, [4, 5, 6, 8]], [100, 100, [4, 5, 6, 8, 10]], [120, 120, [5, 6, 8, 10]], [140, 140, [5, 6, 8, 10]],
  [150, 150, [5, 6, 8, 10, 12.5]], [160, 160, [6, 8, 10, 12.5]], [180, 180, [6, 8, 10, 12.5]], [200, 200, [6, 8, 10, 12.5, 16]],
  [220, 220, [8, 10, 12.5, 16]], [250, 250, [8, 10, 12.5, 16]], [260, 260, [8, 10, 12.5, 16]], [300, 300, [8, 10, 12.5, 16]],
  [350, 350, [10, 12.5, 16]], [400, 400, [10, 12.5, 16, 20]],
  [100, 50, [4, 5, 6]], [120, 60, [4, 5, 6]], [120, 80, [5, 6, 8]], [140, 80, [5, 6, 8]], [150, 100, [5, 6, 8, 10]],
  [160, 80, [5, 6, 8]], [180, 100, [6, 8, 10]], [200, 100, [6, 8, 10, 12.5]], [200, 120, [6, 8, 10, 12.5]],
  [250, 150, [8, 10, 12.5, 16]], [300, 200, [8, 10, 12.5, 16]], [400, 200, [10, 12.5, 16]], [450, 250, [10, 12.5, 16]], [500, 300, [10, 12.5, 16, 20]],
];
const fmtT = (t) => String(t).replace(".", ",");
export function listaTubos() {
  return CATALOGO.flatMap(([h, b, ts]) => ts.map((t) => (h === b ? `SHS ${h}×${fmtT(t)}` : `RHS ${h}×${b}×${fmtT(t)}`)));
}

/** "SHS 200×10", "RHS 200x100x8" (acepta x o ×, coma o punto). conformado: EN 10219 en lugar de EN 10210. */
export function perfilTubo(nombre, { conformado = false } = {}) {
  const n = String(nombre).toUpperCase().replace(/X/g, "×").replace(/,/g, ".").replace(/\s+/g, " ").trim();
  let m = n.match(/^SHS ?(\d+)×(\d+(?:\.\d+)?)$/), h, b, t;
  if (m) { h = b = Number(m[1]); t = Number(m[2]); }
  else if ((m = n.match(/^RHS ?(\d+)×(\d+)×(\d+(?:\.\d+)?)$/))) { h = Number(m[1]); b = Number(m[2]); t = Number(m[3]); }
  else throw new Error(`Tubo no reconocido: ${nombre}`);
  return { nombre: nombre.replace(/x/gi, "×"), tipo: "tubo", conformado, ...propiedadesTubo(h, b, t, { conformado }) };
}

// ---------- Comprobaciones (EN 1993-1-1) ----------
import { ALFA_CURVA, chiPandeo } from "./ec3.js";
import { ISO, aceroSinProteger, aceroProtegido, kyTheta, kETheta, etaFi } from "./fuego.js";

/** Clase de un tubo (Tabla 5.2, partes internas con c = lado − 3t). modo: "compresion" o "flexion" (eje y). */
export function claseTubo(p, fy, modo = "compresion", epsF = 1) {
  const eps = Math.sqrt(235 / fy) * epsF;
  const cb = p.b - 3 * p.t, ch = p.h - 3 * p.t;
  const lc = [33, 38, 42].map((k) => k * eps), lf = [72, 83, 124].map((k) => k * eps);
  const cls = (r, l) => (r <= l[0] ? 1 : r <= l[1] ? 2 : r <= l[2] ? 3 : 4);
  const cAla = cls(cb / p.t, lc), cAlma = cls(ch / p.t, modo === "compresion" ? lc : lf);
  return { eps, cb, ch, rb: cb / p.t, rh: ch / p.t, limC: lc, limF: lf, cAla, cAlma, clase: Math.max(cAla, cAlma) };
}

/** Curva de pandeo de un tubo (Tabla 6.2): en caliente a (a0 en S460), conformado en frío c. */
export const curvaTubo = (p, grado) => (p.conformado ? "c" : grado === "S460" ? "a0" : "a");

/** Pilar de tubo a flexocompresión, interacción del Anexo B (los tubos no tienen vuelco: χLT = 1). Lcr en mm, N kN, M kNm. */
export function pilarTubo(p, mat, { Lcr_y, Lcr_z, NEd, MyEd = 0, psi = 1 }) {
  const fy = mat.fy, E = 210000, NRk = (p.A * fy) / 1e3;
  const cl = claseTubo(p, fy, MyEd > 0 ? "flexion" : "compresion");
  const curva = curvaTubo(p, mat.grado), alfa = ALFA_CURVA[curva];
  const eje = (I, Lcr) => {
    const Ncr = (Math.PI ** 2 * E * I) / Lcr ** 2 / 1e3, lam = Math.sqrt(NRk / Ncr);
    return { Ncr, lam, ...chiPandeo(lam, alfa) };
  };
  const y = eje(p.Iy, Lcr_y), z = eje(p.Iz, Lcr_z);
  const chi = Math.min(y.chi, z.chi), NbRd = chi * NRk;
  const W = cl.clase <= 2 ? p.Wply : p.Wely, MyRk = (W * fy) / 1e6;
  const Cmy = Math.max(0.4, 0.6 + 0.4 * psi);
  const ny = NEd / (y.chi * NRk), nz = NEd / (z.chi * NRk);
  const kyy = cl.clase <= 2 ? Cmy * Math.min(1 + (y.lam - 0.2) * ny, 1 + 0.8 * ny) : Cmy * Math.min(1 + 0.6 * y.lam * ny, 1 + 0.6 * ny);
  const kzy = cl.clase <= 2 ? 0.6 * kyy : 0.8 * kyy;
  const ec661 = ny + (kyy * MyEd) / MyRk, ec662 = nz + (kzy * MyEd) / MyRk;
  const NcRd = NRk, MNRd = cl.clase <= 2 ? Math.min(MyRk, (MyRk * (1 - NEd / NcRd)) / (1 - 0.5 * Math.min(0.5, (p.A - 2 * p.b * p.t) / p.A))) : MyRk;
  return { cl, curva, alfa, NRk, y, z, chi, NbRd, W, MyRk, Cmy, kyy, kzy, ec661, ec662, MNRd };
}

/** Pilar de tubo en incendio, ISO 834 (EN 1993-1-2). Sin sombra: ksh = 1. Protección opcional de espesor dp (mm). */
export function pilarTuboFuego(p, d) {
  const { fy, L, kL, NGk, NQk, psi, tiempo } = d;
  const NEd = 1.35 * NGk + 1.5 * NQk, eta = etaFi(NGk, NQk, psi), NfiEd = eta * NEd;
  const AmV = p.AmV;
  const r = d.protegido ? aceroProtegido({ ApV: AmV, dp: d.dp / 1000, lp: d.lp, cp: d.cp, rhop: d.rhop, tFin: tiempo, dt: 30 })
    : aceroSinProteger({ AmV, ksh: 1, tFin: tiempo });
  const ta = r.ta, ky = kyTheta(ta), kE = kETheta(ta);
  const cl = claseTubo(p, fy, "compresion", 0.85);
  const Lfi = kL * L, I = Math.min(p.Iy, p.Iz);
  const Ncr = (Math.PI ** 2 * 210000 * I) / (Lfi * 1000) ** 2 / 1e3;
  const lam = Math.sqrt((p.A * fy) / 1e3 / Ncr), lamT = lam * Math.sqrt(ky / kE);
  const alfa = 0.65 * Math.sqrt(235 / fy), phi = 0.5 * (1 + alfa * lamT + lamT ** 2);
  const chi = Math.min(1, 1 / (phi + Math.sqrt(phi ** 2 - lamT ** 2)));
  const NbfiRd = (chi * p.A * ky * fy) / 1e3;
  return { NEd, eta, NfiEd, AmV, ta, hist: r.hist, tg: ISO(tiempo), ky, kE, cl, Lfi, Ncr, lam, lamT, alfa, phi, chi, NbfiRd };
}
