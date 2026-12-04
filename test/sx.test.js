// Comprobación del motor contra los ejemplos resueltos SX (carpeta 1-Ascem).
import { test } from "node:test";
import assert from "node:assert/strict";
import { perfil } from "../src/perfiles.js";
import * as ec3 from "../src/ec3.js";

// Tolerancia relativa: los SX redondean a 3-4 cifras.
function cerca(real, esperado, tol = 0.01, txt = "") {
  const err = Math.abs(real - esperado) / Math.abs(esperado);
  assert.ok(err <= tol, `${txt}: obtenido ${real.toFixed(4)}, esperado ${esperado} (error ${(err * 100).toFixed(2)} %)`);
}

test("Propiedades de perfiles frente a catálogo", () => {
  const ipe400 = perfil("IPE 400");
  cerca(ipe400.A / 100, 84.46, 0.005, "IPE400 A");
  cerca(ipe400.Iy / 1e4, 23130, 0.005, "IPE400 Iy");
  cerca(ipe400.Iz / 1e4, 1318, 0.005, "IPE400 Iz");
  cerca(ipe400.It / 1e4, 51.08, 0.02, "IPE400 It");
  cerca(ipe400.Iw / 1e6, 490000, 0.01, "IPE400 Iw");
  cerca(ipe400.Wply / 1e3, 1307, 0.005, "IPE400 Wpl");
  cerca(ipe400.Wely / 1e3, 1156, 0.005, "IPE400 Wel");
  const ipe330 = perfil("IPE 330");
  cerca(ipe330.A / 100, 62.6, 0.005, "IPE330 A");
  cerca(ipe330.Iy / 1e4, 11770, 0.005, "IPE330 Iy");
  cerca(ipe330.Iz / 1e4, 788.1, 0.005, "IPE330 Iz");
  cerca(ipe330.It / 1e4, 28.15, 0.02, "IPE330 It");
  cerca(ipe330.Iw / 1e6, 199100, 0.01, "IPE330 Iw");
  cerca(ipe330.Wply / 1e3, 804.3, 0.005, "IPE330 Wpl");
  const hea260 = perfil("HE 260 A");
  cerca(hea260.A / 100, 86.8, 0.005, "HEA260 A");
  cerca(hea260.Iy / 1e4, 10450, 0.005, "HEA260 Iy");
  cerca(hea260.Iz / 1e4, 3668, 0.005, "HEA260 Iz");
  const heb300 = perfil("HEB 300");
  cerca(heb300.A / 100, 149, 0.005, "HEB300 A");
  cerca(heb300.Iy / 1e4, 25170, 0.005, "HEB300 Iy");
  cerca(heb300.Iz / 1e4, 8560, 0.005, "HEB300 Iz");
});

test("SX002: pilar HE 260 A arriostrado cada 3,5 m", () => {
  const p = perfil("HE 260 A");
  const m = ec3.acero("S235", p.tf);
  const r = ec3.pandeoFlexion(p, m, 10500, 3500, 1000);
  cerca(r.y.Ncr, 1964.5, 0.01, "Ncr,y");
  cerca(r.z.Ncr, 6206.0, 0.01, "Ncr,z");
  cerca(r.y.lambda, 1.019, 0.005, "λy");
  cerca(r.z.lambda, 0.573, 0.005, "λz");
  assert.equal(r.y.curva, "b");
  assert.equal(r.z.curva, "c");
  cerca(r.y.chi, 0.585, 0.005, "χy");
  cerca(r.z.chi, 0.801, 0.005, "χz");
  cerca(r.NbRd, 1193, 0.01, "Nb,Rd");
  cerca(r.aprovechamiento, 0.84, 0.01, "NEd/Nb,Rd");
});

test("SX004: pilar HE 300 B, L = 8 m, Lcr,z = 5,6 m", () => {
  const p = perfil("HEB 300");
  const m = ec3.acero("S235", p.tf);
  const r = ec3.pandeoFlexion(p, m, 8000, 5600, 2000);
  cerca(r.y.Ncr, 8151.2, 0.01, "Ncr,y");
  cerca(r.z.Ncr, 5657.4, 0.01, "Ncr,z");
  cerca(r.y.lambda, 0.655, 0.005, "λy");
  cerca(r.z.lambda, 0.787, 0.005, "λz");
  cerca(r.y.chi, 0.808, 0.005, "χy");
  cerca(r.z.chi, 0.671, 0.005, "χz");
  cerca(r.NbRd, 2349.5, 0.01, "Nb,Rd");
});

test("SX003: viga IPE 400, 15 m, arriostrada por correas", () => {
  const p = perfil("IPE 400");
  const m = ec3.acero("S235", p.tf);
  const Gk = 0.65 + 0.3 * 6, Qs = 0.6 * 6, Qw = -0.5 * 6;
  cerca(Gk, 2.45, 0.001, "G");
  const q1 = ec3.combELU(Gk, Qs);
  const q2 = ec3.combELU(Gk, Qw, { gG: 1.0 });
  cerca(q1, 8.71, 0.002, "q comb 1");
  cerca(q2, -2.05, 0.005, "q comb 2");
  const e1 = ec3.vigaBiapoyadaUniforme(q1, 15);
  cerca(e1.MEd, 244.97, 0.002, "MEd");
  cerca(e1.VEd, 65.33, 0.002, "VEd");
  const cl = ec3.claseSeccionI(p, m);
  cerca(cl.ala.c, 64.7, 0.002, "c ala");
  cerca(cl.ala.esbeltez, 4.79, 0.005, "c/tf");
  cerca(cl.alma.c, 331, 0.001, "c alma");
  cerca(cl.alma.esbeltez, 38.49, 0.005, "c/tw");
  assert.equal(cl.clase, 1);
  const Mc = ec3.McRd(p, m, cl.clase).McRd;
  cerca(Mc, 307.15, 0.005, "Mc,Rd");
  const a1 = ec3.alaEquivalente(p, m, 2500, e1.MEd, Mc);
  cerca(a1.Ifz / 1e4, 658.34, 0.01, "If,z");
  cerca(a1.Afz / 100, 31.54, 0.01, "Af,z");
  cerca(a1.ifz / 10, 4.57, 0.01, "if,z");
  cerca(a1.lambda1, 93.9, 0.002, "λ1");
  cerca(a1.lambdaF, 0.583, 0.01, "λf comb 1");
  cerca(a1.limite, 0.627, 0.01, "límite comb 1");
  assert.ok(a1.cumple);
  const e2 = ec3.vigaBiapoyadaUniforme(q2, 15);
  const a2 = ec3.alaEquivalente(p, m, 5000, e2.MEd, Mc);
  cerca(a2.lambdaF, 1.165, 0.01, "λf comb 2");
  cerca(a2.limite, 2.663, 0.01, "límite comb 2");
  const v = ec3.VplRd(p, m);
  cerca(v.Av, 4269, 0.005, "Av,z");
  cerca(v.VplRd, 579.21, 0.005, "Vpl,Rd");
  assert.equal(v.requiereAbolladura, false);
  const w = ec3.flechaUniforme(Gk + Qs, 15000, p.Iy);
  cerca(w, 82.1, 0.01, "flecha G+Q");
  cerca(ec3.flechaUniforme(Qs, 15000, p.Iy), 48.9, 0.01, "flecha Q");
});

test("SX001: viga IPE 330 sin arriostrar, 5,7 m (pandeo lateral)", () => {
  const p = perfil("IPE 330");
  const m = ec3.acero("S235", p.tf);
  const Gk = 0.482 + (2.88 + 0.75) * 2.5, Qk = 2.5 * 2.5;
  const q = ec3.combELU(Gk, Qk);
  cerca(q, 22.28, 0.002, "q ELU");
  const e = ec3.vigaBiapoyadaUniforme(q, 5.7);
  cerca(e.MEd, 90.48, 0.002, "MEd");
  cerca(e.VEd, 63.5, 0.002, "VEd");
  const cl = ec3.claseSeccionI(p, m);
  assert.equal(cl.clase, 1);
  cerca(ec3.McRd(p, m, 1).McRd, 189.01, 0.005, "Mc,Rd");
  const c = ec3.C_CARGA.uniforme;
  const mcr = ec3.Mcr(p, 5700, { C1: c.C1, C2: c.C2, zg: p.h / 2 });
  cerca(mcr.Pz, 502.75, 0.01, "π²EIz/L²");
  cerca(mcr.Mcr, 113.9, 0.015, "Mcr");
  const lt = ec3.pandeoLateral(p, m, 1, mcr.Mcr, { metodo: "laminados", kc: c.kc });
  cerca(lt.lambda, 1.288, 0.01, "λLT");
  assert.equal(lt.curva, "c");
  cerca(lt.phi, 1.34, 0.01, "φLT");
  cerca(lt.chi, 0.48, 0.01, "χLT");
  cerca(lt.f, 0.984, 0.005, "f");
  cerca(lt.chiMod, 0.488, 0.01, "χLT,mod");
  cerca(lt.MbRd, 92.24, 0.015, "Mb,Rd");
  const v = ec3.VplRd(p, m);
  cerca(v.Av, 3080, 0.005, "Av,z");
  cerca(v.VplRd, 417.9, 0.005, "Vpl,Rd");
  cerca(ec3.flechaUniforme(Gk + Qk, 5700, p.Iy), 8.8, 0.01, "flecha");
});

