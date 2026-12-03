// Acciones: EN 1991-1-3 (nieve) y EN 1991-1-4 (viento). Unidades: m, kN/m², N/m².

export const TERRENO = { // Tabla 4.1: z0 (m), zmin (m)
  "0": { z0: 0.003, zmin: 1 }, I: { z0: 0.01, zmin: 1 }, II: { z0: 0.05, zmin: 2 }, III: { z0: 0.3, zmin: 5 }, IV: { z0: 1.0, zmin: 10 },
};

/** Presión máxima qp(z) en kN/m². §4.2 a §4.5, con c0 = 1 y kI = 1. */
export function presionViento({ vb0, categoria = "II", z, cdir = 1, cseason = 1, rho = 1.25, c0 = 1 }) {
  const { z0, zmin } = TERRENO[categoria];
  const vb = cdir * cseason * vb0;
  const qb = 0.5 * rho * vb * vb; // N/m²
  const kr = 0.19 * (z0 / 0.05) ** 0.07;
  const zc = Math.max(z, zmin);
  const cr = kr * Math.log(zc / z0);
  const Iv = 1 / (c0 * Math.log(zc / z0));
  const vm = cr * c0 * vb;
  const qp = ((1 + 7 * Iv) * 0.5 * rho * vm * vm) / 1000;
  return { z0, zmin, vb, qb, kr, cr, Iv, vm, qp, ce: qp / (qb / 1000) };
}

const interp = (x, xs, ys) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
};

/** Paredes verticales, Tabla 7.1 (cpe,10), zonas D y E. */
export function cpeParedes(h, d) {
  const r = h / d;
  return { r, D: interp(r, [0.25, 1, 5], [0.7, 0.8, 0.8]), E: interp(r, [0.25, 1, 5], [-0.3, -0.5, -0.7]) };
}

/** Cubierta a dos aguas, θ = 0°, Tabla 7.4a (cpe,10), valores de succión. 5° ≤ α ≤ 45°. */
export function cpeCubiertaDosAguas(alfa) {
  const A = [5, 15, 30, 45];
  return {
    F: interp(alfa, A, [-1.7, -0.9, -0.5, 0]), G: interp(alfa, A, [-1.2, -0.8, -0.5, 0]),
    H: interp(alfa, A, [-0.6, -0.3, -0.2, 0]), I: interp(alfa, A, [-0.6, -0.4, -0.4, -0.2]),
    J: interp(alfa, A, [-0.6, -1.0, -0.5, -0.3]),
  };
}

/** Coeficiente de forma μ1, Tabla 5.2. */
export function mu1(alfa) {
  if (alfa <= 30) return 0.8;
  if (alfa < 60) return (0.8 * (60 - alfa)) / 30;
  return 0;
}

/** Nieve en el suelo, Anexo C, región Centro-Oeste de Europa (como en SX016). */
export function skAnexoC(zona, A) {
  return (0.264 * zona - 0.002) * (1 + (A / 256) ** 2);
}
