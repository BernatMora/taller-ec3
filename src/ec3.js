// Motor de cálculo EN 1993-1-1 (con EN 1990 para combinaciones).
// Unidades internas: N, mm, N/mm². Los resultados de esfuerzos se devuelven en kN y kNm.

export const E = 210000; // N/mm²
export const G = 80770; // N/mm²  (EN 1993-1-1 §3.2.6: E / (2(1+ν)))
export const GAMMA = { M0: 1.0, M1: 1.0, M2: 1.25, G: 1.35, Ginf: 1.0, Q: 1.5 };

// ---------- Materiales (EN 1993-1-1 Tabla 3.1, EN 10025-2) ----------
const TABLA_3_1 = {
  S235: [[40, 235, 360], [80, 215, 360]],
  S275: [[40, 275, 430], [80, 255, 410]],
  S355: [[40, 355, 510], [80, 335, 470]], // EN 10025-2
  S460: [[40, 440, 550], [80, 410, 550]], // EN 10025-3/4 (N/NL, M/ML)
};

/** fy y fu según el espesor máximo t (mm). Tabla 3.1. */
export function acero(grado, t) {
  const filas = TABLA_3_1[grado];
  if (!filas) throw new Error(`Acero no reconocido: ${grado}`);
  const fila = t <= 40 ? filas[0] : t <= 80 ? filas[1] : null;
  if (!fila) throw new Error("Espesor > 80 mm fuera de la Tabla 3.1");
  const [, fy, fu] = fila;
  return { grado, fy, fu, eps: Math.sqrt(235 / fy) };
}

// ---------- Clasificación de secciones (Tabla 5.2) ----------
/** Ala exterior (voladizo) en compresión uniforme, perfil laminado. */
export function claseAla(c, t, eps) {
  const r = c / t;
  const clase = r <= 9 * eps ? 1 : r <= 10 * eps ? 2 : r <= 14 * eps ? 3 : 4;
  return { c, t, esbeltez: r, limites: [9 * eps, 10 * eps, 14 * eps], clase };
}

/**
 * Parte interna (alma). alfa = fracción comprimida (plástico), psi = σ2/σ1 (elástico).
 * Flexión pura: alfa=0.5, psi=-1. Compresión pura: alfa=1, psi=1.
 */
export function claseAlma(c, t, eps, alfa = 0.5, psi = -1) {
  const r = c / t;
  const l1 = alfa > 0.5 ? (396 * eps) / (13 * alfa - 1) : (36 * eps) / alfa;
  const l2 = alfa > 0.5 ? (456 * eps) / (13 * alfa - 1) : (41.5 * eps) / alfa;
  const l3 = psi > -1 ? (42 * eps) / (0.67 + 0.33 * psi) : 62 * eps * (1 - psi) * Math.sqrt(-psi);
  const clase = r <= l1 ? 1 : r <= l2 ? 2 : r <= l3 ? 3 : 4;
  return { c, t, esbeltez: r, limites: [l1, l2, l3], clase };
}

/** Clase de una sección en I laminada. modo: "flexion" | "compresion". */
export function claseSeccionI(p, mat, modo = "flexion") {
  const ala = claseAla((p.b - p.tw - 2 * p.r) / 2, p.tf, mat.eps);
  const alma = modo === "compresion"
    ? claseAlma(p.d, p.tw, mat.eps, 1, 1)
    : claseAlma(p.d, p.tw, mat.eps, 0.5, -1);
  return { ala, alma, clase: Math.max(ala.clase, alma.clase) };
}

// ---------- Resistencia de secciones (§6.2) ----------
export function NplRd(p, mat) {
  return (p.A * mat.fy) / GAMMA.M0 / 1e3; // kN
}

/** Tracción §6.2.3: mín(Npl,Rd ; Nu,Rd). Anet en mm². */
export function NtRd(p, mat, Anet = p.A) {
  const Npl = NplRd(p, mat);
  const Nu = (0.9 * Anet * mat.fu) / GAMMA.M2 / 1e3;
  return { Npl, Nu, NtRd: Math.min(Npl, Nu) };
}