test("SX010: pilar continuo HE 200 A, longitud de pandeo SN008", () => {
  const p = perfil("HEA 200");
  const m = ec3.acero("S355", p.tf);
  const K = (I, L) => I / L;
  const kc = K(3690, 400);
  for (const [tras, coef, e1, e2, kL, Ncr, lam, chi, Nb] of [
    [false, 0.5, 0.291, 0.294, 0.601, 13250, 0.38, 0.934, 1784],
    [true, 1.5, 0.12, 0.122, 1.079, 4102, 0.682, 0.794, 1516],
  ]) {
    const eta1 = ec3.factorDistribucion(kc, K(3690, 350), [{ I: 33740, L: 700 }, { I: 33740, L: 700 }], coef);
    const eta2 = ec3.factorDistribucion(kc, K(7760, 400), [{ I: 48200, L: 700 }, { I: 48200, L: 700 }], coef);
    cerca(eta1, e1, 0.01, "η1");
    cerca(eta2, e2, 0.01, "η2");
    const f = ec3.factorLongitudPandeo(eta1, eta2, tras);
    cerca(f, kL, 0.005, "Lcr/L");
    const r = ec3.pandeoFlexion(p, m, f * 4000, 1, 743);
    cerca(r.y.Ncr, Ncr, 0.01, "Ncr,y");
    cerca(r.y.lambda, lam, 0.01, "λy");
    cerca(r.y.chi, chi, 0.005, "χy");
    cerca(r.y.chi * p.A * m.fy / 1e3, Nb, 0.01, "Nb,Rd");
  }
});

test("Ejercicios: los pasos reproducen los resultados de los SX", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const buscar = (id, simbolo) => {
    const pasos = generarPasos(EJERCICIOS.find((e) => e.id === id));
    const p = pasos.find((x) => x.simbolo === simbolo);
    assert.ok(p, `${id}: falta el paso ${simbolo}`);
    return p.valor;
  };
  cerca(buscar("pilar-arriostrado", "N<sub>b,Rd</sub>"), 1193, 0.01, "SX002 Nb,Rd");
  cerca(buscar("pilar-empotrado", "N<sub>b,Rd</sub>"), 2349.5, 0.01, "SX004 Nb,Rd");
  cerca(buscar("pilar-portico-intraslacional", "N<sub>b,y,Rd</sub>"), 1784, 0.01, "SX010a");
  cerca(buscar("pilar-portico-traslacional", "N<sub>b,y,Rd</sub>"), 1516, 0.01, "SX010b");
  cerca(buscar("viga-forjado-sin-arriostrar", "M<sub>y,Ed</sub>"), 90.48, 0.005, "SX001 MEd");
  cerca(buscar("viga-forjado-sin-arriostrar", "M<sub>b,Rd</sub>"), 92.24, 0.015, "SX001 Mb,Rd");
  cerca(buscar("viga-cubierta-correas", "M<sub>y,Ed</sub>"), 244.97, 0.005, "SX003 MEd");
  cerca(buscar("viga-cubierta-correas", "λ̄<sub>f</sub>"), 0.583, 0.01, "SX003 λf");
  cerca(buscar("viga-cubierta-correas", "λ̄<sub>f,2</sub>"), 1.165, 0.01, "SX003 λf2");
  cerca(buscar("viga-cubierta-correas", "V<sub>pl,z,Rd</sub>"), 579.21, 0.005, "SX003 Vpl");
  for (const e of EJERCICIOS) for (const p of generarPasos(e)) assert.ok(Number.isFinite(p.valor) || typeof p.valor === "string", `${e.id} ${p.titulo}`);
});

test("SX021: correa IPE 180 S275 con chapa grecada", () => {
  const p = perfil("IPE 180");
  const m = ec3.acero("S275", p.tf);
  cerca(p.It / 1e4, 4.79, 0.02, "It");
  cerca(p.Iw / 1e6, 7430, 0.01, "Iw");
  const ch = ec3.rigidezChapa(p, 7200, { t: 0.7, hw: 40, s: 3000 });
  cerca(ch.S, 10680, 0.01, "S");
  cerca(ch.Smin, 9706, 0.01, "Smin");
  const G = (18.8 * 9.81) / 1000 + 0.24 * 3, Qs = 0.618 * 3, Qw = 0.73 * 3;
  cerca(ec3.combELU(G, Qs), 4.0, 0.005, "q+");
  const qn = 1.0 * G - 1.5 * Qw;
  cerca(qn, -2.38, 0.01, "q-");
  cerca(ec3.vigaBiapoyadaUniforme(qn, 7.2).MEd, -15.42, 0.01, "M-");
  cerca(ec3.McRd(p, m, 1).McRd, 45.76, 0.005, "Mc,Rd");
  const Mcr = ec3.McrArriostradoTraccion(p, 7200, p.h / 2);
  cerca(Mcr, 27.2, 0.01, "Mcr (LTBeam)");
  const lt = ec3.pandeoLateral(p, m, 1, 27.2, { metodo: "laminados", kc: 1 });
  cerca(lt.lambda, 1.297, 0.005, "λLT");
  assert.equal(lt.curva, "b");
  cerca(lt.phi, 1.283, 0.005, "φLT");
  cerca(lt.chi, 0.525, 0.005, "χLT");
  cerca(lt.MbRd, 24.02, 0.005, "Mb,Rd");
  const v = ec3.VplRd(p, m);
  cerca(v.Av, 1120, 0.01, "Av");
  cerca(v.VplRd, 177.8, 0.01, "Vpl");
  cerca(ec3.flechaUniforme(G, 7200, p.Iy), 11.4, 0.015, "w G");
  cerca(ec3.flechaUniforme(Qs, 7200, p.Iy), 23.5, 0.015, "w Q");
});

test("Ejercicio correa reproduce SX021", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "correa-ipe"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("M<sub>Ed,1</sub>"), 25.92, 0.005, "M+");
  cerca(v("M<sub>Ed,2</sub>"), -15.42, 0.01, "M-");
  cerca(v("M<sub>b,Rd</sub>"), 24.02, 0.01, "Mb,Rd");
  cerca(v("S<sub>mín</sub>"), 9706, 0.01, "Smin");
});

test("SX016: viento y nieve en cubierta a dos aguas", async () => {
  const ec1 = await import("../src/ec1.js");
  const v = ec1.presionViento({ vb0: 26, categoria: "II", z: 7.3 });
  cerca(v.qb, 422.5, 0.001, "qb");
  cerca(v.cr, 0.947, 0.005, "cr");
  cerca(v.qp, 0.911, 0.005, "qp");
  const par = ec1.cpeParedes(7.3, 30);
  assert.equal(par.D, 0.7); assert.equal(par.E, -0.3);
  const cub = ec1.cpeCubiertaDosAguas(5);
  assert.equal(cub.G, -1.2); assert.equal(cub.H, -0.6);
  const w = (cpe) => Math.abs(cpe - 0.2) * v.qp * 7.2;
  cerca(w(cub.G), 9.18, 0.01, "wG");
  cerca(w(cub.H), 5.25, 0.01, "wH");
  cerca(w(par.E), 3.28, 0.01, "wE");
  const sk = ec1.skAnexoC(2, 175);
  cerca(sk, 0.772, 0.005, "sk");
  cerca(ec1.mu1(5) * sk, 0.618, 0.005, "s");
  cerca(ec1.mu1(5) * sk * 7.2, 4.45, 0.005, "s por pórtico");
});

test("Ejercicio cargas de nave reproduce SX016", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "cargas-nave"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("q<sub>p</sub>(z)"), 0.911, 0.005, "qp");
  cerca(-v("w<sub>G</sub>"), 9.18, 0.01, "wG");
  cerca(-v("w<sub>H</sub>"), 5.25, 0.01, "wH");
  cerca(v("s·s<sub>pórt</sub>"), 4.45, 0.005, "nieve");
});

