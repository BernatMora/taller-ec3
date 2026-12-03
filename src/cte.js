// Acciones según el CTE DB SE-AE (naves agroindustriales).
// Fuente de los ejercicios: "Estructuras de acero. Problemas" y "Formulario 09"
// de la Cátedra de Ingeniería Rural (UCLM, Ciudad Real).

/** Presión dinámica qb (kN/m²) por zona eólica, Anejo D.1. */
export const QB = { A: 0.42, B: 0.45, C: 0.52 };

/** Tabla D.2: parámetros del entorno. */
export const ASPEREZA = {
  I: { k: 0.15, L: 0.003, Z: 1.0, txt: "Borde del mar o de un lago" },
  II: { k: 0.17, L: 0.01, Z: 1.0, txt: "Terreno rural llano sin obstáculos" },
  III: { k: 0.19, L: 0.05, Z: 2.0, txt: "Zona rural accidentada o llana con algunos obstáculos" },
  IV: { k: 0.22, L: 0.3, Z: 5.0, txt: "Zona urbana, industrial o forestal" },
  V: { k: 0.24, L: 1.0, Z: 10.0, txt: "Centro de grandes ciudades" },
};

/** Coeficiente de exposición, Anejo D.2: Ce = F·(F + 7k), F = k·ln(máx(z, Z)/L). */
export function coefExposicion(z, grado) {
  const { k, L, Z } = ASPEREZA[grado];
  const F = k * Math.log(Math.max(z, Z) / L);
  return { F, Ce: F * (F + 7 * k), k, L, Z };
}

// Tabla D.4 a) Cubierta a dos aguas, viento lateral (-45° ≤ θ ≤ 45°). Zonas F G H I J.
// Para cada pendiente: [cpe,10 caso 1 (succión), cpe,10 caso 2 (presión), cpe,1 caso 1, cpe,1 caso 2].
const D4A = {
  5: [[-1.7, -1.2, -0.6, 0.2, 0.2], [0, 0, 0, -0.6, -0.6], [-2.5, -2.0, -1.2, 0.2, 0.2], [0, 0, 0, -0.6, -0.6]],
  15: [[-0.9, -0.8, -0.3, -0.4, -1.0], [0.2, 0.2, 0.2, 0, 0], [-2.0, -1.5, -0.3, -0.4, -1.5], [0.2, 0.2, 0.2, 0, 0]],
  30: [[-0.5, -0.5, -0.2, -0.4, -0.5], [0.7, 0.7, 0.4, 0, 0], [-1.5, -1.5, -0.2, -0.4, -0.5], [0.7, 0.7, 0.4, 0, 0]],
  45: [[0, 0, 0, -0.2, -0.3], [0.7, 0.7, 0.6, 0, 0], [0, 0, 0, -0.2, -0.3], [0.7, 0.7, 0.6, 0, 0]],
  60: [[0.7, 0.7, 0.7, -0.2, -0.3], [0.7, 0.7, 0.7, -0.2, -0.3], [0.7, 0.7, 0.7, -0.2, -0.3], [0.7, 0.7, 0.7, -0.2, -0.3]],
  75: [[0.8, 0.8, 0.8, -0.2, -0.3], [0.8, 0.8, 0.8, -0.2, -0.3], [0.8, 0.8, 0.8, -0.2, -0.3], [0.8, 0.8, 0.8, -0.2, -0.3]],
};
// Tabla D.4 b) Cubierta a dos aguas, viento longitudinal (45° ≤ θ ≤ 135°). Zonas F G H I: [cpe,10, cpe,1].
const D4B = {
  5: [[-1.6, -1.3, -0.7, -0.6], [-2.2, -2.0, -1.2, -0.6]],
  15: [[-1.3, -1.3, -0.6, -0.5], [-2.0, -2.0, -1.2, -0.5]],
  30: [[-1.1, -1.4, -0.8, -0.5], [-1.5, -2.0, -1.2, -0.5]],
  45: [[-1.1, -1.4, -0.9, -0.5], [-1.5, -2.0, -1.2, -0.5]],
  60: [[-1.1, -1.2, -0.8, -0.5], [-1.5, -2.0, -1.0, -0.5]],
  75: [[-1.1, -1.2, -0.8, -0.5], [-1.5, -2.0, -1.0, -0.5]],
};
const ZA = ["F", "G", "H", "I", "J"], ZB = ["F", "G", "H", "I"];

/** cpe para un área A: A ≥ 10 → cpe,10 ; A ≤ 1 → cpe,1 ; intermedio cpe,1 + (cpe,10 − cpe,1)·log10 A. */
export const cpeArea = (c10, c1, A) => (A >= 10 ? c10 : A <= 1 ? c1 : c1 + (c10 - c1) * Math.log10(A));

