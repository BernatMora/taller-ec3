// Perfiles conformados en frío: sección eficaz de una C con reborde (EN 1993-1-3 §5.5)
// Basado en SX022 (flexión) y SX023 (compresión). Unidades: mm, N.

export function rhoInterno(lp, psi = 1) {
  if (lp <= 0.5 + Math.sqrt(0.085 - 0.055 * psi)) return 1; // EN 1993-1-5 §4.4(2)
  return Math.min(1, (lp - 0.055 * (3 + psi)) / lp ** 2);
}
export function rhoVoladizo(lp) {
  if (lp <= 0.748) return 1;
  return Math.min(1, (lp - 0.188) / lp ** 2);
}
export const lambdaP = (bp, t, eps, ks) => bp / t / (28.4 * eps * Math.sqrt(ks));
export function ksReborde(cb) {
  if (cb <= 0.35) return 0.5;
  return 0.5 + 0.83 * Math.cbrt((cb - 0.35) ** 2);
}
export function chiD(ld) {
  if (ld <= 0.65) return 1;
  if (ld < 1.38) return 1.47 - 0.723 * ld;
  return 0.66 / ld;
}
export const ksAlmaFlexion = (psi) => 7.81 - 6.29 * psi + 9.78 * psi ** 2; // 0 > ψ > −1

// Rigidizador de borde (ala + reborde) con ancho eficaz be2 junto al reborde
function rigidizador(bp, cp, t, eps, lpRed) {
  // lpRed: factor √χd que reduce las esbelteces (iteración)
  const ks = ksReborde(cp / bp);
  const lb = lambdaP(bp, t, eps, 4), lc = lambdaP(cp, t, eps, ks);
  const rho = rhoInterno(lb * lpRed), rhoc = rhoVoladizo(lc * lpRed);
  const beff = rho * bp, be = beff / 2, ceff = rhoc * cp;
  const As = t * (be + ceff);
  const b1 = bp - (be * t * be / 2) / ((be + ceff) * t);
  const zc = ceff ** 2 / (2 * (be + ceff)); // centro del rigidizador desde el ala
  const Is = be * t ** 3 / 12 + ceff ** 3 * t / 12 + be * t * zc ** 2 + ceff * t * (ceff / 2 - zc) ** 2;
  return { ks, lb, lc, rho, rhoc, beff, be, ceff, As, b1, Is };
}

const Kresorte = (E, nu, t, ba, bb, hp, kf) =>
  (E * t ** 3) / (4 * (1 - nu ** 2)) / (ba ** 2 * hp + ba ** 3 + 0.5 * ba * bb * hp * kf);

export function geometriaC({ h, b1, b2, c, t, tnom = t }) {
  const hp = h - tnom, bp1 = b1 - tnom, bp2 = b2 - tnom, cp = c - tnom / 2;
  const Abr = t * (2 * cp + bp1 + bp2 + hp);
  const zb1 = (cp * (hp - cp / 2) + bp2 * hp + hp ** 2 / 2 + cp ** 2 / 2) * t / Abr;
  return { hp, bp1, bp2, cp, Abr, zb1 };
}