test("SX029: pilar IPE 600 de pórtico, flexocompresión Anexo A", () => {
  const p = perfil("IPE 600");
  const m = ec3.acero("S275", p.tf);
  const r = ec3.interaccionAnexoA(p, m, { Lcr_y: 5990, Lcr_z: 5990, NEd: 161.5, MyEd: 755, psi: 0 });
  cerca(r.pf.y.Ncr, 53190, 0.01, "Ncr,y");
  cerca(r.pf.y.chi, 0.9813, 0.005, "χy");
  cerca(r.pf.z.Ncr, 1956, 0.01, "Ncr,z");
  cerca(r.pf.z.chi, 0.3495, 0.01, "χz");
  cerca(r.Mcr, 1351, 0.015, "Mcr");
  cerca(r.lt.lambda, 0.8455, 0.01, "λLT");
  cerca(r.lt.chi, 0.7352, 0.01, "χLT");
  cerca(r.lt.f, 0.8765, 0.005, "f");
  cerca(r.chiLT, 0.8388, 0.01, "χLT,mod");
  cerca(r.muz, 0.9447, 0.005, "μz");
  cerca(r.wy, 1.144, 0.01, "wy");
  assert.equal(r.wz, 1.5);
  cerca(r.NcrT, 4869, 0.015, "Ncr,T");
  cerca(r.Mcr0, 763.3, 0.015, "Mcr0");
  cerca(r.lambda0, 1.125, 0.01, "λ0");
  cerca(r.lambda0lim, 0.2582, 0.01, "λ0lim");
  cerca(r.epsY, 23.76, 0.02, "εy");
  cerca(r.Cmy0, 0.7896, 0.002, "Cmy0");
  cerca(r.Cmy, 0.9641, 0.005, "Cmy");
  assert.equal(r.CmLT, 1);
  cerca(r.Cyy, 0.9849, 0.005, "Cyy");
  cerca(r.Czy, 0.9318, 0.01, "Czy");
  cerca(r.kyy, 0.9818, 0.01, "kyy");
  cerca(r.kzy, 0.5138, 0.01, "kzy");
  cerca(r.ec661, 0.9534, 0.015, "ec. 6.61");
  cerca(r.ec662, 0.5867, 0.015, "ec. 6.62");
});

test("Ejercicio pilar de nave reproduce SX029", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "pilar-portico-nave"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("α"), 0.548, 0.005, "α");
  cerca(v("396ε/(13α−1)"), 59.49, 0.01, "límite alma");
  assert.equal(v("Clase"), 1);
  cerca(v("V<sub>pl,Rd</sub>"), 1330, 0.01, "Vpl");
  cerca(v("N<sub>pl,Rd</sub>"), 4290, 0.01, "Npl");
  cerca(v("M<sub>N,y,Rd</sub>"), 965.8, 0.01, "Mpl");
  cerca(v("Ec. 6.61"), 0.9534, 0.015, "6.61");
  cerca(v("Ec. 6.62"), 0.5867, 0.015, "6.62");
});

test("SX019: placa base de pilar HEA 360 a compresión", async () => {
  const u = await import("../src/uniones.js");
  const p = perfil("HEA 360");
  const r = u.placaBaseCompresion(p, { NEd: 1500, fck: 25, fyp: 235, bp: 340, hp: 390, alfa: 1.5 });
  cerca(r.fjd, 16.7, 0.005, "fjd");
  cerca(r.A1, 76835, 0.01, "Ac0 (1)");
  cerca(r.A2, 89820, 0.005, "Ac0 (2)");
  assert.ok(r.cortaProyeccion);
  cerca(r.C, 31610, 0.01, "C");
  cerca(r.c, 61.0, 0.01, "c");
  cerca(r.Af, 33490, 0.01, "Ac0,f");
  cerca(r.Aw, 25476, 0.01, "Ac0,w");
  cerca(r.NRd, 1544, 0.01, "Nj,Rd");
  cerca(r.tmin, 28.2, 0.01, "tp,min");
});

test("Ejercicio placa base reproduce SX019", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "placa-base-compresion"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("N<sub>j,Rd</sub>"), 1544, 0.01, "Nj,Rd");
  cerca(v("t<sub>p,mín</sub>"), 28.2, 0.01, "tp");
});

test("SX012: unión articulada IPE 300 a ala de HEA 200 con chapa frontal", async () => {
  const u = await import("../src/uniones.js");
  const v = perfil("IPE 300");
  const t = u.tornillo("M20", "8.8");
  const r = u.chapaFrontalArticulada(v, { hp: 230, bp: 200, tp: 10, fy: 235, fu: 360 }, t,
    { n1: 3, n2: 2, e1: 45, p1: 70, e2: 50, e2c: 50, p3: 100, a: 4 }, { acero_viga: "S235", fyv: 235, fyc: 235, tfc: 10 });
  cerca(r.ductil, 13.18, 0.005, "ductilidad");
  cerca(r.amin, 2.7, 0.01, "a mín");
  cerca(r.FvRd, 94.08, 0.002, "Fv,Rd");
  cerca(r.VRd1, 452, 0.005, "VRd1");
  cerca(r.ab, 0.68, 0.01, "αb");
  assert.equal(r.k1, 2.5);
  cerca(r.FbRd, 97.92, 0.01, "Fb,Rd");
  cerca(r.VRd2, 588, 0.01, "VRd2");
  cerca(r.VRd8, 200, 0.01, "VRd8");
  cerca(r.mp, 41.93, 0.002, "mp");
  assert.equal(r.np, 50);
  cerca(r.Mpl, 1.88, 0.005, "Mpl");
  cerca(r.F1, 215, 0.01, "F ep1");
  cerca(r.FtRd, 160.4, 0.002, "Ft,Rd");
  cerca(r.F2, 564, 0.01, "F ep2");
});

test("Ejercicio chapa frontal reproduce SX012", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "union-chapa-frontal"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("V<sub>Rd</sub>"), 200, 0.01, "VRd");
  cerca(v("N<sub>Rd,u,2</sub>"), 215, 0.01, "NRd,u");
});

test("SX017: perfiles UPE y cordón superior empresillado", async () => {
  const { perfilU } = await import("../src/perfiles.js");
  const ec3 = await import("../src/ec3.js");
  const ch = perfilU("UPE 160");
  cerca(ch.A, 2170, 0.005, "A UPE160"); cerca(ch.Iy, 911e4, 0.005, "Iy"); cerca(ch.Iz, 107e4, 0.005, "Iz");
  cerca(ch.Wplz, 40.7e3, 0.005, "Wpl,z");
  cerca(perfilU("UPE 80").A, 1010, 0.005, "A UPE80");
  const h0 = 80 + 2 * ch.ys; cerca(h0, 125.4, 0.002, "h0");
  const c5 = Math.cos((5 * Math.PI) / 180);
  const r = ec3.cordonEmpresillado(ch, 355, { L_plano: 1500 / c5, L_fuera: 3000 / c5, a: 1000, h0, l_pres: 200, t_pres: 4 }, 721);
  cerca(r.plano.NbRd, 1459, 0.005, "Nb,Rd plano");
  cerca(r.I1, 19.2e6, 0.005, "I1"); assert.equal(r.mu, 1);
  cerca(r.Ncr, 4392, 0.005, "Ncr"); cerca(r.Sv, 4435, 0.005, "Sv");
  cerca(r.MEd, 6.4, 0.015, "MEd"); cerca(r.Nch, 405.9, 0.003, "Nch,Ed");
  cerca(r.VEd, 6.7, 0.01, "VEd"); cerca(r.Mch, 1.7, 0.02, "Mch");
  cerca(r.cordon.NbRd, 610, 0.005, "Nb,Rd cordón"); cerca(r.MzRd, 14.45, 0.005, "Mz,Rd");
  cerca(r.kzz, 1.25, 0.005, "kzz"); cerca(r.interaccion, 0.81, 0.01, "interacción");
  cerca(r.presilla.Vb, 53.4, 0.01, "Vb"); cerca(r.presilla.VplRd, 164, 0.005, "Vpl presilla");
  cerca(r.presilla.MplRd, 14.2, 0.005, "Mpl presilla"); cerca(r.NtRd, 1541, 0.005, "Nt,Rd");
});