function interpPendiente(tabla, alfa, f) {
  const ps = Object.keys(tabla).map(Number);
  const a = Math.min(Math.max(alfa, ps[0]), ps[ps.length - 1]);
  let i = 0; while (i < ps.length - 2 && a > ps[i + 1]) i++;
  const p0 = ps[i], p1 = ps[i + 1], t = (a - p0) / (p1 - p0);
  const v0 = f(tabla[p0]), v1 = f(tabla[p1]);
  return { valor: v0 + (v1 - v0) * t, p0, p1, v0, v1 };
}

/** cpe de una zona en cubierta a dos aguas. caso: "presion" | "succion" (viento lateral) o "longitudinal". */
export function cpeCubierta(alfa, zona, A, caso) {
  if (caso === "longitudinal") {
    const j = ZB.indexOf(zona);
    return interpPendiente(D4B, alfa, (r) => cpeArea(r[0][j], r[1][j], A));
  }
  const j = ZA.indexOf(zona), c = caso === "succion" ? 0 : 1;
  return interpPendiente(D4A, alfa, (r) => cpeArea(r[c][j], r[c + 2][j], A));
}

/** Tabla 3.5 (extremos): cpi con todos los huecos a barlovento (presión) o a sotavento (succión), según h/d. */
export function cpiExtremos(hd) {
  const t = Math.min(Math.max((hd - 1) / 3, 0), 1);
  return { presion: 0.7 - 0.2 * t, succion: -0.5 + 0.2 * t };
}

/**
 * Viento sobre la cubierta de una nave a dos aguas (CTE DB SE-AE, Anejo D).
 * d: luz (m), b: longitud (m), hp: altura de pilares (m), alfa (°), zona A/B/C, grado I-V.
 * Signo: positivo = presión hacia la cubierta. qe = qb·(Ce·cpe − Cei·cpi).
 */
export function vientoCubiertaCTE({ d, b, hp, alfa, zona, grado }) {
  const qb = QB[zona];
  const h = hp + (d / 2) * Math.tan((alfa * Math.PI) / 180);
  const ex = coefExposicion(h, grado);
  const zi = (2 / 3) * hp, exi = coefExposicion(zi, grado);
  const cpi = cpiExtremos(h / d);
  // Viento transversal (θ = 0°)
  const e1 = Math.min(b, 2 * h);
  const AT = { F: (e1 / 10) * (e1 / 4), G: (b - e1 / 2) * (e1 / 10), H: (d / 2 - e1 / 10) * b, J: (e1 / 10) * b, I: (d / 2 - e1 / 10) * b };
  // Viento longitudinal (θ = 90°): ancho b' = d, fondo d' = b
  const e2 = Math.min(d, 2 * h);
  const AL = { F: (e2 / 4) * (e2 / 10), G: (d / 2 - e2 / 4) * (e2 / 10), H: (e2 / 2 - e2 / 10) * (d / 2), I: (b - e2 / 2) * (d / 2) };
  const V1 = {}, V2 = {}, V3 = {};
  for (const z of ZA) { V1[z] = cpeCubierta(alfa, z, AT[z], "presion").valor; V2[z] = cpeCubierta(alfa, z, AT[z], "succion").valor; }
  for (const z of ZB) V3[z] = cpeCubierta(alfa, z, AL[z], "longitudinal").valor;
  const qee = (c) => qb * ex.Ce * c;
  const qeiS = -qb * exi.Ce * cpi.succion; // succión interior: empuja hacia la cubierta (+)
  const qeiP = -qb * exi.Ce * cpi.presion; // presión interior: empuja hacia fuera (−)
  const neto = (c) => ({ conSuccionInt: qee(c) + qeiS, conPresionInt: qee(c) + qeiP });
  // Valores "no máximos" (zonas G, J en V1-V2 y H en V3) como en el ejemplo
  const presMax = Math.max(neto(V1.G).conSuccionInt, neto(V1.J).conSuccionInt, neto(V1.H).conSuccionInt, neto(V1.I).conSuccionInt);
  const succMax = Math.min(neto(V2.G).conPresionInt, neto(V2.J).conPresionInt, neto(V2.H).conPresionInt, neto(V2.I).conPresionInt, neto(V3.H).conPresionInt);
  const succAbs = Math.min(neto(V2.F).conPresionInt, neto(V3.F).conPresionInt, succMax);
  return { qb, h, ex, zi, exi, cpi, e1, AT, e2, AL, V1, V2, V3, qeiS, qeiP, neto, presMax, succMax, succAbs };
}

// ---------- Correas (Formulario 09, Anejo 13; Argüelles 2000) ----------
/** k1, k2 (n tirantillas: 1, 2, 3), k3 y k4 según el número de vanos (1, 2, 3 o más). */
export function coefCorrea(vanos, n) {
  const v = Math.min(Math.max(Math.round(vanos), 1), 3) - 1, t = Math.min(Math.max(Math.round(n), 1), 3) - 1;
  const k1 = [0.125, 0.125, 0.105][v];
  const k2 = [[0.125, 0.125, 0.105], [0.125, 0.072, 0.077], [0.025, 0.086, 0.086]][t][v];
  const k3 = [0.62, 0.248, 0.31][v];
  const k4 = [0.5, 1.25, 1.1][v];
  const kv = [0.5, 0.625, 0.6][v]; // cortante máximo / (q·l)
  return { k1, k2, k3, k4, kv };
}