// Flexión alrededor de y con el ala 1 (b1) comprimida — SX022
export function seccionCFlexion(d) {
  const { t, fyb, E = 210000, nu = 0.3 } = d;
  const g = geometriaC(d);
  const eps = Math.sqrt(235 / fyb);
  const ini = rigidizador(g.bp1, g.cp, t, eps, 1);
  const paso = (r) => {
    const K = Kresorte(E, nu, t, r.b1, 0, g.hp, 0);
    const scr = 2 * Math.sqrt(K * E * r.Is) / r.As;
    const ld = Math.sqrt(fyb / scr);
    return { K, scr, ld, chi: chiD(ld) };
  };
  const p1 = paso(ini);
  let chi = p1.chi, r = ini, it = 0, p = p1;
  for (; it < 50; it++) {
    r = rigidizador(g.bp1, g.cp, t, eps, Math.sqrt(chi));
    p = paso(r);
    if (Math.abs(p.chi - chi) < 1e-4) { chi = p.chi; break; }
    chi = p.chi;
  }
  const be1 = ini.be, be2 = r.be, ceff = r.ceff;
  const { hp, bp2, cp } = g;
  const hc = (cp * (hp - cp / 2) + bp2 * hp + hp ** 2 / 2 + ceff ** 2 * chi / 2) /
    (cp + bp2 + hp + be1 + (be2 + ceff) * chi);
  const psi = (hc - hp) / hc;
  const ksw = ksAlmaFlexion(psi);
  const lh = lambdaP(hp, t, eps, ksw);
  const rhow = rhoInterno(lh, psi);
  const heff = rhow * hc, he1 = 0.4 * heff, he2 = 0.6 * heff;
  const h1 = he1, h2 = hp - (hc - he2);
  const Aeff = t * (cp + bp2 + h1 + h2 + be1 + (be2 + ceff) * chi);
  const zc = t * (cp * (hp - cp / 2) + bp2 * hp + h2 * (hp - h2 / 2) + h1 ** 2 / 2 + ceff ** 2 * chi / 2) / Aeff;
  const zt = hp - zc, tr = chi * t;
  const Ieff = cp ** 3 * t / 12 + bp2 * t ** 3 / 12 + h1 ** 3 * t / 12 + h2 ** 3 * t / 12 +
    be1 * t ** 3 / 12 + be2 * tr ** 3 / 12 + ceff ** 3 * tr / 12 +
    cp * t * (zt - cp / 2) ** 2 + bp2 * t * zt ** 2 + h2 * t * (zt - h2 / 2) ** 2 +
    h1 * t * (zc - h1 / 2) ** 2 + be1 * t * zc ** 2 + be2 * tr * zc ** 2 + ceff * tr * (zc - ceff / 2) ** 2;
  const Wc = Ieff / zc, Wt = Ieff / zt, Weff = Math.min(Wc, Wt);
  return {
    ...g, eps, ini, p1, iter: it + 1, chi, be1, be2, ceff, tred: tr, hc, psi, ksw, lh, rhow,
    heff, he1, he2, h1, h2, Aeff, zc, zt, Ieff, Wc, Wt, Weff, McRd: Weff * fyb / 1e6,
  };
}

// Compresión centrada — SX023 (las dos alas con rigidizador, kf = As2/As1)
export function seccionCCompresion(d) {
  const { t, fyb, E = 210000, nu = 0.3 } = d;
  const g = geometriaC(d);
  const eps = Math.sqrt(235 / fyb);
  const ini1 = rigidizador(g.bp1, g.cp, t, eps, 1), ini2 = rigidizador(g.bp2, g.cp, t, eps, 1);
  const paso = (r1, r2) => {
    const K1 = Kresorte(E, nu, t, r1.b1, r2.b1, g.hp, r2.As / r1.As);
    const K2 = Kresorte(E, nu, t, r2.b1, r1.b1, g.hp, r1.As / r2.As);
    const s1 = 2 * Math.sqrt(K1 * E * r1.Is) / r1.As, s2 = 2 * Math.sqrt(K2 * E * r2.Is) / r2.As;
    const l1 = Math.sqrt(fyb / s1), l2 = Math.sqrt(fyb / s2);
    return { K1, K2, s1, s2, l1, l2, chi1: chiD(l1), chi2: chiD(l2), kf: r2.As / r1.As };
  };
  const p1 = paso(ini1, ini2);
  let c1 = p1.chi1, c2 = p1.chi2, r1 = ini1, r2 = ini2, p = p1, it = 0;
  for (; it < 50; it++) {
    r1 = rigidizador(g.bp1, g.cp, t, eps, Math.sqrt(c1));
    r2 = rigidizador(g.bp2, g.cp, t, eps, Math.sqrt(c2));
    p = paso(r1, r2);
    const dc = Math.max(Math.abs(p.chi1 - c1), Math.abs(p.chi2 - c2));
    c1 = p.chi1; c2 = p.chi2;
    if (dc < 1e-4) break;
  }
  const lh = lambdaP(g.hp, t, eps, 4), rhow = rhoInterno(lh, 1);
  const heff = rhow * g.hp, he = heff / 2;
  const be11 = ini1.be, be21 = ini2.be;
  const Aeff = t * (be11 + be21 + 2 * he + (r1.be + r1.ceff) * c1 + (r2.be + r2.ceff) * c2);
  const { hp } = g;
  const zG1 = t * (r2.ceff * c2 * (hp - r2.ceff / 2) + hp * (r2.be * c2 + be21) + he * (hp - he / 2) +
    he ** 2 / 2 + r1.ceff ** 2 * c1 / 2) / Aeff;
  // Posición del eje z-z (desde la línea media del alma)
  const mom = (bp, be1, r, c) => be1 * be1 / 2 + (r.be * (bp - r.be / 2) + r.ceff * bp) * c;
  const ycEff = t * (mom(g.bp1, be11, r1, c1) + mom(g.bp2, be21, r2, c2)) / Aeff;
  const yc = t * (g.bp1 ** 2 / 2 + g.bp2 ** 2 / 2 + g.cp * (g.bp1 + g.bp2)) / g.Abr;
  return {
    ...g, eps, ini1, ini2, p1, ycEff, yc, eNz: ycEff - yc, iter: it + 1, chi1: c1, chi2: c2, r1, r2,
    tred1: c1 * t, tred2: c2 * t, lh, rhow, heff, he, Aeff, zG1, zG2: hp - zG1, NcRd: Aeff * fyb / 1e3,
  };
}