/** Flexión §6.2.5 alrededor de y. */
export function McRd(p, mat, clase) {
  const W = clase <= 2 ? p.Wply : p.Wely;
  if (clase === 4) throw new Error("Clase 4 no implementada (sección eficaz)");
  return { W, McRd: (W * mat.fy) / GAMMA.M0 / 1e6 }; // kNm
}

/** Cortante §6.2.6 (eje z). */
export function VplRd(p, mat, eta = 1.0) {
  const Av = p.Avz;
  const V = (Av * (mat.fy / Math.sqrt(3))) / GAMMA.M0 / 1e3;
  const abolladura = p.hw / p.tw > (72 * mat.eps) / eta;
  return { Av, VplRd: V, hw_tw: p.hw / p.tw, limite: (72 * mat.eps) / eta, requiereAbolladura: abolladura };
}

/** Interacción M-V §6.2.8: momento reducido si VEd > 0,5 Vpl,Rd (secciones en I, eje y). */
export function MVRd(p, mat, VEd, Vpl, clase) {
  const { McRd: Mc } = McRd(p, mat, clase);
  if (VEd <= 0.5 * Vpl) return { rho: 0, MyVRd: Mc };
  const rho = ((2 * VEd) / Vpl - 1) ** 2;
  const Aw = p.hw * p.tw;
  const M = ((p.Wply - (rho * Aw * Aw) / (4 * p.tw)) * mat.fy) / GAMMA.M0 / 1e6;
  return { rho, MyVRd: Math.min(M, Mc) };
}

/** Interacción N-My §6.2.9.1 para I/H laminadas (clase 1-2). */
export function MNyRd(p, mat, NEd) {
  const Npl = NplRd(p, mat);
  const Mpl = (p.Wply * mat.fy) / GAMMA.M0 / 1e6;
  const n = NEd / Npl;
  const a = Math.min((p.A - 2 * p.b * p.tf) / p.A, 0.5);
  const sinReduccion = NEd <= 0.25 * Npl && NEd <= (0.5 * p.hw * p.tw * mat.fy) / GAMMA.M0 / 1e3;
  const MN = sinReduccion ? Mpl : Math.min(Mpl, (Mpl * (1 - n)) / (1 - 0.5 * a));
  return { n, a, MNyRd: MN, sinReduccion };
}

// ---------- Pandeo por flexión (§6.3.1) ----------
export const ALFA_CURVA = { a0: 0.13, a: 0.21, b: 0.34, c: 0.49, d: 0.76 };

/** Curva de pandeo, Tabla 6.2, para I/H laminadas. */
export function curvaPandeoI(p, grado) {
  const s460 = grado === "S460";
  if (p.h / p.b > 1.2) {
    if (p.tf <= 40) return s460 ? { y: "a0", z: "a0" } : { y: "a", z: "b" };
    return s460 ? { y: "a", z: "a" } : { y: "b", z: "c" };
  }
  if (p.tf <= 100) return s460 ? { y: "a", z: "a" } : { y: "b", z: "c" };
  return s460 ? { y: "c", z: "c" } : { y: "d", z: "d" };
}

export function chiPandeo(lambda, alfa) {
  const phi = 0.5 * (1 + alfa * (lambda - 0.2) + lambda * lambda);
  const chi = Math.min(1, 1 / (phi + Math.sqrt(phi * phi - lambda * lambda)));
  return { phi, chi };
}

