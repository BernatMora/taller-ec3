// Catálogo de perfiles laminados en I/H (IPE, HEA, HEB).
// Solo se guardan las dimensiones nominales (mm): h, b, tw, tf, r.
// Las propiedades se calculan con las fórmulas de catálogo (incluyen los acuerdos),
// y se comprueban en los tests contra los valores de los ejemplos SX.

const IPE = {
  80: [80, 46, 3.8, 5.2, 5], 100: [100, 55, 4.1, 5.7, 7], 120: [120, 64, 4.4, 6.3, 7],
  140: [140, 73, 4.7, 6.9, 7], 160: [160, 82, 5.0, 7.4, 9], 180: [180, 91, 5.3, 8.0, 9],
  200: [200, 100, 5.6, 8.5, 12], 220: [220, 110, 5.9, 9.2, 12], 240: [240, 120, 6.2, 9.8, 15],
  270: [270, 135, 6.6, 10.2, 15], 300: [300, 150, 7.1, 10.7, 15], 330: [330, 160, 7.5, 11.5, 18],
  360: [360, 170, 8.0, 12.7, 18], 400: [400, 180, 8.6, 13.5, 21], 450: [450, 190, 9.4, 14.6, 21],
  500: [500, 200, 10.2, 16.0, 21], 550: [550, 210, 11.1, 17.2, 24], 600: [600, 220, 12.0, 19.0, 24],
};
const HEA = {
  100: [96, 100, 5, 8, 12], 120: [114, 120, 5, 8, 12], 140: [133, 140, 5.5, 8.5, 12],
  160: [152, 160, 6, 9, 15], 180: [171, 180, 6, 9.5, 15], 200: [190, 200, 6.5, 10, 18],
  220: [210, 220, 7, 11, 18], 240: [230, 240, 7.5, 12, 21], 260: [250, 260, 7.5, 12.5, 24],
  280: [270, 280, 8, 13, 24], 300: [290, 300, 8.5, 14, 27], 320: [310, 300, 9, 15.5, 27],
  340: [330, 300, 9.5, 16.5, 27], 360: [350, 300, 10, 17.5, 27], 400: [390, 300, 11, 19, 27],
  450: [440, 300, 11.5, 21, 27], 500: [490, 300, 12, 23, 27], 550: [540, 300, 12.5, 24, 27],
  600: [590, 300, 13, 25, 27],
};
const HEB = {
  100: [100, 100, 6, 10, 12], 120: [120, 120, 6.5, 11, 12], 140: [140, 140, 7, 12, 12],
  160: [160, 160, 8, 13, 15], 180: [180, 180, 8.5, 14, 15], 200: [200, 200, 9, 15, 18],
  220: [220, 220, 9.5, 16, 18], 240: [240, 240, 10, 17, 21], 260: [260, 260, 10, 17.5, 24],
  280: [280, 280, 10.5, 18, 24], 300: [300, 300, 11, 19, 27], 320: [320, 300, 11.5, 20.5, 27],
  340: [340, 300, 12, 21.5, 27], 360: [360, 300, 12.5, 22.5, 27], 400: [400, 300, 13.5, 24, 27],
  450: [450, 300, 14, 26, 27], 500: [500, 300, 14.5, 28, 27], 550: [550, 300, 15, 29, 27],
  600: [600, 300, 15.5, 30, 27],
};

// IPE A (alas más delgadas, mismo ancho que el IPE)
const IPEA = {
  300: [297, 150, 6.1, 9.2, 15], 330: [327, 160, 6.5, 10.0, 18], 360: [357.6, 170, 6.6, 11.5, 18], 400: [397, 180, 7.0, 12.0, 21],
  450: [447, 190, 7.6, 13.1, 21], 500: [497, 200, 8.4, 14.5, 21], 550: [547, 210, 9.0, 15.7, 24], 600: [597, 220, 9.8, 17.5, 24],
};
const SERIES = { IPE, IPEA, HEA, HEB };

/** Propiedades de una sección en I con acuerdos. Unidades: mm, mm², mm⁴, mm³, mm⁶. */
export function propiedadesI(h, b, tw, tf, r) {
  const pi = Math.PI;
  const hi = h - 2 * tf;
  const A = 2 * b * tf + hi * tw + (4 - pi) * r * r;
  const Iy = (b * h ** 3 - (b - tw) * hi ** 3) / 12 + 0.03 * r ** 4 + 0.2146 * r * r * (hi - 0.4468 * r) ** 2;
  const Iz = (2 * tf * b ** 3 + hi * tw ** 3) / 12 + 0.03 * r ** 4 + 0.2146 * r * r * (tw + 0.4468 * r) ** 2;
  const Wply = (tw * h * h) / 4 + (b - tw) * (h - tf) * tf + ((4 - pi) / 2) * r * r * hi + ((3 * pi - 10) / 3) * r ** 3;
  const Wplz = (b * b * tf) / 2 + (hi * tw * tw) / 4 + r ** 3 * (10 / 3 - pi) + (2 - pi / 2) * tw * r * r;
  const alfa = ((r + tw / 2) ** 2 + (r + tf) ** 2 - r * r) / (2 * r + tf);
  const It = (2 / 3) * (b - 0.63 * tf) * tf ** 3 + (1 / 3) * hi * tw ** 3 + 2 * (tw / tf) * (0.145 + 0.1 * r / tf) * alfa ** 4;
  const Iw = ((tf * b ** 3) / 24) * (h - tf) ** 2;
  const hw = h - 2 * tf;
  const Avz = Math.max(A - 2 * b * tf + (tw + 2 * r) * tf, 1.0 * hw * tw);
  return {
    h, b, tw, tf, r, hw, d: h - 2 * tf - 2 * r,
    A, Iy, Iz, It, Iw,
    Wely: (2 * Iy) / h, Welz: (2 * Iz) / b, Wply, Wplz,
    iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A),
    Avz,
    masa: (A * 7850) / 1e6, // kg/m
  };
}