/** Coeficientes de simultaneidad (CTE DB SE Tabla 4.2). */
export const PSI = { viento: [0.6, 0.5, 0], nieve: [0.5, 0.2, 0], mantenimiento: [0, 0, 0] };

// ---------- Paramentos verticales (Tabla D.1) ----------
// Filas por área: [A, B, C, D(h/d=5), D(1), D(≤0,25), E(5), E(1), E(≤0,25)]
const D1 = [
  [10, [-1.2, -0.8, -0.5, 0.8, 0.8, 0.7, -0.7, -0.5, -0.3]],
  [5, [-1.3, -0.9, -0.5, 0.9, 0.9, 0.8, -0.7, -0.5, -0.3]],
  [2, [-1.3, -1.0, -0.5, 0.9, 0.9, 0.7, -0.7, -0.5, -0.3]],
  [1, [-1.4, -1.1, -0.5, 1.0, 1.0, 1.0, -0.7, -0.5, -0.3]],
];
const lerp = (x, x0, x1, y0, y1) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
function filaD1(A) {
  if (A >= 10) return D1[0][1];
  if (A <= 1) return D1[3][1];
  for (let i = 0; i < 3; i++) {
    const [a0, r0] = D1[i], [a1, r1] = D1[i + 1];
    if (A <= a0 && A >= a1) return r0.map((v, j) => lerp(A, a0, a1, v, r1[j]));
  }
}
/** cpe en paramentos verticales: zona A-E, área A (m²), esbeltez h/d. Interpolación lineal en A y en h/d. */
export function cpeParamento(zona, A, hd) {
  const f = filaD1(A);
  const porHd = (v5, v1, v025) => (hd >= 5 ? v5 : hd >= 1 ? lerp(hd, 1, 5, v1, v5) : hd <= 0.25 ? v025 : lerp(hd, 0.25, 1, v025, v1));
  return { A: f[0], B: f[1], C: f[2], D: porHd(f[3], f[4], f[5]), E: porHd(f[6], f[7], f[8]) }[zona];
}

/**
 * Viento en los pilares laterales de una nave a dos aguas y esfuerzos en la base
 * (pilares empotrados, dintel de rigidez infinita). Sp: separación entre pórticos (m).
 */
export function vientoPilaresCTE({ d, b, hp, alfa, zona, grado, Sp }) {
  const cub = vientoCubiertaCTE({ d, b, hp, alfa, zona, grado });
  const qb = cub.qb, ex = coefExposicion(hp, grado);
  const hd = cub.h / d;
  const cD = cpeParamento("D", 10, hd), cE = cpeParamento("E", 10, hd), cB = cpeParamento("B", 10, cub.h / b);
  const qe = (c) => qb * ex.Ce * c;
  const iS = cub.qeiS, iP = cub.qeiP;
  // Signo en pilares: + = hacia el interior en el frontal; en el dorsal, + = hacia el exterior (empuja en el sentido del viento)
  const combos = [
    { n: 1, txt: "V1 con succión interior", Vpf: qe(cD) + iS, Vpd: qe(cE) + iS, Vcf: cub.neto(cub.V1.G).conSuccionInt, Vcd: cub.neto(cub.V1.J).conSuccionInt },
    { n: 3, txt: "V1 con presión interior", Vpf: qe(cD) + iP, Vpd: qe(cE) + iP, Vcf: cub.neto(cub.V2.G).conPresionInt, Vcd: cub.neto(cub.V2.J).conPresionInt },
    { n: 4, txt: "V3 con presión interior", Vpf: qe(cB) + iP, Vpd: qe(cB) + iP, Vcf: cub.neto(cub.V3.H).conPresionInt, Vcd: cub.neto(cub.V3.H).conPresionInt },
  ];
  const a = (alfa * Math.PI) / 180, f = d / 2 / Math.cos(a);
  for (const c of combos) {
    const pf = 1.5 * c.Vpf, pd = 1.5 * c.Vpd, cf = 1.5 * c.Vcf, cd = 1.5 * c.Vcd;
    c.X = ((3 * Sp * hp) / 16) * (pf + pd);
    c.C = (cf - cd) * Sp * f * Math.sin(a);
    c.Mf = ((Sp * hp) / 16 * (5 * pf - 3 * pd) + c.C / 2) * hp;
    c.Vf = pf * Sp * hp + c.C / 2 - c.X;
    c.Md = ((Sp * hp) / 16 * (3 * pf - 5 * pd) + c.C / 2) * hp;
    c.Vd = -pd * Sp * hp + c.C / 2 + c.X;
  }
  const pes = combos.reduce((x, c) => (Math.max(Math.abs(c.Mf), Math.abs(c.Md)) > Math.max(Math.abs(x.Mf), Math.abs(x.Md)) ? c : x));
  return { cub, qb, ex, hd, cD, cE, cB, iS, iP, combos, pes, f };
}