/** Pandeo por flexión de una barra comprimida. Lcr en mm. Devuelve todos los pasos. */
export function pandeoFlexion(p, mat, Lcr_y, Lcr_z, NEd = 0) {
  const curvas = curvaPandeoI(p, mat.grado);
  const res = {};
  for (const eje of ["y", "z"]) {
    const I = eje === "y" ? p.Iy : p.Iz;
    const L = eje === "y" ? Lcr_y : Lcr_z;
    const Ncr = (Math.PI ** 2 * E * I) / (L * L) / 1e3; // kN
    const lambda = Math.sqrt((p.A * mat.fy) / 1e3 / Ncr);
    const alfa = ALFA_CURVA[curvas[eje]];
    const { phi, chi } = chiPandeo(lambda, alfa);
    res[eje] = { Lcr: L, Ncr, lambda, curva: curvas[eje], alfa, phi, chi, despreciable: lambda <= 0.2 || NEd / Ncr <= 0.04 };
  }
  const chi = Math.min(res.y.chi, res.z.chi);
  const NbRd = (chi * p.A * mat.fy) / GAMMA.M1 / 1e3;
  return { ...res, chi, NbRd, aprovechamiento: NEd / NbRd };
}

// ---------- Pandeo lateral (§6.3.2) ----------
/**
 * Momento crítico elástico (fórmula de 3 factores, SN003). L en mm, zg en mm (+ si la carga
 * desestabiliza, aplicada en el ala superior). Devuelve kNm.
 */
export function Mcr(p, L, { C1 = 1.0, C2 = 0, zg = 0, k = 1, kw = 1 } = {}) {
  const Pz = (Math.PI ** 2 * E * p.Iz) / (k * L) ** 2; // N
  const raiz = Math.sqrt((k / kw) ** 2 * (p.Iw / p.Iz) + ((k * L) ** 2 * G * p.It) / (Math.PI ** 2 * E * p.Iz) + (C2 * zg) ** 2);
  return { Pz: Pz / 1e3, Mcr: (C1 * Pz * (raiz - C2 * zg)) / 1e6 };
}

/** Factores C1, C2 para viga biapoyada (k = 1), SN003. */
export const C_CARGA = {
  uniforme: { C1: 1.127, C2: 0.454, kc: 0.94 },
  puntual_centro: { C1: 1.348, C2: 0.63, kc: 0.86 },
  momento_constante: { C1: 1.0, C2: 0, kc: 1.0 },
};

/**
 * Resistencia a pandeo lateral. metodo: "general" (§6.3.2.2) o "laminados" (§6.3.2.3).
 * kc según Tabla 6.6 (solo método de laminados, para el factor f).
 */
export function pandeoLateral(p, mat, clase, McrkNm, { metodo = "laminados", kc = 1 } = {}) {
  const W = clase <= 2 ? p.Wply : p.Wely;
  const lambda = Math.sqrt((W * mat.fy) / 1e6 / McrkNm);
  const hb = p.h / p.b;
  let curva, alfa, phi, chi, f = 1, chiMod, beta, lambda0;
  if (metodo === "general") {
    curva = hb <= 2 ? "a" : "b";
    alfa = ALFA_CURVA[curva];
    ({ phi, chi } = chiPandeo(lambda, alfa));
    chiMod = chi;
    lambda0 = 0.2;
    beta = 1;
  } else {
    curva = hb <= 2 ? "b" : "c";
    alfa = ALFA_CURVA[curva];
    lambda0 = 0.4;
    beta = 0.75;
    phi = 0.5 * (1 + alfa * (lambda - lambda0) + beta * lambda * lambda);
    chi = Math.min(1, 1 / (lambda * lambda), 1 / (phi + Math.sqrt(phi * phi - beta * lambda * lambda)));
    f = Math.min(1, 1 - 0.5 * (1 - kc) * (1 - 2 * (lambda - 0.8) ** 2));
    chiMod = Math.min(1, 1 / (lambda * lambda), chi / f);
  }
  const despreciable = lambda <= lambda0;
  const MbRd = (chiMod * W * mat.fy) / GAMMA.M1 / 1e6;
  return { W, lambda, curva, alfa, lambda0, beta, phi, chi, kc, f, chiMod, MbRd, despreciable };
}