test("SX017: diagonal UPE 80 y ejercicios", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const v = (id, s) => generarPasos(EJERCICIOS.find((e) => e.id === id)).find((x) => x.simbolo === s).valor;
  cerca(v("celosia-diagonal", "N<sub>b,Rd,z</sub>"), 199, 0.01, "Nb,Rd plano");
  cerca(v("celosia-diagonal", "N<sub>b,Rd,y</sub>"), 297, 0.005, "Nb,Rd fuera");
  cerca(v("celosia-diagonal", "N<sub>t,Rd</sub>"), 359, 0.005, "Nt,Rd");
  cerca(v("celosia-cordon-superior", "N<sub>ch,Ed</sub>"), 405.9, 0.003, "Nch");
  cerca(v("celosia-cordon-superior", "η<sub>ch</sub>"), 0.81, 0.01, "η");
});

test("CTE: viento en cubierta (UCLM, Correas 2008, Albacete)", async () => {
  const c = await import("../src/cte.js");
  const r = c.vientoCubiertaCTE({ d: 18, b: 60, hp: 5, alfa: (Math.atan(0.2) * 180) / Math.PI, zona: "A", grado: "II" });
  cerca(r.ex.Ce, 2.549, 0.002, "Ce"); cerca(r.exi.Ce, 2.14, 0.01, "Cei"); cerca(r.AT.F, 4.62, 0.005, "AF");
  cerca(r.V1.G, 0.13, 0.05, "V1 G"); cerca(r.V1.J, -0.22, 0.02, "V1 J");
  cerca(r.V2.F, -1.53, 0.005, "V2 F"); cerca(r.V2.G, -0.95, 0.005, "V2 G"); cerca(r.V2.H, -0.41, 0.01, "V2 H");
  cerca(r.V2.I, -0.18, 0.01, "V2 I"); cerca(r.V2.J, -0.56, 0.01, "V2 J");
  cerca(r.V3.F, -1.63, 0.005, "V3 F"); cerca(r.V3.G, -1.38, 0.005, "V3 G"); cerca(r.V3.H, -0.64, 0.01, "V3 H"); cerca(r.V3.I, -0.54, 0.01, "V3 I");
  cerca(r.qeiS, 0.45, 0.01, "qei succión"); cerca(r.qeiP, -0.63, 0.01, "qei presión");
  cerca(r.presMax, 0.59, 0.01, "presión máx"); cerca(r.succMax, -1.65, 0.005, "succión máx");
  cerca(r.neto(r.V2.F).conPresionInt, -2.27, 0.005, "V2 F"); cerca(r.neto(r.V3.F).conPresionInt, -2.38, 0.005, "V3 F");
});

test("CTE: correa IPE 120 de la nave de Albacete", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "correa-cte"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("s"), 1.53, 0.005, "s"); cerca(v("G"), 0.56, 0.01, "G"); cerca(v("V2"), -2.52, 0.005, "V2"); cerca(v("N1"), 0.90, 0.01, "N1");
  cerca(v("q<sub>z,Ed</sub>"), -3.34, 0.005, "qz"); cerca(v("M<sub>y,Ed</sub>"), 15.03, 0.005, "My");
  cerca(v("M<sub>z,Ed</sub> (n=1)"), 0.41, 0.05, "Mz"); cerca(v("V<sub>pl,Rd</sub>"), 79.8, 0.005, "Vpl");
  cerca(v("M<sub>pl,y,Rd</sub>"), 15.92, 0.005, "Mply"); cerca(v("η<sub>1</sub>"), 1.06, 0.015, "η sin tirantillas");
  cerca(v("η"), 0.96, 0.01, "η"); cerca(v("q<sub>z,k</sub>"), 1.97, 0.01, "qzk");
  cerca(v("δ<sub>máx</sub>"), 1.99, 0.015, "flecha"); cerca(v("R"), 25.05, 0.005, "R");
});

test("CTE: viento en pilares laterales (UCLM, Pilares 2008)", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "viento-pilares-cte"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("C<sub>e</sub>"), 2.37, 0.005, "Ce"); cerca(v("c<sub>pe,D</sub>"), 0.72, 0.01, "D"); cerca(v("c<sub>pe,E</sub>"), -0.33, 0.015, "E");
  cerca(v("V<sub>pf,1</sub>"), 1.17, 0.01, "Vpf1"); cerca(v("V<sub>pd,3</sub>"), -0.96, 0.015, "Vpd3"); cerca(v("V<sub>p,4</sub>"), -1.43, 0.005, "Vp4");
  cerca(v("X"), 10.88, 0.01, "X"); cerca(v("C"), 6.16, 0.025, "C");
  cerca(v("M<sub>Ed,y</sub>"), 92.60, 0.01, "M frontal"); cerca(v("V<sub>Ed</sub>"), 44.85, 0.01, "V frontal");
  cerca(v("N<sub>Ed</sub>"), 124.14, 0.005, "NEd"); cerca(v("V<sub>pl,Rd</sub>"), 375.8, 0.005, "Vpl");
  cerca(v("M<sub>Ed</sub>/M<sub>pl,Rd</sub>"), 0.55, 0.01, "M/Mpl");
});

test("SX013: unión articulada con cartela", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "union-cartela"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("a<sub>mín</sub>"), 4.6, 0.005, "a mín"); cerca(v("β"), 0.43, 0.01, "β");
  cerca(v("V<sub>Rd,1</sub>"), 173, 0.005, "VRd1"); cerca(v("F<sub>b,Rd,ver</sub>"), 97.92, 0.01, "Fb ver");
  cerca(v("F<sub>b,Rd,hor</sub>"), 109.44, 0.005, "Fb hor"); cerca(v("V<sub>Rd,2</sub>"), 192, 0.005, "VRd2");
  cerca(v("F<sub>b,w,ver</sub>"), 82.81, 0.005, "Fbw ver"); cerca(v("F<sub>b,w,hor</sub>"), 77.70, 0.005, "Fbw hor");
  cerca(v("V<sub>Rd,8</sub>"), 146, 0.005, "VRd8"); cerca(v("V<sub>Rd</sub>"), 146, 0.005, "VRd");
  cerca(v("N<sub>Rd,u,1</sub>"), 321, 0.005, "Nu1"); cerca(v("N<sub>Rd,u,2</sub>"), 373, 0.005, "Nu2"); cerca(v("N<sub>Rd,u,5</sub>"), 265, 0.005, "Nu5");
  assert.equal(v("Dúctil"), "Sí");
});

test("SX018: empalme de pilar sin contacto", async () => {
  const { EJERCICIOS } = await import("../src/ejercicios.js");
  const { generarPasos } = await import("../src/pasos.js");
  const pasos = generarPasos(EJERCICIOS.find((e) => e.id === "empalme-pilar"));
  const v = (s) => pasos.find((x) => x.simbolo === s).valor;
  cerca(v("N<sub>Ed,fp,c</sub>"), 719, 0.005, "Nfp,c"); cerca(v("N<sub>Ed,fp,t</sub>"), -251, 0.015, "Nfp,t");
  cerca(v("N<sub>Rd,fp,c</sub>"), 1108, 0.03, "NRd,fp,c (χ=1 en SX)"); cerca(v("β<sub>p</sub>"), 0.81, 0.005, "βp");
  cerca(v("F<sub>v,Rd,fp</sub>"), 110, 0.005, "Fv"); cerca(v("(F<sub>b,Rd</sub>)<sub>mín</sub>"), 188, 0.005, "Fb min");
  cerca(v("V<sub>Rd,fp</sub>"), 880, 0.005, "VRd,fp"); cerca(v("N<sub>Ed,wp</sub>"), 222, 0.005, "Nwp");
  cerca(v("N<sub>Rd,wp,c</sub>"), 383, 0.015, "NRd,wp"); cerca(v("V<sub>Rd,wp</sub>"), 418, 0.005, "VRd,wp");
  cerca(v("N<sub>Ed,w</sub>"), 444, 0.005, "Nw"); cerca(v("V<sub>Rd,w</sub>"), 472, 0.005, "VRd,w");
  cerca(v("N<sub>net,u</sub>"), 1042, 0.005, "Nnet"); cerca(v("N<sub>Rd,u</sub>"), 2000, 0.005, "NRd,u");
});

// ---------- Conformados en frío ----------
import * as cf from "../src/conformado.js";
const C200 = { h: 200, b1: 74, b2: 66, c: 20.8, r: 3, tnom: 2, t: 1.96, fyb: 350 };