// Inercia bruta (línea media) respecto a y — ala 1 arriba (z = 0), reborde hacia abajo
export function inerciaBrutaC(d) {
  const g = geometriaC(d), { t } = d, { hp, bp1, bp2, cp, zb1 } = g;
  const el = [ // [longitud, z centro, vertical?]
    [bp1, 0, false], [bp2, hp, false], [hp, hp / 2, true], [cp, cp / 2, true], [cp, hp - cp / 2, true],
  ];
  let I = 0;
  for (const [L, z, v] of el) I += (v ? L ** 3 * t : L * t ** 3) / 12 + L * t * (z - zb1) ** 2;
  return { ...g, Igr: I, Wgr: I / zb1 };
}

// Límite elástico medio por conformado (EN 1993-1-3 §3.2.2)
export function fyMedio({ fyb, fu, t, Ag, k = 7, n = 4 }) {
  const fya0 = fyb + (fu - fyb) * k * n * t ** 2 / Ag;
  const tope = (fu + fyb) / 2;
  return { fya0, tope, fya: Math.min(fya0, tope) };
}

// Vigueta biapoyada (SX026): ELU flexión, cortante, carga local en apoyo; ELS con I ficticia
export function viguetaC(d, { L, qG, qQ, ss, gG = 1.35, gQ = 1.5, gM0 = 1, gM1 = 1 }) {
  const { t, tnom = t, r, h, fyb, E = 210000 } = d;
  const s = seccionCFlexion(d), b = inerciaBrutaC(d);
  const qd = gG * qG + gQ * qQ, MEd = qd * L ** 2 / 8, VEd = qd * L / 2;
  const McRd = s.Weff * fyb / gM0 / 1e6;
  const hw = h - tnom;
  const VplRd = hw * t * fyb / Math.sqrt(3) / gM0 / 1e3; // SX026 usa fyb/√3 implícito en 78,42
  const lw = 0.346 * hw / t * Math.sqrt(fyb / E);
  const fbv = lw <= 0.83 ? 0.58 * fyb : 0.48 * fyb / lw;
  const VbRd = hw * t * fbv / gM0 / 1e3;
  const VcRd = Math.min(VplRd, VbRd);
  const k = fyb / 228, k1 = 1.33 - 0.33 * k, k2 = Math.min(1, Math.max(0.5, 1.15 - 0.15 * r / t)), k3 = 1;
  const RwRd = k1 * k2 * k3 * (5.92 - hw / t / 132) * (1 + 0.01 * ss / t) * t ** 2 * fyb / gM1 / 1e3;
  const qser = qG + qQ, Mser = qser * L ** 2 / 8;
  const sgr = Mser * 1e6 / b.Wgr;
  const Ific = b.Igr - sgr / fyb * (b.Igr - s.Ieff);
  const flecha = 5 * qser * (L * 1000) ** 4 / (384 * E * Ific);
  return { s, b, qd, MEd, VEd, McRd, hw, VplRd, lw, fbv, VbRd, VcRd, k, k1, k2, k3, RwRd, qser, Mser, sgr, Ific, flecha, relacion: L * 1000 / flecha };
}