/** Método simplificado §6.3.2.4: ala comprimida equivalente. Lc en mm. */
export function alaEquivalente(p, mat, Lc, MEd, McRdkNm, { kc = 1, lambdaLT0 = 0.4 } = {}) {
  // Ala comprimida + 1/3 de la parte comprimida del alma: se descuentan los 2/3 centrales del alma
  // y se toma la mitad del resto (como en SX003).
  const Aquitar = ((2 * p.hw) / 3) * p.tw;
  const Ifz = (p.Iz - (Aquitar * p.tw ** 2) / 12) / 2;
  const Afz = (p.A - Aquitar) / 2;
  const ifz = Math.sqrt(Ifz / Afz);
  const lambda1 = Math.PI * Math.sqrt(E / mat.fy);
  const lambdaF = (kc * Lc) / (ifz * lambda1);
  const lambdaC0 = lambdaLT0 + 0.1;
  const limite = (lambdaC0 * McRdkNm) / Math.abs(MEd);
  return { Ifz, Afz, ifz, lambda1, lambdaF, lambdaC0, limite, cumple: lambdaF <= limite };
}

// ---------- Acciones y esfuerzos (EN 1990) ----------
/** Combinación ELU fundamental 6.10. G y Q en las mismas unidades. */
export function combELU(G, Q, { gG = GAMMA.G, gQ = GAMMA.Q } = {}) {
  return gG * G + gQ * Q;
}

/** Viga biapoyada con carga uniforme q (kN/m), luz L (m). */
export function vigaBiapoyadaUniforme(q, L) {
  return { MEd: (q * L * L) / 8, VEd: (q * L) / 2 };
}

/** Flecha de viga biapoyada con carga uniforme. q en kN/m (= N/mm), L en mm. Devuelve mm. */
export function flechaUniforme(q, L, I) {
  return (5 * q * L ** 4) / (384 * E * I);
}

// ---------- Longitud de pandeo en pórticos (SN008) ----------
/**
 * Factor de distribución η = (Kc + K1) / (Kc + K1 + K11 + K12).
 * pilares: rigideces I/L del pilar y del tramo adyacente; vigas: [{I, L}] con coeficiente
 * 0,5 (no traslacional, curvatura simple) o 1,5 (traslacional, curvatura doble).
 */
export function factorDistribucion(Kc, Kadj, vigas, coefViga) {
  const Kv = vigas.reduce((s, v) => s + (coefViga * v.I) / v.L, 0);
  return (Kc + Kadj) / (Kc + Kadj + Kv);
}

/** Lcr/L según SN008: traslacional = false (fig. 2.1) o true (fig. 2.2). */
export function factorLongitudPandeo(eta1, eta2, traslacional) {
  if (!traslacional) return 0.5 + 0.14 * (eta1 + eta2) + 0.055 * (eta1 + eta2) ** 2;
  return Math.sqrt((1 - 0.2 * (eta1 + eta2) - 0.12 * eta1 * eta2) / (1 - 0.8 * (eta1 + eta2) + 0.6 * eta1 * eta2));
}

// ---------- Pandeo lateral con el ala traccionada arriostrada de forma continua ----------
/**
 * Mcr de una viga biapoyada (apoyos en horquilla) con arriostramiento lateral continuo situado a
 * una distancia a (mm) del centro de esfuerzos cortantes, en el lado traccionado (p. ej. correa con
 * chapa en el ala superior bajo succión). Método energético de Rayleigh-Ritz con serie de senos.
 * forma: "parabolica" (carga uniforme) o "constante". Carga aplicada en el centro de cortante.
 * Devuelve kNm. Contraste: SX021 (LTBeam 27,20 kNm).
 */