test("SX022 sección C a flexión: propiedades eficaces", () => {
  const s = cf.seccionCFlexion(C200);
  cerca(s.Abr, 732, 0.005); cerca(s.zb1, 96.88, 0.002);
  cerca(s.ini.lb, 0.789, 0.002); cerca(s.ini.rho, 0.914, 0.002); cerca(s.ini.As, 103.3, 0.002);
  cerca(s.ini.b1, 61.73, 0.002); cerca(s.ini.Is, 3663, 0.002);
  cerca(s.p1.K, 0.439, 0.003); cerca(s.p1.scr, 355.78, 0.002); cerca(s.p1.chi, 0.753, 0.002);
  cerca(s.chi, 0.737, 0.015); // el SX corta la iteración antes
  cerca(s.hc, 101.6, 0.003); cerca(s.psi, -0.949, 0.005); cerca(s.rhow, 0.959, 0.003);
  cerca(s.Aeff, 689.2, 0.003); cerca(s.zc, 102.3, 0.003); cerca(s.Ieff, 4.14e6, 0.005);
  cerca(s.Wc, 40460, 0.005); cerca(s.Wt, 43260, 0.005);
});

test("SX023 sección C a compresión: área eficaz", () => {
  const s = cf.seccionCCompresion(C200);
  cerca(s.ini2.lb, 0.702, 0.002); cerca(s.ini2.As, 100.2, 0.002); cerca(s.ini2.b1, 54.41, 0.002);
  cerca(s.p1.kf, 0.97, 0.005); cerca(s.p1.K1, 0.331, 0.003); cerca(s.p1.K2, 0.406, 0.025);
  cerca(s.p1.s1, 309, 0.003); cerca(s.p1.chi1, 0.701, 0.002); cerca(s.p1.chi2, 0.748, 0.006);
  cerca(s.chi1, 0.683, 0.02); cerca(s.chi2, 0.744, 0.01); cerca(s.r1.be, 36, 0.01); cerca(s.r2.be, 32, 0.01);
  cerca(s.rhow, 0.414, 0.002); cerca(s.Aeff, 436.7, 0.005); cerca(s.zG1, 98.44, 0.005);
});

test("SX024 montante a compresión y SX025 a tracción", () => {
  const s = cf.seccionCCompresion({ h: 100, b1: 40, b2: 40, c: 15, r: 3, tnom: 1, t: 0.96, fyb: 350 });
  cerca(s.Aeff, 118, 0.01); cerca(s.yc, 12.88, 0.002); cerca(s.ycEff, 15.92, 0.003);
  const NEd = (1.35 * 0.6 + 1.5 * 1.5) * 5 + 10;
  cerca(NEd, 25.3, 0.001);
  cerca(NEd / s.NcRd + NEd * s.eNz / 1000 / (1274 * 350 / 1e6), 0.785, 0.01);
  const f = cf.fyMedio({ fyb: 350, fu: 420, t: 0.96, Ag: 198 });
  cerca(f.fya, 359.1, 0.001); cerca(f.fya * 198 / 1000, 71.1, 0.002);
});

test("SX026 vigueta C conformada", () => {
  const v = cf.viguetaC(C200, { L: 5, qG: 0.47, qQ: 1.5, ss: 80 });
  cerca(v.b.Igr, 4.496e6, 0.001); cerca(v.MEd, 9.03, 0.002); cerca(v.McRd, 14.16, 0.006);
  cerca(v.VplRd, 78.42, 0.001); cerca(v.lw, 1.427, 0.001); cerca(v.VbRd, 45.7, 0.002);
  cerca(v.RwRd, 7.396, 0.001); cerca(v.sgr, 132.7, 0.002); cerca(v.Ific, 4.361e6, 0.002); cerca(v.flecha, 17.51, 0.003);
});

test("SX028 unión con tornillos autorroscantes", () => {
  const r = cf.tornilloAutorroscante({ d: 6.3, t: 1.16, t1: 1.46, fu: 420, nf: 4, Anet: 298 - 2 * 6.3 * 1.46, FvRk: 13.5 });
  cerca(r.a1, 1.373, 0.001); cerca(r.alfa, 1.498, 0.001); cerca(r.FbRd, 3.68, 0.002);
  cerca(r.FnRd, 93.95, 0.001); cerca(r.FvRd, 10.8, 0.001); cerca(3 / r.FRd, 0.815, 0.002);
});

test("SX027 montante doble C a compresión y flexión", () => {
  const NEd = (1.35 * 0.6 + 1.5 * 1.5) * 5 / 2 + 5, MEd = 1.5 * 0.704 * 0.6 * 2.75 ** 2 / 8;
  cerca(NEd, 12.65, 0.001); cerca(MEd, 0.6, 0.002);
  const r = cf.montanteFlexocompresion({ A: 592, Aeff: 322, Iy: 1.936e6, Iz: 19.13e4, Iw: 4.931e8, It: 266, Weff: 22268, fyb: 350 }, { H: 2.75, NEd, MEd });
  cerca(r.seccion, 0.189, 0.005); cerca(r.ly, 0.461, 0.002); cerca(r.by.chi, 0.936, 0.002); cerca(r.lz, 1.466, 0.002); cerca(r.bz.chi, 0.355, 0.003);
  cerca(r.NcrT, 43.57, 0.002); cerca(r.bT.chi, 0.305, 0.003); cerca(r.Mcr, 3.23, 0.003); cerca(r.lLT, 1.553, 0.002); cerca(r.bLT.chi, 0.323, 0.003);
  cerca(r.Ncry, 531, 0.002); cerca(r.Ncrz, 52, 0.01); cerca(r.CmLT, 1.364, 0.003); cerca(r.kyy, 1.395, 0.002); cerca(r.kzy, 1.16, 0.003);
  cerca(r.eta1, 0.452, 0.003); cerca(r.eta2, 0.593, 0.003);
});

test("CTE nieve: Albacete (EA_Correas_2008) y tabla E.2", async () => {
  const cte = await import("../src/cte.js");
  const alfa = Math.atan(0.2) * 180 / Math.PI;
  cerca(cte.muNieve(alfa), 1, 0.001);
  cerca(cte.NIEVE_CAPITALES.Albacete[1] * 1.53 * Math.cos(alfa * Math.PI / 180), 0.90, 0.005);
  cerca(cte.nieveTerreno(4, 950).sk, 1.1, 0.001);
  cerca(cte.nieveTerreno(1, 690).sk, 0.99, 0.001);
  cerca(cte.muNieve(45), 0.5, 0.001);
  assert.ok(Number.isNaN(cte.nieveTerreno(1, 1700).sk));
});

test("Pilar de esquina DB SE-A (hoja CTE_Pilares_de_esquina2009)", async () => {
  const cte = await import("../src/cte.js");
  const r = cte.pilarEsquinaSEA(perfil("HEB 240"), { grado: "S275", H: 5, Llt: 5, qy: 4.4, qz: 3, NEd: 160, It: 110e4 });
  cerca(r.fy, 265, 0.001); cerca(r.by.chi, 0.9324, 0.002); cerca(r.bz.chi, 0.7550, 0.002); cerca(r.lLT, 0.4862, 0.003);
  cerca(r.bLT.chi, 0.9285, 0.002); cerca(r.ky, 1.0118, 0.001); cerca(r.kz, 1.0555, 0.001); cerca(r.kyLT, 0.9828, 0.001);
  cerca(r.eta1, 0.1212, 0.005); cerca(r.eta2, 0.1774, 0.005);
  const s = cte.pilarEsquinaSEA(perfil("HEB 160"), { grado: "S275", H: 5, Llt: 5, qy: 4.4, qz: 3, NEd: 160, It: 33.2e4 });
  cerca(s.eta1, 0.3197, 0.005); cerca(s.eta2, 0.5114, 0.005);
});

test("SX014 viga mixta secundaria", async () => {
  const mx = await import("../src/mixta.js");
  const p = perfil("IPE 270");
  const c = mx.conectorPRd({ d: 19, hsc: 100, fu: 450, fck: 25, Ecm: 31000, hp: 58, b0: 82 });
  cerca(c.Pacero, 81.66, 0.001); cerca(c.Phorm, 73.73, 0.001); cerca(c.kt, 0.717, 0.002); cerca(c.PRd, 52.86, 0.002);
  const r = mx.vigaMixta(p, { fy: 355, L: 7.5, s: 3, h: 120, hp: 58, b1: 62, b2: 101, e: 207, gk: 0.75, qk: 2.5, EcmP: 31000, Ecm: 33000 });
  cerca(r.beff, 1.875, 0.001); cerca(r.beff0, 1.406, 0.002); cerca(r.Ncf, 1647, 0.002); cerca(r.Nc, 952, 0.01); cerca(r.eta, 0.578, 0.01);
  cerca(r.etaMin, 0.475, 0.001); cerca(r.Npla, 1631, 0.001); cerca(r.hn, 263, 0.003); cerca(r.MRd, 301.7, 0.005);
  cerca(r.VplRd, 453.8, 0.001); cerca(r.vEd, 2.05, 0.01); cerca(r.vMax, 4.5, 0.001); cerca(r.Asf, 73.05, 0.01);
  cerca(r.I0.I / 1e4, 24540, 0.015); cerca(r.IL.I / 1e4, 18900, 0.015); cerca(r.w, 16, 0.01);
});