/** Devuelve el perfil por nombre, por ejemplo "IPE 400", "HEB 300", "HE 260 A". */
export function perfil(nombre) {
  const n = nombre.toUpperCase().replace(/\s+/g, " ").trim();
  let m = n.match(/^(IPEA|IPE|HEA|HEB)\s?(\d+)$/) || n.match(/^(IPE) ?A ?(\d+)$/) || n.match(/^HE\s?(\d+)\s?([AB])$/);
  if (!m) throw new Error(`Perfil no reconocido: ${nombre}`);
  let serie, tam;
  if (["IPE", "IPEA", "HEA", "HEB"].includes(m[1])) { serie = m[1] === "IPE" && /^IPE ?A/.test(n) ? "IPEA" : m[1]; tam = m[2]; }
  else { serie = "HE" + m[2]; tam = m[1]; }
  const dims = SERIES[serie]?.[tam];
  if (!dims) throw new Error(`Perfil no está en el catálogo: ${nombre}`);
  return { nombre: `${serie} ${tam}`, serie, tipo: "I", laminado: true, ...propiedadesI(...dims) };
}

export function listaPerfiles() {
  return Object.entries(SERIES).flatMap(([s, tabla]) => Object.keys(tabla).map((t) => `${s} ${t}`));
}

// ---------- Perfiles en U de alas paralelas (UPE) ----------
// h, b, tw, tf, r (mm). Las propiedades se integran numéricamente (incluyen los acuerdos interiores).
const UPE = {
  80: [80, 50, 4.0, 7.0, 10], 100: [100, 55, 4.5, 7.5, 10], 120: [120, 60, 5.0, 8.0, 12],
  140: [140, 65, 5.0, 9.0, 12], 160: [160, 70, 5.5, 9.5, 12], 180: [180, 75, 5.5, 10.5, 12],
  200: [200, 80, 6.0, 11.0, 13], 220: [220, 85, 6.5, 12.0, 13], 240: [240, 90, 7.0, 12.5, 15],
  270: [270, 95, 7.5, 13.5, 15], 300: [300, 100, 9.5, 15.0, 15],
};

/** Propiedades de una U de alas paralelas. Eje y: paralelo a las alas (fuerte). Eje z: paralelo al alma.
 *  ys es la distancia del centro de gravedad a la cara exterior del alma. */
export function propiedadesU(h, b, tw, tf, r) {
  const dx = 0.1, dy = 0.1, nx = Math.round(b / dx), ny = Math.round(h / 2 / dy);
  const solido = (x, y) => x < tw || y < tf ||
    (x < tw + r && y < tf + r && (x - tw - r) ** 2 + (y - tf - r) ** 2 > r * r);
  const col = new Float64Array(nx); // área por franja vertical (media sección inferior)
  let A2 = 0, Sy = 0, Iy2 = 0;
  for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * dx;
    for (let j = 0; j < ny; j++) {
      const y = (j + 0.5) * dy;
      if (solido(x, y)) {
        const dA = dx * dy; col[i] += dA; A2 += dA;
        const z = h / 2 - y; Iy2 += z * z * dA; Sy += z * dA;
      }
    }
  }
  const A = 2 * A2, Iy = 2 * Iy2, Wply = 2 * Sy;
  let Sx = 0; for (let i = 0; i < nx; i++) Sx += 2 * col[i] * (i + 0.5) * dx;
  const ys = Sx / A;
  let Iz = 0; for (let i = 0; i < nx; i++) Iz += 2 * col[i] * ((i + 0.5) * dx - ys) ** 2;
  let acc = 0, xp = 0;
  for (let i = 0; i < nx; i++) { acc += 2 * col[i]; if (acc >= A / 2) { xp = (i + 1) * dx - (acc - A / 2) / (2 * col[i] / dx); break; } }
  let Wplz = 0; for (let i = 0; i < nx; i++) Wplz += 2 * col[i] * Math.abs((i + 0.5) * dx - xp);
  return {
    h, b, tw, tf, r, A, Iy, Iz, ys, Wely: (2 * Iy) / h, Welz: Iz / Math.max(ys, b - ys), Wply, Wplz,
    iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A), masa: (A * 7850) / 1e6,
  };
}

const cacheU = {};
/** Perfil en U por nombre, por ejemplo "UPE 160". */
export function perfilU(nombre) {
  const m = nombre.toUpperCase().replace(/\s+/g, "").match(/^UPE(\d+)$/);
  const dims = m && UPE[m[1]];
  if (!dims) throw new Error(`Perfil U no reconocido: ${nombre}`);
  return (cacheU[m[1]] ??= { nombre: `UPE ${m[1]}`, serie: "UPE", tipo: "U", laminado: true, ...propiedadesU(...dims) });
}

export const listaPerfilesU = () => Object.keys(UPE).map((t) => `UPE ${t}`);