// Tornillo autorroscante a cortante (EN 1993-1-3 Tabla 8.4) — SX028
export function tornilloAutorroscante({ d, t, t1, fu, nf, Anet, FvRk, gM2 = 1.25 }) {
  const a1 = Math.min(3.2 * Math.sqrt(t / d), 2.1);
  let alfa;
  if (t1 <= t) alfa = a1;
  else if (t1 >= 2.5 * t) alfa = t < 1 ? 3.2 * Math.sqrt(t / d) : 2.1;
  else alfa = a1 + ((t >= 1 ? 2.1 : 3.2 * Math.sqrt(t / d)) - a1) * (t1 / t - 1) / 1.5;
  alfa = Math.min(alfa, 2.1);
  const FbRd = alfa * fu * d * t / gM2 / 1e3;
  const FnRd = Anet * fu / gM2 / 1e3;
  const FvRd = FvRk / gM2;
  const FRd = Math.min(FbRd, FnRd / nf, FvRd);
  return { a1, alfa, FbRd, FnRd, FvRd, FRd };
}

// Montante a compresión y flexión (SX027): pandeo por flexión, torsión y lateral, interacción Anejo A (método 1)
const chiCurva = (l, a) => { const f = 0.5 * (1 + a * (l - 0.2) + l * l); return { phi: f, chi: Math.min(1, 1 / (f + Math.sqrt(f * f - l * l))) }; };
export function montanteFlexocompresion(p, { H, NEd, MEd, C1 = 1.127, ay = 0.21, az = 0.34, aT = 0.34, aLT = 0.34, E = 210000, G = 81000 }) {
  const { A, Aeff, Iy, Iz, Iw, It, Weff, fyb } = p;
  const iy = Math.sqrt(Iy / A), iz = Math.sqrt(Iz / A), L = H * 1000;
  const NRk = Aeff * fyb / 1e3, MRk = Weff * fyb / 1e6;
  const l1 = Math.PI * Math.sqrt(E / fyb), beta = Math.sqrt(Aeff / A);
  const ly = L / iy / l1 * beta, lz = L / iz / l1 * beta;
  const by = chiCurva(ly, ay), bz = chiCurva(lz, az);
  const i02 = iy ** 2 + iz ** 2;
  const NcrT = (G * It + Math.PI ** 2 * E * Iw / L ** 2) / i02 / 1e3;
  const lT = Math.sqrt(NRk / NcrT), bT = chiCurva(lT, aT);
  const Mcr = C1 * Math.PI ** 2 * E * Iz / L ** 2 * Math.sqrt(Iw / Iz + L ** 2 * G * It / (Math.PI ** 2 * E * Iz)) / 1e6;
  const lLT = Math.sqrt(MRk / Mcr), bLT = chiCurva(lLT, aLT);
  const Ncry = Math.PI ** 2 * E * Iy / L ** 2 / 1e3, Ncrz = Math.PI ** 2 * E * Iz / L ** 2 / 1e3;
  const muy = (1 - NEd / Ncry) / (1 - by.chi * NEd / Ncry), muz = (1 - NEd / Ncrz) / (1 - bz.chi * NEd / Ncrz);
  const Cmy0 = 1 + 0.03 * NEd / Ncry; // carga uniforme, biapoyado (Anejo A Tabla A.2)
  const ey = MEd * 1e6 / (NEd * 1e3) * Aeff / Weff, aLTc = 1 - It / Iy;
  const Cmy = Cmy0 + (1 - Cmy0) * Math.sqrt(ey) * aLTc / (1 + Math.sqrt(ey) * aLTc);
  const CmLT = Math.max(1, Cmy ** 2 * aLTc / Math.sqrt((1 - NEd / Ncrz) * (1 - NEd / NcrT)));
  const kyy = Cmy * CmLT * muy / (1 - NEd / Ncry), kzy = Cmy * CmLT * muz / (1 - NEd / Ncry);
  const seccion = NEd / NRk + MEd / MRk;
  const eta1 = NEd / (by.chi * NRk) + kyy * MEd / (bLT.chi * MRk);
  const eta2 = NEd / (bz.chi * NRk) + kzy * MEd / (bLT.chi * MRk);
  const chiMin = Math.min(bz.chi, bT.chi);
  const eta2T = NEd / (chiMin * NRk) + kzy * MEd / (bLT.chi * MRk);
  return { iy, iz, NRk, MRk, l1, ly, lz, by, bz, i02, NcrT, lT, bT, Mcr, lLT, bLT, Ncry, Ncrz, muy, muz, Cmy0, ey, aLTc, Cmy, CmLT, kyy, kzy, seccion, eta1, eta2, eta2T };
}