test("SX015 viga mixta principal", async () => {
  const mx = await import("../src/mixta.js");
  const r = mx.vigaMixtaPrincipal(perfil("IPE 400"), { fy: 355, L: 9, a: 3, Ls: 6, glosa: 2.62, gsec: 0.354, gk: 0.75, qk: 2.5, qc: 0.75, h: 140, hp: 58, b1: 62, b2: 101, nCon: 31, sf: 200 });
  cerca(r.MEdc, 269.2, 0.002); cerca(r.Mpl, 463.98, 0.001); cerca(r.MEd, 465.6, 0.002); cerca(r.VEd, 156.2, 0.002);
  cerca(r.beff, 2.25, 0.001); cerca(r.kl, 0.614, 0.01); cerca(r.PRd, 45.27, 0.01); cerca(r.Ncf, 2614, 0.001); cerca(r.eta, 0.537, 0.01);
  cerca(r.etaMin, 0.52, 0.001); cerca(r.hn, 388, 0.003); cerca(r.MRd, 738, 0.015); cerca(r.VplRd, 874.97, 0.001);
  cerca(r.vEd, 1.9, 0.01); cerca(r.Asf, 71.6, 0.01); cerca(r.I0 / 1e4, 82458, 0.005); cerca(r.IL / 1e4, 62919, 0.005);
  cerca(r.wG, 27.3, 0.01); cerca(r.wT, 2.6, 0.03); cerca(r.wQ, 6.7, 0.01); cerca(r.w, 36.6, 0.01);
  cerca(r.lLT, 300 / 3.95 / 85, 0.005); // SN002 actual (el SX015 usa 89)
});

test("SX009 losa mixta", async () => {
  const mx = await import("../src/mixta.js");
  const r = mx.losaMixta({ fyp: 320, t: 0.778, Ap: 955, Ip: 330000, eG: 19, bAla: 30, MpaRk: 5.29, MposRk: 3.41, MnegRk: 2.86, RwRk: 34, tauRk: 0.306, ht: 120, hp: 45, dp: 101, b0: 650, bw: 400, fck: 25, Ecm: 31000, Lp: 1.8, L: 3.6, gp: 0.09, gc: 2.6, q2: 1.5, MgNeg: 1.01, MqNeg: 0.55, Fg: 5.75, Fq: 3.15, g1: 2.6, g2: 1.2, q: 5, psi1: 0.7 });
  cerca(r.MposEd, 1.78, 0.005); cerca(r.MnegEd, 2.18, 0.005); cerca(r.FEd, 12.5, 0.005); cerca(r.inter, 1.13, 0.005);
  cerca(r.sigma, 63.8, 0.01); cerca(r.lp, 0.36, 0.02); cerca(r.ds, 3.6, 0.01); cerca(r.MEd, 20.5, 0.003); cerca(r.VEd, 22.7, 0.003);
  cerca(r.xpl, 21.6, 0.003); cerca(r.Mpl, 27.5, 0.003); cerca(r.Lx, 1247, 0.002); cerca(r.AsMin, 300, 0.001);
  cerca(r.xc, 35.4, 0.01); cerca(r.Ibc, 5.92e6, 0.01); cerca(r.xu, 58.3, 0.001); cerca(r.Ib, 9.7e6, 0.01);
  cerca(r.dG, 1.23, 0.01); cerca(r.dg, 0.67, 0.01); cerca(r.dq, 2.86, 0.01); cerca(r.dc, 4.76, 0.01);
  cerca(r.k, 2, 0.001); cerca(r.VRdc, 35.7, 0.003); // EC2 limita k a 2 (el SX usa 2,4 → 42,8)
});

test("Fuego: SX046 viga, SX043 y SX044 pilar", async () => {
  const f = await import("../src/fuego.js");
  cerca(f.ISO(15), 738.6, 0.001); cerca(f.kyTheta(614), 0.436, 0.005);
  const v = f.vigaFuego(perfil("IPE 300"), { fy: 275, L: 7.4, gk: 4.8, qk: 7.8, psi: 0.3, caras: 3, tiempo: 15 });
  cerca(v.eta, 0.393, 0.002); cerca(v.MfiEd, 48.9, 0.003); cerca(v.AmV, 188, 0.003); cerca(v.ksh, 0.667, 0.003);
  cerca(v.ta, 613.8, 0.001); cerca(v.MfiRd, 107.6, 0.005); cerca(v.VfiRd, 177.8, 0.005);
  const c = f.pilarFuego(perfil("HEB 180"), { fy: 355, L: 3.5, NGk: 370, NQk: 350, psi: 0.3, kL: 0.7, caras: 4, tiempo: 15 });
  cerca(c.NfiEd, 475, 0.002); cerca(c.AmVb, 110, 0.005); cerca(c.ta, 565, 0.01); cerca(c.lam, 0.702, 0.002); cerca(c.NbfiRd, 772.5, 0.02);
  const c2 = f.pilarFuego(perfil("HEB 180"), { fy: 355, L: 3.5, NGk: 370, NQk: 350, psi: 0.3, kL: 0.7, caras: 4, tiempo: 90, protegido: true, tipoProt: "contorno", dp: 20, lp: 0.12, cp: 1100, rhop: 550 });
  cerca(c2.AmV, 159, 0.003); cerca(c2.ta, 554, 0.002); cerca(c2.ky, 0.613, 0.003); cerca(c2.kE, 0.444, 0.003);
  cerca(c2.lamT, 0.825, 0.002); cerca(c2.chi, 0.581, 0.002); cerca(c2.NbfiRd, 825, 0.002);
});

test("Fuego paramétrico: SX042, SX045, SX047", async () => {
  const f = await import("../src/fuego.js");
  const c = f.compartimento({ a: 8.5, b: 10, h: 3.15, hop: 1.537, bop: 3.85, nop: 4, qfk: 511, rhoS: 2300, cS: 840, lS: 1.57, rhoW: 500, cW: 840, lW: 0.22, tlimMin: 20 });
  cerca(c.At, 286.55, 0.001); cerca(c.bm, 1234, 0.002); cerca(c.O, 0.1024, 0.002); cerca(c.G, 5.791, 0.002);
  cerca(c.qtd, 181.8, 0.01); cerca(c.tmax, 0.355, 0.01); cerca(c.thMax, 1052, 0.002); assert.ok(c.ventilacion);
  const g = f.curvaParametrica({ G: 1.372, tmax: 0.56 }); cerca(g.thMax, 904, 0.002); cerca(g.vel, 558, 0.002);
  const pil = f.pilarFuego(perfil("HEB 180"), { fy: 355, L: 3.5, NGk: 370, NQk: 350, psi: 0.3, kL: 0.7, caras: 4, protegido: true, tipoProt: "cajon", dp: 20, lp: 0.2, cp: 1700, rhop: 800, curva: "parametrica", Gamma: 1.372, tmaxP: 33.6, tiempo: 60 });
  cerca(pil.AmV, 110, 0.005); cerca(pil.ta, 427, 0.003); cerca(pil.tAtMax, 77, 0.03); cerca(pil.ky, 0.941, 0.005); cerca(pil.NbfiRd, 1260, 0.01);
  const v = f.vigaFuego(perfil("IPE 300"), { fy: 275, L: 7.4, gk: 4.8, qk: 7.8, psi: 0.3, caras: 3, protegido: true, tipoProt: "contorno", dp: 10, lp: 0.12, cp: 1100, rhop: 550, curva: "parametrica", Gamma: 5.794, tmaxP: 22, tiempo: 60 });
  cerca(v.ta, 582, 0.002); cerca(v.ky, 0.525, 0.005); cerca(v.MfiRd, 106.7, 0.005); cerca(v.VfiRd, 214.1, 0.005);
});

test("Fuego: SX048 viga con pandeo lateral", async () => {
  const f = await import("../src/fuego.js");
  const r = f.vigaFuegoVuelco(perfil("HEA 280"), { fy: 235, L: 7.6, c: 4.6, Gk: 35, Qk: 43, psi: 0.3, C1: 1.77, protegido: true, tipoProt: "contorno", caras: 4, dp: 10, lp: 0.12, cp: 1100, rhop: 550, tiempo: 30 });
  cerca(r.MEd, 202.8, 0.002); cerca(r.MfiEd, 87.0, 0.002); cerca(r.Mcr, 1362.7, 0.003); cerca(r.AmV, 165, 0.003);
  cerca(r.ta, 396, 0.002); cerca(r.kE, 0.704, 0.002); assert.equal(r.cl.clase, 3); cerca(r.VfiRd, 430.6, 0.002);
  cerca(r.MbfiRd, 167.6, 0.025); // el SX usa Wpl en la esbeltez
});

