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

// Viga mixta principal con dos cargas puntuales (vigas secundarias a L/3), sin apuntalar,
// chapa con nervios paralelos a la viga — basado en SX015
export function vigaMixtaPrincipal(p, d) {
  const { fy, L, a, Ls, glosa, gsec, gk, qk, qc, h, hp, b1, b2, nCon, dc = 19, hsc = 100, fusc = 450, fck = 25, Ecm = 31000, sf = 200, fsk = 500 } = d;
  const Ea = 210000, fcd = fck / 1.5, hc = h - hp, b0 = (b1 + b2) / 2, eps = Math.sqrt(235 / fy);
  const pp = p.masa * 9.81 / 1000, qd = 1.35 * pp;
  // Fase de construcción (solo perfil de acero)
  const FGc = (gsec + glosa * a) * Ls, FQc = qc * a * Ls, Fdc = 1.35 * FGc + 1.5 * FQc;
  const MEdc = Fdc * a + qd * L ** 2 / 8, VEdc = Fdc + qd * L / 2;
  const Mpl = p.Wply * fy / 1e6;
  const divisor = { 235: 104, 275: 96, 355: 85, 420: 78, 460: 75 }[fy] ?? 93.9 * eps / 0.9;
  const iz = Math.sqrt(p.Iz / p.A);
  const lLT = a * 1000 / iz / divisor;
  const aLT = p.h / p.b > 2 ? 0.49 : 0.34, b = 0.75, l0 = 0.4;
  const phi = 0.5 * (1 + aLT * (lLT - l0) + b * lLT ** 2);
  const chiLT = Math.min(1, 1 / lLT ** 2, 1 / (phi + Math.sqrt(phi ** 2 - b * lLT ** 2)));
  const MbRd = chiLT * Mpl;
  // Fase final
  const FG = (gsec + (glosa + gk) * a) * Ls, FQ = qk * a * Ls, Fd = 1.35 * FG + 1.5 * FQ;
  const MEd = Fd * a + qd * L ** 2 / 8, VEd = Fd + qd * L / 2;
  const beff = Math.min(2 * L / 8, Ls);
  const alfa = hsc / dc > 4 ? 1 : 0.2 * (hsc / dc + 1);
  const Pacero = 0.8 * fusc * Math.PI * dc ** 2 / 4 / 1.25 / 1e3;
  const Phorm = 0.29 * alfa * dc ** 2 * Math.sqrt(fck * Ecm) / 1.25 / 1e3;
  const kl = Math.min(1, 0.6 * b0 / hp * (hsc / hp - 1));
  const PRd = kl * Math.min(Pacero, Phorm);
  const Ncf = 0.85 * beff * 1000 * hc * fcd / 1e3, Npla = p.A * fy / 1e3;
  const Nc = Math.min(nCon * PRd, Ncf, Npla), eta = Nc / Math.min(Ncf, Npla);
  const etaMin = Math.max(0.4, 1 - 355 / fy * (0.75 - 0.03 * L));
  let MRd, hn, Fca = 0;
  if (Nc >= Npla - 1e-9) {
    const x = Npla * 1e3 / (0.85 * fcd * beff * 1000);
    MRd = Npla * (p.h / 2 + h - x / 2) / 1e3; hn = p.h + h - x;
  } else {
    Fca = (Npla - Nc) / 2;
    const Ff = p.b * p.tf * fy / 1e3;
    let zcA, xa;
    if (Fca <= Ff) { xa = Fca * 1e3 / (p.b * fy); zcA = p.h - xa / 2; }
    else { const xw = (Fca - Ff) * 1e3 / (p.tw * fy); xa = p.tf + xw; zcA = p.h - (Ff * p.tf / 2 + (Fca - Ff) * (p.tf + xw / 2)) / Fca; }
    hn = p.h - xa;
    const zt = (Npla * p.h / 2 - Fca * zcA) / (Npla - Fca);
    MRd = (Nc * (p.h + h - hc / 2 - zt) + Fca * (zcA - zt)) / 1e3;
  }
  const Av = Math.max(p.A - 2 * p.b * p.tf + (p.tw + 2 * p.r) * p.tf, (p.h - 2 * p.tf) * p.tw);
  const VplRd = Av * fy / Math.sqrt(3) / 1e3;
  const hwtw = (p.h - 2 * p.tf) / p.tw, limAlma = 72 * eps / 1.2;
  const dx = L * 1000 / 2, dF = Nc / 2, vEd = dF * 1e3 / (hc * dx);
  const vMax = 0.6 * (1 - fck / 250) * fcd * 0.5, fyd = fsk / 1.15, Asf = vEd * hc * sf / fyd;
  // Flechas: peso en fase de construcción sobre el acero; tabiquería (n = 3n0) y uso (n0) sobre la mixta
  const Lm = L * 1000, am = a * 1000, kP = am * (3 * Lm ** 2 - 4 * am ** 2) / (24 * Ea);
  const n0 = Ea / Ecm, nL = 3 * n0;
  const I0 = inerciaMixta(p, { beff: beff * 1000, h, hp, n: n0 }).I, IL = inerciaMixta(p, { beff: beff * 1000, h, hp, n: nL }).I;
  const FGcs = (gsec + glosa * a) * Ls, Ftab = gk * a * Ls;
  const wG = 5 * pp * Lm ** 4 / (384 * Ea * p.Iy) + kP * FGcs * 1e3 / p.Iy;
  const wT = kP * Ftab * 1e3 / IL, wQ = kP * FQ * 1e3 / I0, w = wG + wT + wQ;
  return { pp, qd, FGc, FQc, Fdc, MEdc, VEdc, Mpl, divisor, iz, lLT, aLT, phi, chiLT, MbRd, FG, FQ, Fd, MEd, VEd, beff, alfa, Pacero, Phorm, kl, PRd, b0,
    hc, Ncf, Npla, Nc, eta, etaMin, Fca, hn, MRd, Av, VplRd, hwtw, limAlma, dx, dF, vEd, vMax, fyd, Asf, n0, nL, I0, IL, wG, wT, wQ, w, relacion: Lm / w };
}

