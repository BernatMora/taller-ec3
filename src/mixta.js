// Vigas mixtas con chapa grecada (EN 1994-1-1) — basado en SX014
// Unidades: mm, N, salvo cargas en kN/m y luces en m.

export function conectorPRd({ d, hsc, fu, fck, Ecm, hp, b0, nr = 1, ktmax = 0.75, gV = 1.25 }) {
  const alfa = hsc / d > 4 ? 1 : 0.2 * (hsc / d + 1);
  const Pacero = 0.8 * fu * Math.PI * d ** 2 / 4 / gV / 1e3;
  const Phorm = 0.29 * alfa * d ** 2 * Math.sqrt(fck * Ecm) / gV / 1e3;
  const kt0 = 0.7 / Math.sqrt(nr) * b0 / hp * (hsc / hp - 1);
  const kt = Math.min(kt0, ktmax);
  return { alfa, Pacero, Phorm, kt0, kt, PRd: kt * Math.min(Pacero, Phorm) };
}

// Inercia de la sección homogeneizada (hormigón por encima de los nervios, sin fisurar)
export function inerciaMixta(p, { beff, h, hp, n }) {
  const hc = h - hp, Ac = beff * hc / n, zc = p.h + h - hc / 2, za = p.h / 2;
  const z = (Ac * zc + p.A * za) / (Ac + p.A);
  const I = p.Iy + p.A * (z - za) ** 2 + Ac * hc ** 2 / 12 + Ac * (zc - z) ** 2;
  return { z, I, Ac };
}

export function vigaMixta(p, d) {
  const { fy, L, s, h, hp, b1, b2, e, gk, qk, dc = 19, hsc = 100, fusc = 450, fck = 25, Ecm = 33000, nr = 1, ktmax = 0.75, rho = 25, sf = 250, fsk = 500 } = d;
  const Ea = 210000, fcd = fck / 1.5, hc = h - hp, bm = (b1 + b2) / 2;
  // Cargas
  const espesorMedio = h / 1000 - bm / e * hp / 1000; // m
  const losa = rho * s * espesorMedio, pp = p.masa * 9.81 / 1000;
  const G = pp + losa + gk * s, Q = qk * s, qd = 1.35 * G + 1.5 * Q;
  const MEd = qd * L ** 2 / 8, VEd = qd * L / 2;
  // Ancho eficaz
  const be = Math.min(L / 8, s / 2), beff = 2 * be;
  const beta = Math.min(1, 0.55 + 0.025 * L / be), beff0 = 2 * beta * be;
  // Conectores
  const c = conectorPRd({ d: dc, hsc, fu: fusc, fck, Ecm: d.EcmP ?? Ecm, hp, b0: bm, nr, ktmax });
  const n = Math.floor(L * 1000 / e) * nr;
  const Ncf = 0.85 * beff * 1000 * hc * fcd / 1e3;
  const Npla = p.A * fy / 1e3;
  const Nc = Math.min(0.5 * n * c.PRd, Ncf, Npla);
  const eta = Nc / Math.min(Ncf, Npla);
  const etaMin = Math.max(0.4, 1 - 355 / fy * (0.75 - 0.03 * L));
  // Momento resistente plástico (bloque de hormigón centrado en la capa sobre los nervios, como el SX014)
  let MRd, hn, Fca = 0;
  const ha = p.h;
  if (Nc >= Npla - 1e-9) {
    const x = Npla * 1e3 / (0.85 * fcd * beff * 1000);
    MRd = Npla * (ha / 2 + h - x / 2) / 1e3; hn = ha + h - x;
  } else {
    Fca = (Npla - Nc) / 2;
    const Ff = p.b * p.tf * fy / 1e3;
    let zcA, xa;
    if (Fca <= Ff) { xa = Fca * 1e3 / (p.b * fy); zcA = ha - xa / 2; }
    else { const xw = (Fca - Ff) * 1e3 / (p.tw * fy); xa = p.tf + xw; zcA = ha - (Ff * p.tf / 2 + (Fca - Ff) * (p.tf + xw / 2)) / Fca; }
    hn = ha - xa;
    const zt = (Npla * ha / 2 - Fca * zcA) / (Npla - Fca);
    const zcC = ha + h - hc / 2;
    MRd = (Nc * (zcC - zt) + Fca * (zcA - zt)) / 1e3;
  }
  // Cortante
  const Av = Math.max(p.A - 2 * p.b * p.tf + (p.tw + 2 * p.r) * p.tf, (p.h - 2 * p.tf) * p.tw);
  const VplRd = Av * fy / Math.sqrt(3) / 1e3;
  const hwtw = (p.h - 2 * p.tf) / p.tw, epsA = Math.sqrt(235 / fy);
  // Rasante en la losa
  const dx = L * 1000 / 2, dF = Nc / 2;
  const vEd = dF * 1e3 / (hc * dx);
  const nu = 0.6 * (1 - fck / 250), vMax = nu * fcd * 0.5;
  const fyd = fsk / 1.15, Asf = vEd * hc * sf / fyd;
  // Flecha (G con n = 3Ea/Ecm, Q con n0 = Ea/Ecm)
  const n0 = Ea / Ecm, nL = 3 * Ea / Ecm;
  const I0 = inerciaMixta(p, { beff: beff * 1000, h, hp, n: n0 }), IL = inerciaMixta(p, { beff: beff * 1000, h, hp, n: nL });
  const w = 5 * (L * 1000) ** 4 / (384 * Ea) * (G / IL.I + Q / I0.I);
  return { espesorMedio, losa, pp, G, Q, qd, MEd, VEd, be, beff, beta, beff0, c, n, hc, Ncf, Npla, Nc, eta, etaMin, Fca, hn, MRd,
    Av, VplRd, hwtw, limAlma: 72 * epsA, dx, dF, vEd, nu, vMax, fyd, Asf, n0, nL, I0, IL, w, relacion: L * 1000 / w };
}