test("Fuego: SX036 viga cajón", async () => {
  const f = await import("../src/fuego.js");
  const r = f.vigaCajonFuego({ fy: 355, b: 450, h: 700, tf: 25, tw: 25, L: 35, gk: 9.32, qk: 11.25, psi: 0, tiempo: 30 });
  assert.equal(r.clase, 1); cerca(r.MfiEd, 1427.1, 0.001); cerca(r.AmV, 40, 0.001); cerca(r.Wpl, 12875000, 0.001);
  cerca(r.Mfi0, 4570.6, 0.001); cerca(r.mu0, 0.31, 0.01); cerca(r.tcr, 659, 0.003);
  cerca(r.ta, 646, 0.02); // el SX da 646 °C; con la fórmula paso a paso salen 636 °C
});

test("Fuego: SX037 losa mixta (EN 1994-1-2 Anexo D)", async () => {
  const f = await import("../src/fuego.js");
  const r = f.losaMixtaFuego({ ht: 140, h1: 89, h2: 51, l1: 115, l2: 140, l3: 38, fyp: 350, Ainf: 120.4, Aalma: 90.4, Asup: 32.7, phiBar: 10, fyBar: 500, u1: 70, u2: 70, u3: 61, alfa: 104, fc: 25, tiempo: 90, L: 4.8, g: 4.62, q: 5, psi: 0.6 });
  cerca(r.MEd, 39.56, 0.002); cerca(r.MfiEd, 21.94, 0.01); cerca(r.ArL, 27, 0.02); cerca(r.phi, 0.119, 0.005); cerca(r.ti, 131.48, 0.01);
  cerca(r.tInf, 960.29, 0.002); cerca(r.tAlma, 781.6, 0.002); cerca(r.tSup, 580.87, 0.003); cerca(r.zz, 2.72, 0.002); cerca(r.tBar, 364.19, 0.01);
  cerca(r.partes[0].k, 0.038, 0.02); cerca(r.partes[1].k, 0.081, 0.02); cerca(r.partes[2].k, 0.344, 0.01); cerca(r.partes[3].k, 0.962, 0.005); // Tabla 3.4 a 364 °C (el SX toma 0,930)
  cerca(r.zpl, 13.79, 0.04); cerca(r.Mnerv, 3.42, 0.03); cerca(r.MfiRd, 22.51, 0.03);
});

test("Fuego: SX038 viga parcialmente embebida (Anexo F)", async () => {
  const f = await import("../src/fuego.js");
  const r = f.vigaEmbebidaFuego(perfil("IPE 500"), { fy: 355, hc: 160, beff: 3000, hpRe: 51, As: 1410, fys: 500, u1: 110, us1: 60, bc: 200, fc: 25, L: 12, gk: 21, qk: 30, psi: 0.8, tiempo: 90 });
  cerca(r.MfiEd, 810, 0.001); cerca(r.hch, 109, 0.001); cerca(r.bfiu, 124, 0.001); cerca(r.hl, 77.7, 0.002); cerca(r.ka, 0.1, 0.01);
  cerca(r.u, 29.88, 0.001); cerca(r.kr, 0.51, 0.01); cerca(r.Cc, 6948.8, 0.001); cerca(r.zpl, 43.1, 0.005); cerca(r.MfiRd, 942.7, 0.002);
  assert.ok(r.okMin && r.enLosa);
});

test("Fuego: SX039 pilar parcialmente embebido (Anexo G)", async () => {
  const f = await import("../src/fuego.js");
  const r = f.pilarEmbebidoFuego(perfil("HEB 300"), { fy: 235, nBar: 4, phiBar: 25, fs: 500, u1: 50, u2: 50, fc: 25, L: 4, kL: 0.5, Gk: 960, Qk: 612.5, psi: 0.3, tiempo: 60 });
  cerca(r.NfiEd, 1143.8, 0.001); cerca(r.AmV, 13.3, 0.005); cerca(r.tf, 807, 0.002); cerca(r.kyf, 0.107, 0.01); cerca(r.Nf, 286.7, 0.01);
  cerca(r.hwfi, 30.4, 0.003); cerca(r.Nw, 399.3, 0.002); cerca(r.tc, 336, 0.002); cerca(r.kc, 0.814, 0.002); cerca(r.Nc, 1017.3, 0.002);
  cerca(r.EIc, 9.09e8, 0.003); cerca(r.Ns, 956.5, 0.003); cerca(r.Npl, 2659.8, 0.002); cerca(r.EIeff, 4.7e9, 0.005);
  cerca(r.lam, 0.48, 0.005); cerca(r.NfiRd, 2287.4, 0.01); assert.ok(r.okApl);
});

test("Fuego: SX040 tubo relleno (Anexo H)", async () => {
  const f = await import("../src/fuego.js");
  const capas = [[35, 0, 124], [70, 35, 134], [105, 70, 164], [140, 105, 221], [175, 140, 303], [210, 175, 415], [245, 210, 577], [280, 245, 814]];
  const r = f.tuboRellenoFuego({ b: 300, t: 10, Aa: 11500, Ia: 16026, nBar: 8, phiBar: 20, capaBar: 6, fay: 355, fsy: 500, fc: 29, Lth: 3.8, capas, tAcero: 953 });
  cerca(r.tubo.fap, 11.0, 0.01); cerca(r.tubo.fay, 17.5, 0.005); cerca(r.tubo.E, 11671, 0.001);
  cerca(r.barra.fap, 301, 0.005); cerca(r.barra.fay, 449, 0.005); cerca(r.barra.E, 107200, 0.001); cerca(r.Is, 17.53e6, 0.002);
  cerca(r.capas[0].fc, 28.7, 0.005); cerca(r.capas[7].fc, 4.07, 0.005); cerca(r.capas[3].ecu, 0.0058, 0.01);
  cerca(r.ini.Ncr, 3148, 0.005); cerca(r.ini.Npl, 335, 0.005); cerca(r.NfiRd, 1675, 0.03);
});

test("Tubos SHS/RHS: propiedades de catálogo y pilar SX004 con tubo", async () => {
  const T = await import("../src/tubos.js"), E = await import("../src/ec3.js");
  // EN 10210-2 (catálogo): SHS 200×10 A 74,9 cm², I 4470 cm⁴, Wel 447, Wpl 531 cm³ ; SHS 100×5: 18,7 / 279 / 55,9 / 66,4
  let p = T.perfilTubo("SHS 200×10"); cerca(p.A, 7490, 0.002); cerca(p.Iy, 4470e4, 0.002); cerca(p.Wely, 447e3, 0.002); cerca(p.Wply, 531e3, 0.002);
  p = T.perfilTubo("SHS 100x5"); cerca(p.A, 1870, 0.003); cerca(p.Iy, 279e4, 0.003); cerca(p.Wply, 66.4e3, 0.003);
  // SX040: SHS 300×10 con A = 11500 mm² e I = 16026 cm⁴
  p = T.perfilTubo("SHS 300×10"); cerca(p.A, 11500, 0.002); cerca(p.Iy, 16026e4, 0.001);
  // EN 10219-2 conformado en frío: SHS 200×10 A 72,6 cm², I 4251 cm⁴
  const pc = T.perfilTubo("SHS 200×10", { conformado: true }); cerca(pc.A, 7257, 0.003); cerca(pc.Iy, 4251e4, 0.003);
  // RHS 200×100×8: Iy 2234, Iz 739 cm⁴
  const pr = T.perfilTubo("RHS 200×100×8"); cerca(pr.Iy, 2234e4, 0.003); cerca(pr.Iz, 739e4, 0.003);
  // Pilar del SX004 con SHS 300×10, curva a: a mano λ = 0,721, χ = 0,837, Nb = 2262 kN
  const r = T.pilarTubo(p, E.acero("S235", 10), { Lcr_y: 8000, Lcr_z: 5600, NEd: 2000 });
  cerca(r.y.lam, 0.721, 0.002); cerca(r.chi, 0.837, 0.002); cerca(r.NbRd, 2262, 0.002);
});