export function McrArriostradoTraccion(p, L, a, forma = "parabolica") {
  const N = 9, n = 600, h = L / n;
  const m = forma === "constante" ? () => 1 : (x) => (4 * x * (L - x)) / (L * L);
  const dm = forma === "constante" ? () => 0 : (x) => (4 * (L - 2 * x)) / (L * L);
  const EIa = E * p.Iz * a * a + E * p.Iw, GJ = G * p.It;
  const K = [], B = [];
  for (let i = 0; i < N; i++) { K.push(Array(N).fill(0)); B.push(Array(N).fill(0)); }
  for (let q = 0; q <= n; q++) {
    const x = q * h;
    const w = ((q === 0 || q === n) ? 1 : q % 2 ? 4 : 2) * h / 3;
    const t = [], d1 = [], d2 = [];
    for (let k = 1; k <= N; k++) {
      const c = (k * Math.PI) / L;
      t.push(Math.sin(c * x)); d1.push(c * Math.cos(c * x)); d2.push(-c * c * Math.sin(c * x));
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      K[i][j] += w * (EIa * d2[i] * d2[j] + GJ * d1[i] * d1[j]);
      B[i][j] += w * 2 * a * (m(x) * d1[i] * d1[j] + 0.5 * dm(x) * (t[i] * d1[j] + d1[i] * t[j]));
    }
  }
  const resolver = (A, y) => {
    const M = A.map((r, i) => [...r, y[i]]);
    for (let c = 0; c < N; c++) {
      let pv = c;
      for (let r = c + 1; r < N; r++) if (Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r;
      [M[c], M[pv]] = [M[pv], M[c]];
      for (let r = 0; r < N; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= N; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[N] / r[i]);
  };
  let v = Array(N).fill(0); v[0] = 1; let lam = 0;
  for (let it = 0; it < 100; it++) {
    const y = resolver(K, B.map((r) => r.reduce((s, x, j) => s + x * v[j], 0)));
    lam = y.reduce((s, x, i) => s + x * v[i], 0) / v.reduce((s, x) => s + x * x, 0);
    const nr = Math.hypot(...y); v = y.map((x) => x / nr);
  }
  return 1 / lam / 1e6;
}

/** Rigidez a cortante de la chapa grecada (EN 1993-1-3 §10.1.1(10)) y rigidez mínima (§10.1.1(6)). */
export function rigidezChapa(p, L, { t, hw, s }) {
  const S = (1000 * Math.sqrt(t ** 3) * (50 + 10 * Math.cbrt(L)) * (s / hw)) / 1e3; // kNm/m
  const a1 = (Math.PI ** 2 * E * p.Iw) / (L * L) / 1e9;
  const a2 = (G * p.It) / 1e9;
  const a3 = (Math.PI ** 2 * E * p.Iz * (p.h / 2) ** 2) / (L * L) / 1e9;
  const Smin = (a1 + a2 + a3) * 70 / (p.h / 1000) ** 2;
  return { S, Smin, a1, a2, a3, cumple: S >= Smin };
}

/**
 * C1 para ley de momentos lineal (k = kw = 1), tabla de SN003 interpolada.
 * ψ = 0 → 1,77 está contrastado con SX029; el resto de valores procede de SN003 (revisar con el original).
 */
export function C1Lineal(psi) {
  const T = [[-1, 2.55], [-0.75, 2.57], [-0.5, 2.33], [-0.25, 2.05], [0, 1.77], [0.25, 1.52], [0.5, 1.31], [0.75, 1.14], [1, 1.0]];
  const x = Math.max(-1, Math.min(1, psi));
  for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * (x - T[i - 1][0])) / (T[i][0] - T[i - 1][0]);
  return 1;
}

// ---------- Flexocompresión: interacción §6.3.3 con el Anexo A (método 1) ----------
/**
 * Barra en I/H de clase 1-2 con axil NEd (kN) y momento My,Ed (kNm) en un extremo, ley lineal con
 * relación ψ entre extremos, sin Mz. Longitudes en mm (Lcr,y, Lcr,z = Lcr,LT = Lcr,T).
 */
export function interaccionAnexoA(p, mat, { Lcr_y, Lcr_z, NEd, MyEd, psi = 0 }) {
  const N = NEd * 1e3, M = Math.abs(MyEd) * 1e6;
  const pf = pandeoFlexion(p, mat, Lcr_y, Lcr_z, NEd);
  const Ncry = pf.y.Ncr * 1e3, Ncrz = pf.z.Ncr * 1e3;
  const C1 = C1Lineal(psi);
  const mcr = Mcr(p, Lcr_z, { C1 });
  const kc = 1 / (1.33 - 0.33 * psi);
  const lt = pandeoLateral(p, mat, 1, mcr.Mcr, { metodo: "laminados", kc });
  const muy = (1 - N / Ncry) / (1 - pf.y.chi * N / Ncry);
  const muz = (1 - N / Ncrz) / (1 - pf.z.chi * N / Ncrz);
  const wy = Math.min(p.Wply / p.Wely, 1.5), wz = Math.min(p.Wplz / p.Welz, 1.5);
  const NRk = p.A * mat.fy;
  const npl = N / (NRk / GAMMA.M1);
  const I0 = p.Iy + p.Iz;
  const NcrT = (p.A / I0) * (G * p.It + (Math.PI ** 2 * E * p.Iw) / (Lcr_z * Lcr_z));
  const Mcr0 = Mcr(p, Lcr_z, { C1: 1 }).Mcr;
  const lambda0 = Math.sqrt((p.Wply * mat.fy) / 1e6 / Mcr0);
  const lambda0lim = 0.2 * Math.sqrt(C1) * ((1 - N / Ncrz) * (1 - N / NcrT)) ** 0.25;
  const aLT = Math.max(0, 1 - p.It / p.Iy);
  const epsY = (M / N) * (p.A / p.Wely);
  const Cmy0 = 0.79 + 0.21 * psi + 0.36 * (psi - 0.33) * (N / Ncry);
  const sensibleLT = lambda0 > lambda0lim;
  let Cmy = Cmy0, CmLT = 1;
  if (sensibleLT) {
    const r = Math.sqrt(epsY) * aLT;
    Cmy = Cmy0 + (1 - Cmy0) * (r / (1 + r));
    CmLT = Math.max(1, (Cmy * Cmy * aLT) / Math.sqrt((1 - N / Ncrz) * (1 - N / NcrT)));
  }
  const lmax = Math.max(pf.y.lambda, pf.z.lambda);
  const Cyy = Math.max(p.Wely / p.Wply, 1 + (wy - 1) * ((2 - (1.6 / wy) * Cmy * Cmy * lmax - (1.6 / wy) * Cmy * Cmy * lmax * lmax) * npl));
  const Czy = Math.max(0.6 * Math.sqrt(wy / wz) * (p.Wely / p.Wply), 1 + (wy - 1) * ((2 - (14 * Cmy * Cmy * lmax * lmax) / wy ** 5) * npl));
  const kyy = (Cmy * CmLT * muy) / (1 - N / Ncry) / Cyy;
  const kzy = ((Cmy * CmLT * muz) / (1 - N / Ncry) / Czy) * 0.6 * Math.sqrt(wy / wz);
  const chiLT = sensibleLT ? lt.chiMod : 1;
  const MyRk = p.Wply * mat.fy;
  const ec661 = N / (pf.y.chi * NRk / GAMMA.M1) + (kyy * M) / (chiLT * MyRk / GAMMA.M1);
  const ec662 = N / (pf.z.chi * NRk / GAMMA.M1) + (kzy * M) / (chiLT * MyRk / GAMMA.M1);
  return { pf, C1, Mcr: mcr.Mcr, kc, lt, chiLT, muy, muz, wy, wz, npl, I0, NcrT: NcrT / 1e3, Mcr0, lambda0, lambda0lim, sensibleLT,
    aLT, epsY, Cmy0, Cmy, CmLT, lmax, Cyy, Czy, kyy, kzy, ec661, ec662 };
}

// ---------- Celosías: barras simples y cordones empresillados (§6.4) ----------
/** Pandeo de una barra con inercia I (mm⁴), área A (mm²), longitud de pandeo Lcr (mm). Curva c por defecto (perfiles U). */
export function pandeoBarra(A, I, Lcr, fy, curva = "c") {
  const Ncr = (Math.PI ** 2 * E * I) / Lcr ** 2 / 1000;
  const lambda = Math.sqrt((A * fy) / (Ncr * 1000));
  const { phi, chi } = chiPandeo(lambda, ALFA_CURVA[curva]);
  return { Ncr, lambda, phi, chi, NbRd: (chi * A * fy) / GAMMA.M1 / 1000 };
}

/** μ de la Tabla 6.8 (elementos con presillas). */
export const muPresillas = (lambda) => (lambda <= 75 ? 1 : lambda >= 150 ? 0 : 2 - lambda / 75);

/**
 * Cordón comprimido formado por dos U con presillas (EN 1993-1-1 §6.4.3).
 * ch: perfil U de un cordón; geo: { L_plano, L_fuera, a, h0, l_pres, t_pres } (mm); NEd, MEd1 (kN, kNm).
 */
export function cordonEmpresillado(ch, fy, geo, NEd, MEd1 = 0, curva = "c") {
  const { L_plano, L_fuera, a, h0, l_pres, t_pres } = geo;
  const A = ch.A, Ich = ch.Iz;
  const plano = pandeoBarra(2 * A, 2 * ch.Iy, L_plano, fy, curva);
  const I1 = 0.5 * h0 * h0 * A + 2 * Ich;
  const i0 = Math.sqrt(I1 / (2 * A));
  const lambda = L_fuera / i0;
  const mu = muPresillas(lambda);
  const Ieff = 0.5 * h0 * h0 * A + 2 * mu * Ich;
  const Ncr = (Math.PI ** 2 * E * Ieff) / L_fuera ** 2 / 1000;
  const Sv = (2 * Math.PI ** 2 * E * Ich) / a ** 2 / 1000;
  const e0 = L_fuera / 500;
  const MEd = (NEd * e0 / 1000 + MEd1) / (1 - NEd / Ncr - NEd / Sv);
  const Nch = 0.5 * NEd + (MEd * 1e6 * h0 * A) / (2 * Ieff) / 1000;
  const VEd = (Math.PI * MEd) / (L_fuera / 1000);
  const Mch = (VEd * a) / 4 / 1000;
  const cordon = pandeoBarra(A, Ich, a, fy, curva);
  const Av = 2 * (ch.b - ch.tw - ch.r) * ch.tf;
  const VplRd = (Av * fy) / Math.sqrt(3) / GAMMA.M0 / 1000;
  const MzRd = (ch.Wplz * fy) / GAMMA.M0 / 1e6;
  const n = Nch / cordon.NbRd, Cmz = 0.9;
  const kzz = Math.min(Cmz * (1 + (2 * cordon.lambda - 0.6) * n), Cmz * (1 + 1.4 * n));
  const interaccion = n + (kzz * Mch) / MzRd;
  // Presillas
  const Wpl_p = (t_pres * l_pres ** 2) / 4;
  const Vb = (VEd * a) / h0;
  const Vpl_p = (l_pres * t_pres * fy) / Math.sqrt(3) / GAMMA.M0 / 1000;
  const Mb = (VEd * a) / 2 / 1000;
  const Mpl_p = (Wpl_p * fy) / GAMMA.M0 / 1e6;
  return {
    plano, I1, i0, lambda, mu, Ieff, Ncr, Sv, e0, MEd, Nch, VEd, Mch, cordon, Av, VplRd,
    MzRd, n, Cmz, kzz, interaccion, presilla: { Wpl: Wpl_p, Vb, VplRd: Vpl_p, MEd: Mb, MplRd: Mpl_p },
    NtRd: (2 * A * fy) / GAMMA.M0 / 1000,
  };
}