// Losa mixta apuntalada (EN 1994-1-1 cap. 9) — basado en SX009. Por metro de ancho (b = 1000 mm).
export function losaMixta(d) {
  const { fyp, t, Ap, Ip, MpaRk, MposRk, MnegRk, RwRk, tauRk, ht, hp, dp, eG, bAla, b0, bw, fck, Ecm, Lp, L,
    gp, gc, g1 = gp + gc, q1, q2, MgNeg, MqNeg, Fg, Fq, g2, q, psi1 = 0.7 } = d;
  const Ea = 210000, b = 1000, fcd = fck / 1.5, hc = ht - hp;
  // Fase de construcción (chapa como encofrado, vano entre puntales Lp)
  const Mgpos = 0.078 * gp * Lp ** 2 + 0.094 * gc * Lp ** 2, Mqpos = 0.094 * q2 * Lp ** 2;
  const MposEd = 1.35 * Mgpos + 1.5 * Mqpos, MnegEd = 1.35 * MgNeg + 1.5 * MqNeg, FEd = 1.35 * Fg + 1.5 * Fq;
  const inter = MnegEd / MnegRk + FEd / RwRk;
  const sigma = Mgpos * 1e6 / Ip * (hp - eG), epsS = Math.sqrt(235 / sigma);
  const lp = (bAla / t) / (28.4 * epsS * Math.sqrt(4));
  const rho = lp <= 0.673 ? 1 : Math.min(1, (lp - 0.22) / lp ** 2);
  const ds = (2.65 * gp + 3.4 * gc) * (Lp * 1000) ** 4 / (384 * Ea * Ip);
  // Losa mixta, vano L simplemente apoyado
  const qd = 1.35 * (g1 + g2) + 1.5 * q, MEd = qd * L ** 2 / 8, VEd = qd * L / 2;
  const xpl = Ap * fyp / (0.85 * b * fcd), Mpl = Ap * fyp * (dp - xpl / 2) / 1e6;
  const tauRd = tauRk / 1.25, Lx = Ap * fyp / (b * tauRd);
  let ratioMax = 0, xCrit = 0;
  for (let i = 1; i < 200; i++) {
    const x = L * i / 200, M = qd * x / 2 * (L - x);
    const MRd = x * 1000 >= Lx ? Mpl : MpaRk + (Mpl - MpaRk) * x * 1000 / Lx;
    if (M / MRd > ratioMax) { ratioMax = M / MRd; xCrit = x; }
  }
  const k = Math.min(2, 1 + Math.sqrt(200 / dp)), rhoL = Math.min(0.02, Ap / (bw * dp));
  const VRdc = 0.18 / 1.5 * k * (100 * rhoL * fck) ** (1 / 3) * bw * dp / 1e3;
  const vmin = 0.035 * k ** 1.5 * Math.sqrt(fck), VRdmin = vmin * bw * dp / 1e3, VvRd = Math.max(VRdc, VRdmin);
  const AsMin = 0.004 * b * hc;
  const n = Ea / ((Ecm + Ecm / 3) / 2);
  const xc = n * Ap / b * (Math.sqrt(1 + 2 * b * dp / (n * Ap)) - 1);
  const Ibc = b * xc ** 3 / (3 * n) + Ap * (dp - xc) ** 2 + Ip;
  const xu = (b * hc ** 2 / 2 + b0 * hp * (ht - hp / 2) + n * Ap * dp) / (b * hc + b0 * hp + n * Ap);
  const Ibu = b * hc ** 3 / (12 * n) + b * hc / n * (xu - hc / 2) ** 2 + b0 * hp ** 3 / (12 * n) + b0 * hp / n * (ht - xu - hp / 2) ** 2 + Ap * (dp - xu) ** 2 + Ip;
  const Ib = (Ibc + Ibu) / 2, Lm = L * 1000;
  const dg = 0.0068 * g2 * Lm ** 4 / (Ea * Ib), dq = 0.0099 * psi1 * q * Lm ** 4 / (Ea * Ib);
  const G1p = g1 * L / 2, dG = 0.01146 * G1p * 1000 * Lm ** 3 / (Ea * Ib), dc = dG + dg + dq;
  return { hc, g1, Mgpos, Mqpos, MposEd, MnegEd, FEd, inter, sigma, epsS, lp, rho, ds, dsMax: Lp * 1000 / 180,
    qd, MEd, VEd, fcd, xpl, Mpl, tauRd, Lx, ratioMax, xCrit, k, rhoL, VRdc, vmin, VRdmin, VvRd, AsMin, n, xc, Ibc, xu, Ibu, Ib, dg, dq, G1p, dG, dc, dcMax: Lm / 250 };
}