test("Tenacidad: SX005 subgrado S355 (EN 1993-1-10)", async () => {
  const T = await import("../src/tenacidad.js");
  const r = T.subgrado({ grado: "S355", t: 16, TEd: -30, sigmaEd: 431.1e6 / 1928e3, fyNom: 355 });
  cerca(r.fyt, 351, 0.001); cerca(r.sig, 0.64, 0.01);
  cerca(r.filas[0].tmax, 21.6, 0.02); assert.equal(r.elegido.sub, "JR");
  assert.equal(r.filas[1].cons, 25); assert.equal(r.elegidoCons.sub, "J0");
});

test("Pórticos: SX006 y SX008 (αcr)", async () => {
  const P = await import("../src/portico.js"), F = await import("../src/perfiles.js");
  const s = (n) => { const p = F.perfil(n); return { A: p.A, I: p.Iy }; };
  const base = { vanos: [6, 6], alturas: [3.5, 3.5], pilar: { A: 7808, I: 5696e4 }, viga: { A: 8446, I: 23130e4 }, q: [38.9, 38.9] };
  let r = P.estabilidadPortico({ ...base, base: "empotrada" });
  cerca(r.Himp[0] / 1e3, 1.44, 0.005); cerca(r.an.desp[r.mod.id(0, 2)].ux, 0.69, 0.01); cerca(r.an.desp[r.mod.id(0, 1)].ux, 0.31, 0.02);
  cerca(r.alfaCr, 27.06, 0.01);
  r = P.estabilidadPortico({ ...base, base: "articulada" });
  cerca(r.an.desp[r.mod.id(0, 2)].ux, 1.79, 0.005); cerca(r.an.desp[r.mod.id(0, 1)].ux, 1.34, 0.005);
  cerca(r.plantas[0].alfa, 23.99, 0.01); cerca(r.plantas[1].alfa, 8.06, 0.01); cerca(r.alfaCr, 6.79, 0.005); cerca(r.amplif, 1.172, 0.002);
  r = P.estabilidadPortico({ vanos: [7, 7], alturas: [3.5, 3.5], pilar: { ext: s("HEA 200"), int: s("HEA 220") }, viga: [s("IPE 450"), s("IPE 400")], base: "empotrada", q: [107.3, 82.1], enNudos: true });
  cerca(r.imp.phi, 3.09e-3, 0.003); cerca(r.Himp[1] / 1e3, 3.55, 0.005); cerca(r.Himp[0] / 1e3, 4.64, 0.005);
  cerca(r.plantas[0].alfa, 15.66, 0.02); cerca(r.plantas[1].alfa, 8.79, 0.015); cerca(r.alfaCr, 7.51, 0.02);
});

test("Vigas: SX007 carga puntual arriostrada y SX011 momentos en apoyos", async () => {
  const { TIPOS } = await import("../src/pasos.js");
  const v = (t, d) => Object.fromEntries(TIPOS[t].pasos(d).map((s) => [s.titulo, s.valor]));
  let r = v("viga_puntual", { perfil: "IPEA 600", acero: "S355", L: 10, FG: 147, FQ: 87.5, arriostradaCentro: true });
  cerca(r["Momento máximo de cálculo"], 842.13, 0.002); cerca(r["Momento crítico de pandeo lateral"], 1590, 0.005);
  cerca(r["Coeficiente de reducción χLT"], 0.740, 0.005); cerca(r["Factor f de distribución de momentos"], 0.876, 0.003);
  cerca(r["Resistencia a pandeo lateral"], 942.22, 0.005); cerca(r["Resistencia plástica a cortante"], 1437, 0.002); cerca(r["Flecha con G + Q"], 28.85, 0.003); cerca(r["Flecha con Q"], 10.47, 0.003);
  r = v("viga_momentos_apoyo", { perfil: "IPE 500", acero: "S355", L: 9.8, MGA: 5, MQA: 55, MGB: 5, MQB: 35.2 });
  cerca(r["Momento de cálculo en A"], 89.3, 0.002); cerca(r["Relación de momentos"], 0.666, 0.002); cerca(r["Esbeltez a pandeo lateral"], 2.675, 0.005);
  cerca(r["Coeficiente de reducción χLT"], 0.140, 0.01); cerca(r["Resistencia a pandeo lateral"], 109, 0.01);
});

test("Pórticos: SX030 análisis de nave a dos aguas", async () => {
  const P = await import("../src/portico.js");
  const r = P.analisisNave({ L: 30, hAlero: 5.988, alfa: 5, base: "articulada", pilar: P.seccionPRS(800, 250, 6, 12), dintel: P.seccionPRS(800, 240, 6, 12), g: 2.16, s: 4.45 });
  cerca(Math.abs(r.H1), 111.28, 0.005); cerca(Math.abs(r.V1), 167.12, 0.003); cerca(r.alfaCr, 29.98, 0.01);
  cerca(r.imp.phi, 1 / 312, 0.005); cerca(r.Heq, 0.535, 0.01); cerca(Math.max(r.Mrodilla, r.Mrodilla2), 670.6, 0.005);
  cerca(r.Npilar, 167.4, 0.003); cerca(r.Vpilar, 112.0, 0.01); cerca(r.wGS, 74, 0.01); cerca(r.wS, 44, 0.015);
});

test("Uniones: SX031 unión de alero (jarret)", async () => {
  const U = await import("../src/uniones.js"), F = await import("../src/perfiles.js");
  const r = U.jarretPortico(F.perfil("IPE 500"), F.perfil("IPE 450"), U.tornillo("M24", "8.8"), { fy: 355, fu: 510, tp: 20, bp: 200, hp: 990, ex: 50, d1: 90, d2: 100, p: 90, p2: 350, w: 100, ep: 50, ec: 50, th: 5, atf: 8, aw: 6, acf: 6, epl: 40, nt: 5, alfa: 6.3, Wh: 3373.68e3, hh: 845.4, ts: 10, rigidizador: true, e1v: 130 });
  cerca(r.mx, 30.95, 0.002); cerca(r.mp1, 38.51, 0.002); cerca(r.mp2, 36.29, 0.002); cerca(r.mc1, 28.1, 0.002);
  [298, 294, 291, 291, 291].forEach((v, k) => cerca(r.filas[k].Ft, v, 0.005));
  cerca(r.Fcwc, 385, 0.005); cerca(r.Fcfh, 1231, 0.002); cerca(r.Vwpm, 1726, 0.01);
  cerca(r.Fr[4], 57, 0.03); cerca(r.MjRd, 912, 0.003); cerca(r.Fv, 136, 0.005); cerca(r.Fbc, 353, 0.005); cerca(r.Fbp, 441, 0.005); cerca(r.VRd, 272, 0.005);
});

test("Uniones: SX034 angular atornillado a cartela", async () => {
  const U = await import("../src/uniones.js");
  const r = U.angularCartela({ A: 2270, t: 12 }, U.tornillo("M20", "8.8"), { n1: 3, e1: 50, p1: 80, e2: 80 }, { NEd: 250, tg: 15, aw: 4, lw: 250, ang: 40, fu: 430 });
  cerca(r.Fv, 94.08, 0.002); cerca(r.NRd1, 282, 0.002); cerca(r.FbE, 156.9, 0.01); cerca(r.FbI, 198.1, 0.01); cerca(r.NRd2, 471, 0.01);
  cerca(r.beta, 0.59, 0.005); cerca(r.NRd3, 407, 0.005); cerca(r.fvw, 233.66, 0.001); cerca(r.NRdw, 467, 0.002); cerca(r.NEdh, 161, 0.003);
});

test("Robustez: SX020 atado de barras", async () => {
  const { TIPOS } = await import("../src/pasos.js");
  const v = TIPOS.atado_robustez.pasos({ gk: 3.5, qk: 3, psi: 0.5, s: 10, L: 6, Ac: 60 }).map((p) => p.valor);
  cerca(v[0], 240, 0.001); cerca(v[2], 553.5, 0.001);
});

test("Uniones: SX033 celosía sobre pilar", async () => {
  const U = await import("../src/uniones.js");
  const r = U.chapaFrontalArticulada({ tw: 5.5 }, { hp: 200, bp: 260, tp: 10, fy: 355, fu: 510 }, U.tornillo("M24", "8.8"), { n1: 2, n2: 2, e1: 65, p1: 70, e2: 50, e2c: 70, p3: 160, a: 4 }, { acero_viga: "S355", fyv: 355, fyc: 275, tfc: 19, nAlmas: 2, hAlma: 160 });
  cerca(r.ductil, 12.86, 0.002); cerca(r.amin, 2.5, 0.02); cerca(r.FvRd, 135.55, 0.001); cerca(r.VRd1, 434, 0.002);
  cerca(r.FbRd, 159.12, 0.01); cerca(r.VRd2, 636, 0.01); cerca(r.VRd8, 325, 0.003);
});
