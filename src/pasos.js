// Generadores de pasos: convierten los datos de un ejercicio en la secuencia de cálculo
// que el usuario resuelve paso a paso. Cada paso:
//   { titulo, simbolo, unidad, valor, dec, formula, sustitucion, ref, tipo, opciones, nota }
// tipo: "numero" (se pide el valor), "opcion" (se elige entre opciones), "info" (solo se muestra).

import { perfil, perfilU } from "./perfiles.js";
import * as ec3 from "./ec3.js";
import * as ec1 from "./ec1.js";
import * as un from "./uniones.js";

export const fmt = (x, d = 2) =>
  typeof x === "number" ? x.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }) : String(x);

const num = (o) => ({ tipo: "numero", tol: 0.01, ...o });
const opc = (o) => ({ tipo: "opcion", ...o });
const info = (o) => ({ tipo: "info", ...o });

// ---------- Bloques reutilizables ----------
function pasosMaterial(p, m) {
  return [
    num({
      titulo: "Límite elástico", simbolo: "f<sub>y</sub>", unidad: "N/mm²", valor: m.fy, dec: 0, tol: 0,
      formula: `Acero ${m.grado}, espesor máximo t<sub>f</sub> = ${fmt(p.tf, 1)} mm`,
      sustitucion: `t ${p.tf <= 40 ? "≤" : ">"} 40 mm → f<sub>y</sub> = ${m.fy} N/mm²`,
      ref: "EN 1993-1-1 Tabla 3.1",
    }),
    num({
      titulo: "Parámetro ε", simbolo: "ε", unidad: "", valor: m.eps, dec: 3, tol: 0.005,
      formula: "ε = √(235 / f<sub>y</sub>)", sustitucion: `ε = √(235 / ${m.fy}) = ${fmt(m.eps, 3)}`,
      ref: "EN 1993-1-1 Tabla 5.2",
    }),
  ];
}

function pasosClasificacion(p, m, modo = "flexion") {
  const cl = ec3.claseSeccionI(p, m, modo);
  const limAlma = modo === "flexion" ? "72ε / 83ε / 124ε" : "33ε / 38ε / 42ε";
  return {
    cl,
    pasos: [
      num({
        titulo: "Ala: esbeltez c/t", simbolo: "c/t<sub>f</sub>", unidad: "", valor: cl.ala.esbeltez, dec: 2,
        formula: "c = (b − t<sub>w</sub> − 2r) / 2 ;  c/t<sub>f</sub>",
        sustitucion: `c = (${p.b} − ${fmt(p.tw, 1)} − 2·${p.r}) / 2 = ${fmt(cl.ala.c, 1)} mm → c/t<sub>f</sub> = ${fmt(cl.ala.esbeltez, 2)}`,
        ref: "EN 1993-1-1 Tabla 5.2 (hoja 2)",
        nota: `Límites clase 1/2/3: 9ε / 10ε / 14ε = ${cl.ala.limites.map((x) => fmt(x, 1)).join(" / ")}`,
      }),
      opc({ titulo: "Clase del ala", simbolo: "Clase ala", valor: cl.ala.clase, opciones: [1, 2, 3, 4], ref: "EN 1993-1-1 Tabla 5.2" }),
      num({
        titulo: `Alma (${modo === "flexion" ? "flexión" : "compresión"}): esbeltez c/t`, simbolo: "c/t<sub>w</sub>", unidad: "",
        valor: cl.alma.esbeltez, dec: 2,
        formula: "c = h − 2t<sub>f</sub> − 2r ;  c/t<sub>w</sub>",
        sustitucion: `c = ${p.h} − 2·${fmt(p.tf, 1)} − 2·${p.r} = ${fmt(cl.alma.c, 1)} mm → c/t<sub>w</sub> = ${fmt(cl.alma.esbeltez, 2)}`,
        ref: "EN 1993-1-1 Tabla 5.2 (hoja 1)",
        nota: `Límites clase 1/2/3: ${limAlma} = ${cl.alma.limites.map((x) => fmt(x, 1)).join(" / ")}`,
      }),
      opc({ titulo: "Clase del alma", simbolo: "Clase alma", valor: cl.alma.clase, opciones: [1, 2, 3, 4], ref: "EN 1993-1-1 Tabla 5.2" }),
      opc({
        titulo: "Clase de la sección", simbolo: "Clase", valor: cl.clase, opciones: [1, 2, 3, 4],
        formula: "La más desfavorable entre ala y alma", ref: "EN 1993-1-1 §5.5.2(6)",
      }),
    ],
  };
}

function pasosPandeoEje(p, m, eje, Lcr, NEd) {
  const r = ec3.pandeoFlexion(p, m, eje === "y" ? Lcr : 1, eje === "z" ? Lcr : 1, NEd)[eje];
  const I = eje === "y" ? p.Iy : p.Iz;
  return {
    r,
    pasos: [
      num({
        titulo: `Axil crítico eje ${eje}`, simbolo: `N<sub>cr,${eje}</sub>`, unidad: "kN", valor: r.Ncr, dec: 1,
        formula: `N<sub>cr,${eje}</sub> = π²·E·I<sub>${eje}</sub> / L<sub>cr,${eje}</sub>²`,
        sustitucion: `π² · 210000 · ${fmt(I / 1e4, 0)}·10⁴ / ${fmt(Lcr, 0)}² = ${fmt(r.Ncr, 1)} kN`,
        ref: "EN 1993-1-1 §6.3.1.2",
      }),
      num({
        titulo: `Esbeltez adimensional eje ${eje}`, simbolo: `λ̄<sub>${eje}</sub>`, unidad: "", valor: r.lambda, dec: 3, tol: 0.01,
        formula: `λ̄ = √(A·f<sub>y</sub> / N<sub>cr</sub>)`,
        sustitucion: `√(${fmt(p.A / 100, 1)}·10² · ${m.fy} / ${fmt(r.Ncr, 1)}·10³) = ${fmt(r.lambda, 3)}`,
        ref: "EN 1993-1-1 §6.3.1.2(1)",
      }),
      opc({
        titulo: `Curva de pandeo eje ${eje}`, simbolo: `Curva ${eje}`, valor: r.curva, opciones: ["a0", "a", "b", "c", "d"],
        formula: `h/b = ${fmt(p.h / p.b, 2)} ; t<sub>f</sub> = ${fmt(p.tf, 1)} mm ; ${m.grado}`,
        sustitucion: `Curva ${r.curva} → α = ${r.alfa}`, ref: "EN 1993-1-1 Tablas 6.1 y 6.2",
      }),
      num({
        titulo: `Coeficiente φ eje ${eje}`, simbolo: `φ<sub>${eje}</sub>`, unidad: "", valor: r.phi, dec: 3, tol: 0.01,
        formula: "φ = 0,5·[1 + α·(λ̄ − 0,2) + λ̄²]",
        sustitucion: `0,5·[1 + ${r.alfa}·(${fmt(r.lambda, 3)} − 0,2) + ${fmt(r.lambda, 3)}²] = ${fmt(r.phi, 3)}`,
        ref: "EN 1993-1-1 §6.3.1.2(1)",
      }),
      num({
        titulo: `Coeficiente de reducción eje ${eje}`, simbolo: `χ<sub>${eje}</sub>`, unidad: "", valor: r.chi, dec: 3, tol: 0.01,
        formula: "χ = 1 / [φ + √(φ² − λ̄²)] ≤ 1",
        sustitucion: `1 / [${fmt(r.phi, 3)} + √(${fmt(r.phi, 3)}² − ${fmt(r.lambda, 3)}²)] = ${fmt(r.chi, 3)}`,
        ref: "EN 1993-1-1 §6.3.1.2(1)",
      }),
    ],
  };
}

function pasosCompresion(p, m, Lcr_y, Lcr_z, NEd) {
  const y = pasosPandeoEje(p, m, "y", Lcr_y, NEd);
  const z = pasosPandeoEje(p, m, "z", Lcr_z, NEd);
  const chi = Math.min(y.r.chi, z.r.chi);
  const NbRd = (chi * p.A * m.fy) / ec3.GAMMA.M1 / 1e3;
  return [
    ...y.pasos,
    ...z.pasos,
    num({
      titulo: "Resistencia a pandeo", simbolo: "N<sub>b,Rd</sub>", unidad: "kN", valor: NbRd, dec: 0,
      formula: "N<sub>b,Rd</sub> = χ<sub>mín</sub>·A·f<sub>y</sub> / γ<sub>M1</sub>",
      sustitucion: `${fmt(chi, 3)} · ${fmt(p.A / 100, 1)}·10² · ${m.fy} / 1,0 = ${fmt(NbRd, 0)} kN`,
      ref: "EN 1993-1-1 §6.3.1.1(3)",
    }),
    num({
      titulo: "Aprovechamiento", simbolo: "N<sub>Ed</sub>/N<sub>b,Rd</sub>", unidad: "", valor: NEd / NbRd, dec: 2,
      formula: "N<sub>Ed</sub> / N<sub>b,Rd</sub> ≤ 1,0",
      sustitucion: `${fmt(NEd, 0)} / ${fmt(NbRd, 0)} = ${fmt(NEd / NbRd, 2)} → ${NEd / NbRd <= 1 ? "CUMPLE" : "NO CUMPLE"}`,
      ref: "EN 1993-1-1 §6.3.1.1(1)",
    }),
  ];
}

function pasosCargasViga(d, p) {
  const pp = (p.masa * 9.81) / 1000;
  const G = pp + d.gk_sup * d.separacion + (d.gk_lin || 0);
  const Q = d.qk_sup * d.separacion;
  const qEd = ec3.combELU(G, Q);
  const { MEd, VEd } = ec3.vigaBiapoyadaUniforme(qEd, d.L);
  return {
    G, Q, qEd, MEd, VEd,
    pasos: [
      num({
        titulo: "Peso propio de la viga", simbolo: "g<sub>pp</sub>", unidad: "kN/m", valor: pp, dec: 3, tol: 0.02,
        formula: "g<sub>pp</sub> = masa · 9,81 / 1000", sustitucion: `${fmt(p.masa, 1)} · 9,81 / 1000 = ${fmt(pp, 3)} kN/m`,
      }),
      num({
        titulo: "Carga permanente lineal", simbolo: "G<sub>k</sub>", unidad: "kN/m", valor: G, dec: 2,
        formula: "G<sub>k</sub> = g<sub>pp</sub> + g<sub>k</sub>·s",
        sustitucion: `${fmt(pp, 3)} + ${fmt(d.gk_sup, 2)}·${fmt(d.separacion, 2)} = ${fmt(G, 2)} kN/m`,
      }),
      num({
        titulo: "Carga variable lineal", simbolo: "Q<sub>k</sub>", unidad: "kN/m", valor: Q, dec: 2,
        formula: "Q<sub>k</sub> = q<sub>k</sub>·s", sustitucion: `${fmt(d.qk_sup, 2)}·${fmt(d.separacion, 2)} = ${fmt(Q, 2)} kN/m`,
      }),
      num({
        titulo: "Combinación ELU", simbolo: "q<sub>Ed</sub>", unidad: "kN/m", valor: qEd, dec: 2,
        formula: "q<sub>Ed</sub> = 1,35·G<sub>k</sub> + 1,50·Q<sub>k</sub>",
        sustitucion: `1,35·${fmt(G, 2)} + 1,50·${fmt(Q, 2)} = ${fmt(qEd, 2)} kN/m`, ref: "EN 1990 §6.4.3.2, ec. 6.10",
      }),
      num({
        titulo: "Momento máximo", simbolo: "M<sub>y,Ed</sub>", unidad: "kNm", valor: MEd, dec: 2,
        formula: "M<sub>Ed</sub> = q<sub>Ed</sub>·L² / 8", sustitucion: `${fmt(qEd, 2)}·${fmt(d.L, 2)}² / 8 = ${fmt(MEd, 2)} kNm`,
      }),
      num({
        titulo: "Cortante máximo", simbolo: "V<sub>z,Ed</sub>", unidad: "kN", valor: VEd, dec: 2,
        formula: "V<sub>Ed</sub> = q<sub>Ed</sub>·L / 2", sustitucion: `${fmt(qEd, 2)}·${fmt(d.L, 2)} / 2 = ${fmt(VEd, 2)} kN`,
      }),
    ],
  };
}

function pasosFlexionCortante(p, m, clase, MEd, VEd) {
  const { W, McRd } = ec3.McRd(p, m, clase);
  const v = ec3.VplRd(p, m);
  const plast = clase <= 2;
  return {
    McRd,
    pasos: [
      num({
        titulo: "Resistencia a flexión", simbolo: "M<sub>c,Rd</sub>", unidad: "kNm", valor: McRd, dec: 2,
        formula: `M<sub>c,Rd</sub> = W<sub>${plast ? "pl" : "el"},y</sub>·f<sub>y</sub> / γ<sub>M0</sub>`,
        sustitucion: `${fmt(W / 1e3, 1)}·10³ · ${m.fy} / 1,0 = ${fmt(McRd, 2)} kNm`, ref: "EN 1993-1-1 §6.2.5",
      }),
      num({
        titulo: "Aprovechamiento a flexión", simbolo: "M<sub>Ed</sub>/M<sub>c,Rd</sub>", unidad: "", valor: Math.abs(MEd) / McRd, dec: 3,
        formula: "M<sub>Ed</sub> / M<sub>c,Rd</sub> ≤ 1", sustitucion: `${fmt(Math.abs(MEd), 2)} / ${fmt(McRd, 2)} = ${fmt(Math.abs(MEd) / McRd, 3)}`,
      }),
      num({
        titulo: "Área a cortante", simbolo: "A<sub>v,z</sub>", unidad: "mm²", valor: v.Av, dec: 0,
        formula: "A<sub>v</sub> = A − 2·b·t<sub>f</sub> + (t<sub>w</sub> + 2r)·t<sub>f</sub> ≥ η·h<sub>w</sub>·t<sub>w</sub>",
        sustitucion: `${fmt(p.A, 0)} − 2·${p.b}·${fmt(p.tf, 1)} + (${fmt(p.tw, 1)} + 2·${p.r})·${fmt(p.tf, 1)} = ${fmt(v.Av, 0)} mm²`,
        ref: "EN 1993-1-1 §6.2.6(3)",
      }),
      num({
        titulo: "Resistencia plástica a cortante", simbolo: "V<sub>pl,z,Rd</sub>", unidad: "kN", valor: v.VplRd, dec: 1,
        formula: "V<sub>pl,Rd</sub> = A<sub>v</sub>·(f<sub>y</sub>/√3) / γ<sub>M0</sub>",
        sustitucion: `${fmt(v.Av, 0)}·(${m.fy}/√3) / 1,0 = ${fmt(v.VplRd, 1)} kN`, ref: "EN 1993-1-1 §6.2.6(2)",
      }),
      num({
        titulo: "Aprovechamiento a cortante", simbolo: "V<sub>Ed</sub>/V<sub>pl,Rd</sub>", unidad: "", valor: Math.abs(VEd) / v.VplRd, dec: 3,
        formula: "V<sub>Ed</sub> / V<sub>pl,Rd</sub> ≤ 1",
        sustitucion: `${fmt(Math.abs(VEd), 2)} / ${fmt(v.VplRd, 1)} = ${fmt(Math.abs(VEd) / v.VplRd, 3)}`,
        nota: `Abolladura por cortante: h<sub>w</sub>/t<sub>w</sub> = ${fmt(v.hw_tw, 1)} ${v.requiereAbolladura ? ">" : "≤"} 72ε/η = ${fmt(v.limite, 1)} → ${v.requiereAbolladura ? "hay que comprobarla (EN 1993-1-5)" : "no es necesario comprobarla"}`,
        ref: "EN 1993-1-1 §6.2.6(6)",
      }),
    ],
  };
}

function pasoFlecha(p, q, L, titulo, limite) {
  const w = ec3.flechaUniforme(q, L * 1000, p.Iy);
  return num({
    titulo, simbolo: "w", unidad: "mm", valor: w, dec: 1,
    formula: "w = 5·q·L⁴ / (384·E·I<sub>y</sub>)",
    sustitucion: `5·${fmt(q, 2)}·${fmt(L * 1000, 0)}⁴ / (384·210000·${fmt(p.Iy / 1e4, 0)}·10⁴) = ${fmt(w, 1)} mm = L/${fmt((L * 1000) / w, 0)}`,
    nota: limite ? `Límite orientativo L/${limite} = ${fmt((L * 1000) / limite, 1)} mm` : undefined,
    ref: "EN 1990 §A1.4.3",
  });
}

// ---------- Tipos de ejercicio ----------
export const TIPOS = {
  pilar_compresion: {
    nombre: "Pilar a compresión centrada",
    campos: [
      { k: "perfil", t: "perfil", n: "Perfil" },
      { k: "acero", t: "acero", n: "Acero" },
      { k: "L", t: "num", n: "Longitud del pilar", u: "m" },
      { k: "beta_y", t: "num", n: "β eje y (Lcr,y = β·L)", u: "" },
      { k: "Lcr_z", t: "num", n: "Lcr eje z (distancia entre arriostramientos)", u: "m" },
      { k: "NEd", t: "num", n: "Axil de cálculo NEd", u: "kN" },
    ],
    pasos(d) {
      const p = perfil(d.perfil);
      const m = ec3.acero(d.acero, p.tf);
      const cl = pasosClasificacion(p, m, "compresion");
      return [
        ...pasosMaterial(p, m),
        ...cl.pasos,
        ...pasosCompresion(p, m, d.beta_y * d.L * 1000, d.Lcr_z * 1000, d.NEd),
      ];
    },
  },

  pilar_portico: {
    nombre: "Pilar de pórtico: longitud de pandeo (SN008) y compresión",
    campos: [
      { k: "perfil", t: "perfil", n: "Perfil del pilar" },
      { k: "acero", t: "acero", n: "Acero" },
      { k: "L", t: "num", n: "Altura del pilar", u: "m" },
      { k: "L_sup", t: "num", n: "Altura del pilar superior", u: "m" },
      { k: "perfil_sup", t: "perfil", n: "Perfil del pilar superior" },
      { k: "L_inf", t: "num", n: "Altura del pilar inferior", u: "m" },
      { k: "perfil_inf", t: "perfil", n: "Perfil del pilar inferior" },
      { k: "viga_sup", t: "perfil", n: "Vigas en cabeza (dos, una a cada lado)" },
      { k: "viga_inf", t: "perfil", n: "Vigas en pie (dos, una a cada lado)" },
      { k: "Lv", t: "num", n: "Luz de las vigas", u: "m" },
      { k: "traslacional", t: "bool", n: "Pórtico traslacional" },
      { k: "NEd", t: "num", n: "Axil de cálculo NEd", u: "kN" },
    ],
    pasos(d) {
      const p = perfil(d.perfil);
      const m = ec3.acero(d.acero, p.tf);
      const I = (n) => perfil(n).Iy / 1e4; // cm⁴
      const coef = d.traslacional ? 1.5 : 0.5;
      const kc = I(d.perfil) / (d.L * 100);
      const k1 = I(d.perfil_sup) / (d.L_sup * 100);
      const k2 = I(d.perfil_inf) / (d.L_inf * 100);
      const kv1 = (coef * I(d.viga_sup)) / (d.Lv * 100);
      const kv2 = (coef * I(d.viga_inf)) / (d.Lv * 100);
      const eta1 = (kc + k1) / (kc + k1 + 2 * kv1);
      const eta2 = (kc + k2) / (kc + k2 + 2 * kv2);
      const f = ec3.factorLongitudPandeo(eta1, eta2, d.traslacional);
      const Lcr = f * d.L * 1000;
      const formulaF = d.traslacional
        ? "L<sub>cr</sub>/L = √{[1 − 0,2(η₁+η₂) − 0,12η₁η₂] / [1 − 0,8(η₁+η₂) + 0,6η₁η₂]}"
        : "L<sub>cr</sub>/L = 0,5 + 0,14(η₁+η₂) + 0,055(η₁+η₂)²";
      const cl = pasosClasificacion(p, m, "compresion");
      const ej = pasosPandeoEje(p, m, "y", Lcr, d.NEd);
      const NbRd = (ej.r.chi * p.A * m.fy) / 1e3;
      return [
        ...pasosMaterial(p, m),
        num({
          titulo: "Factor de distribución en cabeza", simbolo: "η₁", unidad: "", valor: eta1, dec: 3, tol: 0.01,
          formula: `η₁ = (K<sub>c</sub> + K₁) / (K<sub>c</sub> + K₁ + K₁₁ + K₁₂) ; K<sub>viga</sub> = ${fmt(coef, 1)}·I/L`,
          sustitucion: `(${fmt(kc, 2)} + ${fmt(k1, 2)}) / (${fmt(kc, 2)} + ${fmt(k1, 2)} + 2·${fmt(kv1, 2)}) = ${fmt(eta1, 3)}`,
          ref: "SN008", nota: d.traslacional ? "Traslacional: vigas en curvatura doble (1,5·I/L)" : "Intraslacional: vigas en curvatura simple (0,5·I/L)",
        }),
        num({
          titulo: "Factor de distribución en pie", simbolo: "η₂", unidad: "", valor: eta2, dec: 3, tol: 0.01,
          formula: "η₂ = (K<sub>c</sub> + K₂) / (K<sub>c</sub> + K₂ + K₂₁ + K₂₂)",
          sustitucion: `(${fmt(kc, 2)} + ${fmt(k2, 2)}) / (${fmt(kc, 2)} + ${fmt(k2, 2)} + 2·${fmt(kv2, 2)}) = ${fmt(eta2, 3)}`,
          ref: "SN008",
        }),
        num({
          titulo: "Factor de longitud de pandeo", simbolo: "L<sub>cr</sub>/L", unidad: "", valor: f, dec: 3, tol: 0.01,
          formula: formulaF, sustitucion: `= ${fmt(f, 3)} → L<sub>cr</sub> = ${fmt(f, 3)}·${fmt(d.L * 1000, 0)} = ${fmt(Lcr, 0)} mm`,
          ref: d.traslacional ? "SN008 Figura 2.2" : "SN008 Figura 2.1",
        }),
        ...cl.pasos,
        ...ej.pasos,
        num({
          titulo: "Resistencia a pandeo (eje y)", simbolo: "N<sub>b,y,Rd</sub>", unidad: "kN", valor: NbRd, dec: 0,
          formula: "N<sub>b,Rd</sub> = χ·A·f<sub>y</sub> / γ<sub>M1</sub>",
          sustitucion: `${fmt(ej.r.chi, 3)}·${fmt(p.A / 100, 1)}·10²·${m.fy} / 1,0 = ${fmt(NbRd, 0)} kN`, ref: "EN 1993-1-1 §6.3.1.1",
        }),
        num({
          titulo: "Aprovechamiento", simbolo: "N<sub>Ed</sub>/N<sub>b,Rd</sub>", unidad: "", valor: d.NEd / NbRd, dec: 3,
          formula: "N<sub>Ed</sub> / N<sub>b,Rd</sub> ≤ 1",
          sustitucion: `${fmt(d.NEd, 0)} / ${fmt(NbRd, 0)} = ${fmt(d.NEd / NbRd, 3)} → ${d.NEd <= NbRd ? "CUMPLE" : "NO CUMPLE"}`,
          nota: "Solo pandeo en el plano del pórtico (eje y), como en el ejemplo de referencia.",
        }),
      ];
    },
  },

  viga_lateral: {
    nombre: "Viga biapoyada sin arriostrar: flexión, pandeo lateral, cortante y flecha",
    campos: [
      { k: "perfil", t: "perfil", n: "Perfil" },
      { k: "acero", t: "acero", n: "Acero" },
      { k: "L", t: "num", n: "Luz", u: "m" },
      { k: "separacion", t: "num", n: "Separación entre vigas", u: "m" },
      { k: "gk_sup", t: "num", n: "Carga permanente superficial", u: "kN/m²" },
      { k: "qk_sup", t: "num", n: "Sobrecarga de uso", u: "kN/m²" },
      { k: "carga_en_ala_sup", t: "bool", n: "Carga aplicada en el ala superior (desestabilizante)" },
    ],
    pasos(d) {
      const p = perfil(d.perfil);
      const m = ec3.acero(d.acero, p.tf);
      const c = pasosCargasViga(d, p);
      const cl = pasosClasificacion(p, m);
      const fc = pasosFlexionCortante(p, m, cl.cl.clase, c.MEd, c.VEd);
      const C = ec3.C_CARGA.uniforme;
      const zg = d.carga_en_ala_sup ? p.h / 2 : 0;
      const mcr = ec3.Mcr(p, d.L * 1000, { C1: C.C1, C2: C.C2, zg });
      const lt = ec3.pandeoLateral(p, m, cl.cl.clase, mcr.Mcr, { metodo: "laminados", kc: C.kc });
      const [flexion, aprovFlex, ...cortante] = fc.pasos;
      return [
        ...pasosMaterial(p, m),
        ...c.pasos,
        ...cl.pasos,
        flexion, aprovFlex,
        num({
          titulo: "Carga crítica de Euler (eje z)", simbolo: "π²EI<sub>z</sub>/L²", unidad: "kN", valor: mcr.Pz, dec: 2,
          formula: "π²·E·I<sub>z</sub> / (k·L)²", sustitucion: `π²·210000·${fmt(p.Iz / 1e4, 1)}·10⁴ / ${fmt(d.L * 1000, 0)}² = ${fmt(mcr.Pz, 2)} kN`,
          ref: "SN003",
        }),
        num({
          titulo: "Momento crítico de pandeo lateral", simbolo: "M<sub>cr</sub>", unidad: "kNm", valor: mcr.Mcr, dec: 1, tol: 0.015,
          formula: "M<sub>cr</sub> = C₁·(π²EI<sub>z</sub>/L²)·{√[I<sub>w</sub>/I<sub>z</sub> + L²GI<sub>t</sub>/(π²EI<sub>z</sub>) + (C₂z<sub>g</sub>)²] − C₂z<sub>g</sub>}",
          sustitucion: `C₁ = ${C.C1}, C₂ = ${C.C2}, z<sub>g</sub> = ${fmt(zg, 0)} mm, I<sub>t</sub> = ${fmt(p.It / 1e4, 2)} cm⁴, I<sub>w</sub> = ${fmt(p.Iw / 1e6, 0)} cm⁶ → M<sub>cr</sub> = ${fmt(mcr.Mcr, 1)} kNm`,
          ref: "SN003",
        }),
        num({
          titulo: "Esbeltez a pandeo lateral", simbolo: "λ̄<sub>LT</sub>", unidad: "", valor: lt.lambda, dec: 3, tol: 0.01,
          formula: "λ̄<sub>LT</sub> = √(W<sub>y</sub>·f<sub>y</sub> / M<sub>cr</sub>)",
          sustitucion: `√(${fmt(lt.W / 1e3, 1)}·10³·${m.fy} / ${fmt(mcr.Mcr, 1)}·10⁶) = ${fmt(lt.lambda, 3)}`, ref: "EN 1993-1-1 §6.3.2.2",
        }),
        opc({
          titulo: "Curva de pandeo lateral (perfiles laminados)", simbolo: "Curva LT", valor: lt.curva, opciones: ["a", "b", "c", "d"],
          formula: `h/b = ${fmt(p.h / p.b, 2)} ${p.h / p.b <= 2 ? "≤" : ">"} 2`, sustitucion: `Curva ${lt.curva} → α<sub>LT</sub> = ${lt.alfa}`,
          ref: "EN 1993-1-1 Tablas 6.3 y 6.5",
        }),
        num({
          titulo: "Coeficiente φLT", simbolo: "φ<sub>LT</sub>", unidad: "", valor: lt.phi, dec: 3, tol: 0.01,
          formula: "φ<sub>LT</sub> = 0,5·[1 + α<sub>LT</sub>(λ̄<sub>LT</sub> − 0,4) + 0,75·λ̄<sub>LT</sub>²]",
          sustitucion: `0,5·[1 + ${lt.alfa}·(${fmt(lt.lambda, 3)} − 0,4) + 0,75·${fmt(lt.lambda, 3)}²] = ${fmt(lt.phi, 3)}`,
          ref: "EN 1993-1-1 §6.3.2.3(1)",
        }),
        num({
          titulo: "Coeficiente de reducción χLT", simbolo: "χ<sub>LT</sub>", unidad: "", valor: lt.chi, dec: 3, tol: 0.01,
          formula: "χ<sub>LT</sub> = 1 / [φ<sub>LT</sub> + √(φ<sub>LT</sub>² − 0,75·λ̄<sub>LT</sub>²)] ≤ mín(1 ; 1/λ̄<sub>LT</sub>²)",
          sustitucion: `= ${fmt(lt.chi, 3)}`, ref: "EN 1993-1-1 §6.3.2.3(1)",
        }),
        num({
          titulo: "Factor f de distribución de momentos", simbolo: "f", unidad: "", valor: lt.f, dec: 3, tol: 0.005,
          formula: "f = 1 − 0,5·(1 − k<sub>c</sub>)·[1 − 2·(λ̄<sub>LT</sub> − 0,8)²] ≤ 1",
          sustitucion: `k<sub>c</sub> = ${C.kc} → f = ${fmt(lt.f, 3)} ; χ<sub>LT,mod</sub> = ${fmt(lt.chi, 3)} / ${fmt(lt.f, 3)} = ${fmt(lt.chiMod, 3)}`,
          ref: "EN 1993-1-1 §6.3.2.3(2) y Tabla 6.6",
        }),
        num({
          titulo: "Resistencia a pandeo lateral", simbolo: "M<sub>b,Rd</sub>", unidad: "kNm", valor: lt.MbRd, dec: 2, tol: 0.015,
          formula: "M<sub>b,Rd</sub> = χ<sub>LT,mod</sub>·W<sub>y</sub>·f<sub>y</sub> / γ<sub>M1</sub>",
          sustitucion: `${fmt(lt.chiMod, 3)}·${fmt(lt.W / 1e3, 1)}·10³·${m.fy} / 1,0 = ${fmt(lt.MbRd, 2)} kNm`, ref: "EN 1993-1-1 §6.3.2.1",
        }),
        num({
          titulo: "Aprovechamiento a pandeo lateral", simbolo: "M<sub>Ed</sub>/M<sub>b,Rd</sub>", unidad: "", valor: c.MEd / lt.MbRd, dec: 3, tol: 0.015,
          formula: "M<sub>Ed</sub> / M<sub>b,Rd</sub> ≤ 1",
          sustitucion: `${fmt(c.MEd, 2)} / ${fmt(lt.MbRd, 2)} = ${fmt(c.MEd / lt.MbRd, 3)} → ${c.MEd <= lt.MbRd ? "CUMPLE" : "NO CUMPLE"}`,
        }),
        ...cortante,
        pasoFlecha(p, c.G + c.Q, d.L, "Flecha característica G + Q", 300),
      ];
    },
  },

  viga_arriostrada: {
    nombre: "Viga de cubierta con arriostramientos laterales (§6.3.2.4)",
    campos: [
      { k: "perfil", t: "perfil", n: "Perfil" },
      { k: "acero", t: "acero", n: "Acero" },
      { k: "L", t: "num", n: "Luz", u: "m" },
      { k: "separacion", t: "num", n: "Separación entre vigas (ancho tributario)", u: "m" },
      { k: "gk_sup", t: "num", n: "Peso de la cubierta", u: "kN/m²" },
      { k: "qk_sup", t: "num", n: "Nieve", u: "kN/m²" },
      { k: "wk_sup", t: "num", n: "Viento (succión, negativo)", u: "kN/m²" },
      { k: "Lc_sup", t: "num", n: "Separación de correas (ala superior)", u: "m" },
      { k: "Lc_inf", t: "num", n: "Separación de tornapuntas (ala inferior)", u: "m" },
      { k: "contraflecha", t: "num", n: "Contraflecha", u: "mm" },
    ],
    pasos(d) {
      const p = perfil(d.perfil);
      const m = ec3.acero(d.acero, p.tf);
      const c = pasosCargasViga(d, p);
      const Qw = d.wk_sup * d.separacion;
      const q2 = ec3.combELU(c.G, Qw, { gG: 1.0 });
      const M2 = (q2 * d.L * d.L) / 8;
      const cl = pasosClasificacion(p, m);
      const fc = pasosFlexionCortante(p, m, cl.cl.clase, c.MEd, c.VEd);
      const a1 = ec3.alaEquivalente(p, m, d.Lc_sup * 1000, c.MEd, fc.McRd);
      const a2 = ec3.alaEquivalente(p, m, d.Lc_inf * 1000, M2, fc.McRd);
      const [flexion, aprovFlex, ...cortante] = fc.pasos;
      const wtot = ec3.flechaUniforme(c.G + c.Q, d.L * 1000, p.Iy);
      return [
        ...pasosMaterial(p, m),
        ...c.pasos,
        num({
          titulo: "Combinación 2 (viento de succión)", simbolo: "q<sub>Ed,2</sub>", unidad: "kN/m", valor: q2, dec: 2,
          formula: "q<sub>Ed,2</sub> = 1,00·G<sub>k</sub> + 1,50·W<sub>k</sub>",
          sustitucion: `1,00·${fmt(c.G, 2)} + 1,50·(${fmt(Qw, 2)}) = ${fmt(q2, 2)} kN/m → M<sub>Ed,2</sub> = ${fmt(M2, 2)} kNm`,
          ref: "EN 1990 §6.4.3.2", nota: "Con succión el ala inferior queda comprimida.",
        }),
        ...cl.pasos,
        flexion, aprovFlex,
        num({
          titulo: "Radio de giro del ala comprimida equivalente", simbolo: "i<sub>f,z</sub>", unidad: "mm", valor: a1.ifz, dec: 1,
          formula: "i<sub>f,z</sub> = √(I<sub>f,z</sub> / A<sub>f,z</sub>) (ala + 1/3 del alma comprimida)",
          sustitucion: `I<sub>f,z</sub> = ${fmt(a1.Ifz / 1e4, 2)} cm⁴ ; A<sub>f,z</sub> = ${fmt(a1.Afz / 100, 2)} cm² → i<sub>f,z</sub> = ${fmt(a1.ifz / 10, 2)} cm`,
          ref: "EN 1993-1-1 §6.3.2.4(1)B",
        }),
        num({
          titulo: "Esbeltez del ala equivalente (comb. 1)", simbolo: "λ̄<sub>f</sub>", unidad: "", valor: a1.lambdaF, dec: 3, tol: 0.01,
          formula: "λ̄<sub>f</sub> = k<sub>c</sub>·L<sub>c</sub> / (i<sub>f,z</sub>·λ₁) ; λ₁ = 93,9ε",
          sustitucion: `1·${fmt(d.Lc_sup * 1000, 0)} / (${fmt(a1.ifz, 1)}·${fmt(a1.lambda1, 1)}) = ${fmt(a1.lambdaF, 3)}`,
          ref: "EN 1993-1-1 §6.3.2.4",
        }),
        num({
          titulo: "Límite (comb. 1)", simbolo: "λ̄<sub>c0</sub>·M<sub>c,Rd</sub>/M<sub>Ed</sub>", unidad: "", valor: a1.limite, dec: 3, tol: 0.01,
          formula: "λ̄<sub>c0</sub> = λ̄<sub>LT,0</sub> + 0,1 = 0,50",
          sustitucion: `0,50·${fmt(fc.McRd, 2)} / ${fmt(c.MEd, 2)} = ${fmt(a1.limite, 3)} → ${a1.cumple ? "CUMPLE (no hay pandeo lateral)" : "NO CUMPLE"}`,
        }),
        num({
          titulo: "Esbeltez del ala equivalente (comb. 2, ala inferior)", simbolo: "λ̄<sub>f,2</sub>", unidad: "", valor: a2.lambdaF, dec: 3, tol: 0.01,
          formula: "λ̄<sub>f</sub> = k<sub>c</sub>·L<sub>c</sub> / (i<sub>f,z</sub>·λ₁)",
          sustitucion: `1·${fmt(d.Lc_inf * 1000, 0)} / (${fmt(a2.ifz, 1)}·${fmt(a2.lambda1, 1)}) = ${fmt(a2.lambdaF, 3)}`,
        }),
        num({
          titulo: "Límite (comb. 2)", simbolo: "λ̄<sub>c0</sub>·M<sub>c,Rd</sub>/|M<sub>Ed,2</sub>|", unidad: "", valor: a2.limite, dec: 3, tol: 0.01,
          formula: "λ̄<sub>c0</sub>·M<sub>c,Rd</sub> / |M<sub>Ed,2</sub>|",
          sustitucion: `0,50·${fmt(fc.McRd, 2)} / ${fmt(Math.abs(M2), 2)} = ${fmt(a2.limite, 3)} → ${a2.cumple ? "CUMPLE" : "NO CUMPLE"}`,
        }),
        ...cortante,
        pasoFlecha(p, c.G + c.Q, d.L, "Flecha característica G + Q (sin contraflecha)"),
        info({
          titulo: "Flecha descontando la contraflecha", simbolo: "w<sub>máx</sub>", unidad: "mm", valor: wtot - d.contraflecha, dec: 1,
          formula: "w<sub>máx</sub> = w<sub>tot</sub> − w<sub>c</sub>",
          sustitucion: `${fmt(wtot, 1)} − ${fmt(d.contraflecha, 0)} = ${fmt(wtot - d.contraflecha, 1)} mm = L/${fmt((d.L * 1000) / (wtot - d.contraflecha), 0)}`,
        }),
        pasoFlecha(p, c.Q, d.L, "Flecha por nieve"),
      ];
    },
  },
};

export function generarPasos(ej) {
  const t = TIPOS[ej.tipo];
  if (!t) throw new Error(`Tipo de ejercicio desconocido: ${ej.tipo}`);
  return t.pasos(ej.datos);
}

// ---------- Correas ----------
TIPOS.correa = {
  nombre: "Correa biapoyada con chapa grecada: nieve y succión de viento",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil de la correa" },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Luz de la correa", u: "m" },
    { k: "s", t: "num", n: "Separación entre correas", u: "m" },
    { k: "gk_sup", t: "num", n: "Peso de la cubierta", u: "kN/m²" },
    { k: "nieve", t: "num", n: "Nieve", u: "kN/m²" },
    { k: "viento", t: "num", n: "Viento de succión (valor positivo)", u: "kN/m²" },
    { k: "t_chapa", t: "num", n: "Espesor de la chapa", u: "mm" },
    { k: "h_chapa", t: "num", n: "Altura de la greca", u: "mm" },
  ],
  pasos(d) {
    const p = perfil(d.perfil);
    const m = ec3.acero(d.acero, p.tf);
    const L = d.L * 1000;
    const ch = ec3.rigidezChapa(p, L, { t: d.t_chapa, hw: d.h_chapa, s: d.s * 1000 });
    const g1 = (p.masa * 9.81) / 1000, G = g1 + d.gk_sup * d.s, Qs = d.nieve * d.s, Qw = d.viento * d.s;
    const q1 = ec3.combELU(G, Qs), q2 = 1.0 * G - 1.5 * Qw;
    const M1 = (q1 * d.L ** 2) / 8, M2 = (q2 * d.L ** 2) / 8, V1 = (q1 * d.L) / 2;
    const cl = pasosClasificacion(p, m);
    const { McRd } = ec3.McRd(p, m, cl.cl.clase);
    const Mcr = ec3.McrArriostradoTraccion(p, L, p.h / 2);
    const lt = ec3.pandeoLateral(p, m, cl.cl.clase, Mcr, { metodo: "laminados", kc: 1 });
    const fc = pasosFlexionCortante(p, m, cl.cl.clase, M1, V1);
    const [flex, aprov, ...cortante] = fc.pasos;
    return [
      ...pasosMaterial(p, m),
      num({
        titulo: "Rigidez a cortante de la chapa", simbolo: "S", unidad: "kNm/m", valor: ch.S, dec: 0, tol: 0.01,
        formula: "S = 1000·√t³·(50 + 10·∛b<sub>roof</sub>)·s / h<sub>w</sub>",
        sustitucion: `1000·√${fmt(d.t_chapa, 2)}³·(50 + 10·∛${fmt(L, 0)})·${fmt(d.s * 1000, 0)}/${fmt(d.h_chapa, 0)}·10⁻³ = ${fmt(ch.S, 0)} kNm/m`,
        ref: "EN 1993-1-3 §10.1.1(10)", nota: "b<sub>roof</sub> se toma igual a la luz de la correa (mm).",
      }),
      num({
        titulo: "Rigidez mínima para arriostrar la correa", simbolo: "S<sub>mín</sub>", unidad: "kNm/m", valor: ch.Smin, dec: 0, tol: 0.01,
        formula: "S<sub>mín</sub> = (π²EI<sub>w</sub>/L² + GI<sub>t</sub> + π²EI<sub>z</sub>(h/2)²/L²)·70/h²",
        sustitucion: `(${fmt(ch.a1, 4)} + ${fmt(ch.a2, 3)} + ${fmt(ch.a3, 4)})·70/${fmt(p.h / 1000, 3)}² = ${fmt(ch.Smin, 0)} kNm/m → ${ch.cumple ? "S ≥ S<sub>mín</sub>: la chapa arriostra la correa. CUMPLE" : "S < S<sub>mín</sub>: la chapa no basta. NO CUMPLE"}`,
        ref: "EN 1993-1-1 §BB.2.1 ; EN 1993-1-3 §10.1.1(6)",
      }),
      num({ titulo: "Carga permanente", simbolo: "G", unidad: "kN/m", valor: G, dec: 3, tol: 0.01,
        formula: "G = g<sub>pp</sub> + g<sub>cub</sub>·s", sustitucion: `${fmt(g1, 3)} + ${fmt(d.gk_sup, 3)}·${fmt(d.s, 2)} = ${fmt(G, 3)} kN/m` }),
      num({ titulo: "Nieve por metro", simbolo: "Q<sub>S</sub>", unidad: "kN/m", valor: Qs, dec: 3,
        formula: "Q<sub>S</sub> = s<sub>k</sub>·s", sustitucion: `${fmt(d.nieve, 3)}·${fmt(d.s, 2)} = ${fmt(Qs, 3)} kN/m` }),
      num({ titulo: "Viento por metro (elevación)", simbolo: "Q<sub>W</sub>", unidad: "kN/m", valor: Qw, dec: 3,
        formula: "Q<sub>W</sub> = w<sub>k</sub>·s", sustitucion: `${fmt(d.viento, 3)}·${fmt(d.s, 2)} = ${fmt(Qw, 3)} kN/m` }),
      num({ titulo: "Combinación ELU con nieve", simbolo: "q<sub>Ed,1</sub>", unidad: "kN/m", valor: q1, dec: 2,
        formula: "1,35·G + 1,50·Q<sub>S</sub>", sustitucion: `1,35·${fmt(G, 3)} + 1,50·${fmt(Qs, 3)} = ${fmt(q1, 2)} kN/m`, ref: "EN 1990 §6.4.3.2" }),
      num({ titulo: "Combinación ELU con succión", simbolo: "q<sub>Ed,2</sub>", unidad: "kN/m", valor: q2, dec: 2,
        formula: "1,00·G − 1,50·Q<sub>W</sub>", sustitucion: `1,00·${fmt(G, 3)} − 1,50·${fmt(Qw, 3)} = ${fmt(q2, 2)} kN/m`, ref: "EN 1990 §6.4.3.2" }),
      num({ titulo: "Momento positivo (nieve)", simbolo: "M<sub>Ed,1</sub>", unidad: "kNm", valor: M1, dec: 2,
        formula: "q<sub>Ed,1</sub>·L²/8", sustitucion: `${fmt(q1, 2)}·${fmt(d.L, 2)}²/8 = ${fmt(M1, 2)} kNm` }),
      num({ titulo: "Momento negativo (succión)", simbolo: "M<sub>Ed,2</sub>", unidad: "kNm", valor: M2, dec: 2,
        formula: "q<sub>Ed,2</sub>·L²/8", sustitucion: `${fmt(q2, 2)}·${fmt(d.L, 2)}²/8 = ${fmt(M2, 2)} kNm`,
        nota: "Con succión el ala inferior, que no tiene chapa, queda comprimida." }),
      ...cl.pasos,
      flex,
      num({ titulo: "Aprovechamiento con nieve (ala superior arriostrada)", simbolo: "M<sub>Ed,1</sub>/M<sub>c,Rd</sub>", unidad: "", valor: M1 / McRd, dec: 3,
        formula: "M<sub>Ed,1</sub>/M<sub>c,Rd</sub> ≤ 1", sustitucion: `${fmt(M1, 2)}/${fmt(McRd, 2)} = ${fmt(M1 / McRd, 3)} → ${M1 <= McRd ? "CUMPLE" : "NO CUMPLE"}`,
        nota: "No hay pandeo lateral: el ala comprimida está sujeta por la chapa." }),
      num({
        titulo: "Momento crítico con el ala traccionada arriostrada", simbolo: "M<sub>cr</sub>", unidad: "kNm", valor: Mcr, dec: 2, tol: 0.02,
        formula: "Arriostramiento continuo a a = h/2 sobre el centro de cortante. Para momento constante: M<sub>cr</sub> = (π²EI<sub>z</sub>a²/L² + π²EI<sub>w</sub>/L² + GI<sub>t</sub>) / 2a",
        sustitucion: `Con ley parabólica (método energético) → M<sub>cr</sub> = ${fmt(Mcr, 2)} kNm`,
        ref: "SN011 ; EN 1993-1-1 Anexo BB", nota: "El ejemplo SX021 da 27,20 kNm con el programa LTBeam. Aquí se acepta un 2 % de diferencia.",
      }),
      num({ titulo: "Esbeltez a pandeo lateral", simbolo: "λ̄<sub>LT</sub>", unidad: "", valor: lt.lambda, dec: 3, tol: 0.01,
        formula: "√(W<sub>pl,y</sub>·f<sub>y</sub>/M<sub>cr</sub>)", sustitucion: `√(${fmt(p.Wply / 1e3, 1)}·10³·${m.fy}/${fmt(Mcr, 2)}·10⁶) = ${fmt(lt.lambda, 3)}`, ref: "EN 1993-1-1 §6.3.2.2" }),
      opc({ titulo: "Curva de pandeo lateral", simbolo: "Curva LT", valor: lt.curva, opciones: ["a", "b", "c", "d"],
        formula: `h/b = ${fmt(p.h / p.b, 2)} ${p.h / p.b <= 2 ? "≤" : ">"} 2 (perfiles laminados)`, sustitucion: `Curva ${lt.curva} → α<sub>LT</sub> = ${lt.alfa}`, ref: "EN 1993-1-1 Tabla 6.5" }),
      num({ titulo: "Coeficiente φLT", simbolo: "φ<sub>LT</sub>", unidad: "", valor: lt.phi, dec: 3, tol: 0.01,
        formula: "0,5·[1 + α<sub>LT</sub>(λ̄<sub>LT</sub> − 0,4) + 0,75·λ̄<sub>LT</sub>²]", sustitucion: `= ${fmt(lt.phi, 3)}`, ref: "EN 1993-1-1 §6.3.2.3" }),
      num({ titulo: "Coeficiente χLT", simbolo: "χ<sub>LT</sub>", unidad: "", valor: lt.chi, dec: 3, tol: 0.01,
        formula: "1/[φ<sub>LT</sub> + √(φ<sub>LT</sub>² − 0,75λ̄<sub>LT</sub>²)] ≤ mín(1; 1/λ̄<sub>LT</sub>²)", sustitucion: `= ${fmt(lt.chi, 3)}`, ref: "EN 1993-1-1 §6.3.2.3" }),
      num({ titulo: "Resistencia a pandeo lateral", simbolo: "M<sub>b,Rd</sub>", unidad: "kNm", valor: lt.MbRd, dec: 2, tol: 0.015,
        formula: "χ<sub>LT</sub>·W<sub>pl,y</sub>·f<sub>y</sub>/γ<sub>M1</sub>", sustitucion: `${fmt(lt.chi, 3)}·${fmt(p.Wply / 1e3, 1)}·10³·${m.fy} = ${fmt(lt.MbRd, 2)} kNm`, ref: "EN 1993-1-1 §6.3.2.1" }),
      num({ titulo: "Aprovechamiento con succión", simbolo: "|M<sub>Ed,2</sub>|/M<sub>b,Rd</sub>", unidad: "", valor: Math.abs(M2) / lt.MbRd, dec: 3, tol: 0.015,
        formula: "|M<sub>Ed,2</sub>|/M<sub>b,Rd</sub> ≤ 1", sustitucion: `${fmt(Math.abs(M2), 2)}/${fmt(lt.MbRd, 2)} = ${fmt(Math.abs(M2) / lt.MbRd, 3)} → ${Math.abs(M2) <= lt.MbRd ? "CUMPLE" : "NO CUMPLE"}` }),
      ...cortante,
      pasoFlecha(p, G, d.L, "Flecha por carga permanente"),
      pasoFlecha(p, Qs, d.L, "Flecha por nieve"),
      info({ titulo: "Flecha total G + nieve", simbolo: "w<sub>G+Q</sub>", unidad: "mm", valor: ec3.flechaUniforme(G + Qs, L, p.Iy), dec: 1,
        formula: "w = w<sub>G</sub> + w<sub>Q</sub>", sustitucion: `= ${fmt(ec3.flechaUniforme(G + Qs, L, p.Iy), 1)} mm = L/${fmt(L / ec3.flechaUniforme(G + Qs, L, p.Iy), 0)}` }),
    ];
  },
};

// ---------- Acciones en cubierta (EN 1991-1-3 y 1-4) ----------
TIPOS.cargas_cubierta = {
  nombre: "Cargas de viento y nieve en una nave a dos aguas",
  campos: [
    { k: "vb0", t: "num", n: "Velocidad básica del viento vb,0", u: "m/s" },
    { k: "categoria", t: "lista", n: "Categoría de terreno", op: ["0", "I", "II", "III", "IV"] },
    { k: "h", t: "num", n: "Altura de cumbrera", u: "m" },
    { k: "d", t: "num", n: "Luz de la nave", u: "m" },
    { k: "b", t: "num", n: "Longitud de la nave", u: "m" },
    { k: "alfa", t: "num", n: "Pendiente de la cubierta (5° a 45°)", u: "°" },
    { k: "s", t: "num", n: "Separación entre pórticos", u: "m" },
    { k: "cpi", t: "num", n: "Coeficiente de presión interior cpi", u: "" },
    { k: "zona", t: "num", n: "Zona de nieve z (Anexo C)", u: "" },
    { k: "A", t: "num", n: "Altitud", u: "m" },
  ],
  pasos(d) {
    const v = ec1.presionViento({ vb0: d.vb0, categoria: d.categoria, z: d.h });
    const par = ec1.cpeParedes(d.h, d.d);
    const cub = ec1.cpeCubiertaDosAguas(d.alfa);
    const e = Math.min(d.b, 2 * d.h);
    const w = (cpe) => (cpe - d.cpi) * v.qp * d.s;
    const sk = ec1.skAnexoC(d.zona, d.A);
    const mu = ec1.mu1(d.alfa);
    const sr = mu * sk;
    const zonaW = (z, cpe) => num({
      titulo: `Carga de viento por pórtico, zona ${z}`, simbolo: `w<sub>${z}</sub>`, unidad: "kN/m", valor: w(cpe), dec: 2,
      formula: "w = (c<sub>pe</sub> − c<sub>pi</sub>)·q<sub>p</sub>·s",
      sustitucion: `(${fmt(cpe, 2)} − ${fmt(d.cpi, 2)})·${fmt(v.qp, 3)}·${fmt(d.s, 2)} = ${fmt(w(cpe), 2)} kN/m ${w(cpe) < 0 ? "(succión)" : "(presión)"}`,
      ref: "EN 1991-1-4 §5.2 y §7.2.9",
    });
    return [
      num({ titulo: "Velocidad básica", simbolo: "v<sub>b</sub>", unidad: "m/s", valor: v.vb, dec: 1, tol: 0,
        formula: "v<sub>b</sub> = c<sub>dir</sub>·c<sub>season</sub>·v<sub>b,0</sub> (c<sub>dir</sub> = c<sub>season</sub> = 1)", sustitucion: `= ${fmt(v.vb, 1)} m/s`, ref: "EN 1991-1-4 §4.2" }),
      num({ titulo: "Presión de la velocidad básica", simbolo: "q<sub>b</sub>", unidad: "N/m²", valor: v.qb, dec: 1, tol: 0.005,
        formula: "q<sub>b</sub> = ½·ρ·v<sub>b</sub>² (ρ = 1,25 kg/m³)", sustitucion: `½·1,25·${fmt(v.vb, 1)}² = ${fmt(v.qb, 1)} N/m²`, ref: "EN 1991-1-4 §4.5, ec. 4.10" }),
      num({ titulo: "Factor de terreno", simbolo: "k<sub>r</sub>", unidad: "", valor: v.kr, dec: 3, tol: 0.005,
        formula: "k<sub>r</sub> = 0,19·(z₀/0,05)<sup>0,07</sup>", sustitucion: `Categoría ${d.categoria}: z₀ = ${v.z0} m, z<sub>mín</sub> = ${v.zmin} m → k<sub>r</sub> = ${fmt(v.kr, 3)}`, ref: "EN 1991-1-4 §4.3.2 y Tabla 4.1" }),
      num({ titulo: "Factor de rugosidad", simbolo: "c<sub>r</sub>(z)", unidad: "", valor: v.cr, dec: 3, tol: 0.005,
        formula: "c<sub>r</sub> = k<sub>r</sub>·ln(z/z₀)", sustitucion: `${fmt(v.kr, 3)}·ln(${fmt(Math.max(d.h, v.zmin), 2)}/${v.z0}) = ${fmt(v.cr, 3)}`, ref: "EN 1991-1-4 §4.3.2" }),
      num({ titulo: "Intensidad de turbulencia", simbolo: "I<sub>v</sub>(z)", unidad: "", valor: v.Iv, dec: 3, tol: 0.005,
        formula: "I<sub>v</sub> = k<sub>I</sub> / [c₀·ln(z/z₀)]", sustitucion: `1 / ln(${fmt(Math.max(d.h, v.zmin), 2)}/${v.z0}) = ${fmt(v.Iv, 3)}`, ref: "EN 1991-1-4 §4.4, ec. 4.7" }),
      num({ titulo: "Presión máxima (de pico)", simbolo: "q<sub>p</sub>(z)", unidad: "kN/m²", valor: v.qp, dec: 3, tol: 0.01,
        formula: "q<sub>p</sub> = [1 + 7·I<sub>v</sub>]·½·ρ·v<sub>m</sub>² ; v<sub>m</sub> = c<sub>r</sub>·v<sub>b</sub>",
        sustitucion: `[1 + 7·${fmt(v.Iv, 3)}]·${fmt(v.qb, 1)}·${fmt(v.cr, 3)}²·10⁻³ = ${fmt(v.qp, 3)} kN/m²`, ref: "EN 1991-1-4 §4.5, ec. 4.8" }),
      num({ titulo: "Paredes: coeficiente zona D (barlovento)", simbolo: "c<sub>pe,D</sub>", unidad: "", valor: par.D, dec: 2, tol: 0.02,
        formula: `h/d = ${fmt(d.h, 2)}/${fmt(d.d, 2)} = ${fmt(par.r, 2)}`, sustitucion: `c<sub>pe,D</sub> = ${fmt(par.D, 2)} ; c<sub>pe,E</sub> = ${fmt(par.E, 2)}`, ref: "EN 1991-1-4 Tabla 7.1" }),
      num({ titulo: "Cubierta: coeficiente zona G", simbolo: "c<sub>pe,G</sub>", unidad: "", valor: cub.G, dec: 2, tol: 0.02,
        formula: `α = ${fmt(d.alfa, 1)}°, θ = 0° ; e = mín(b; 2h) = ${fmt(e, 2)} m ; zona G de ancho e/10 = ${fmt(e / 10, 2)} m`,
        sustitucion: `G: ${fmt(cub.G, 2)} ; H: ${fmt(cub.H, 2)} ; J: ${fmt(cub.J, 2)} ; I: ${fmt(cub.I, 2)}`, ref: "EN 1991-1-4 Tabla 7.4a",
        nota: "Se toman los valores de succión de c<sub>pe,10</sub> (área cargada > 10 m²)." }),
      zonaW("D", par.D), zonaW("E", par.E), zonaW("G", cub.G), zonaW("H", cub.H), zonaW("J", cub.J), zonaW("I", cub.I),
      num({ titulo: "Nieve en el suelo", simbolo: "s<sub>k</sub>", unidad: "kN/m²", valor: sk, dec: 3, tol: 0.01,
        formula: "s<sub>k</sub> = (0,264·z − 0,002)·[1 + (A/256)²]", sustitucion: `(0,264·${d.zona} − 0,002)·[1 + (${d.A}/256)²] = ${fmt(sk, 3)} kN/m²`,
        ref: "EN 1991-1-3 Anexo C, Tabla C.1", nota: "En España, s<sub>k</sub> se toma del Anejo Nacional / CTE DB SE-AE según zona y altitud." }),
      num({ titulo: "Coeficiente de forma", simbolo: "μ₁", unidad: "", valor: mu, dec: 2, tol: 0.01,
        formula: "0° ≤ α ≤ 30° → μ₁ = 0,8", sustitucion: `α = ${fmt(d.alfa, 1)}° → μ₁ = ${fmt(mu, 2)}`, ref: "EN 1991-1-3 Tabla 5.2" }),
      num({ titulo: "Nieve en cubierta", simbolo: "s", unidad: "kN/m²", valor: sr, dec: 3, tol: 0.01,
        formula: "s = μ₁·C<sub>e</sub>·C<sub>t</sub>·s<sub>k</sub> (C<sub>e</sub> = C<sub>t</sub> = 1)", sustitucion: `${fmt(mu, 2)}·${fmt(sk, 3)} = ${fmt(sr, 3)} kN/m²`, ref: "EN 1991-1-3 §5.2, ec. 5.7" }),
      num({ titulo: "Nieve por pórtico", simbolo: "s·s<sub>pórt</sub>", unidad: "kN/m", valor: sr * d.s, dec: 2,
        formula: "s × separación", sustitucion: `${fmt(sr, 3)}·${fmt(d.s, 2)} = ${fmt(sr * d.s, 2)} kN/m` }),
    ];
  },
};

// ---------- Flexocompresión (Anexo A) ----------
TIPOS.pilar_flexocompresion = {
  nombre: "Pilar de pórtico a flexocompresión (§6.3.3, Anexo A)",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil del pilar" },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Altura del pilar", u: "m" },
    { k: "Lcr_y", t: "num", n: "Lcr,y (plano del pórtico)", u: "m" },
    { k: "Lcr_z", t: "num", n: "Lcr,z = Lcr,LT (fuera del plano)", u: "m" },
    { k: "NEd", t: "num", n: "Axil de cálculo NEd", u: "kN" },
    { k: "MEd", t: "num", n: "Momento en cabeza My,Ed", u: "kNm" },
    { k: "VEd", t: "num", n: "Cortante VEd", u: "kN" },
    { k: "psi", t: "num", n: "ψ = M pie / M cabeza (−1 a 1)", u: "" },
  ],
  pasos(d) {
    const p = perfil(d.perfil);
    const m = ec3.acero(d.acero, p.tf);
    const r = ec3.interaccionAnexoA(p, m, { Lcr_y: d.Lcr_y * 1000, Lcr_z: d.Lcr_z * 1000, NEd: d.NEd, MyEd: d.MEd, psi: d.psi });
    const dN = (d.NEd * 1e3) / (p.tw * m.fy);
    const alfa = Math.min(1, (p.d + dN) / (2 * p.d));
    const alma = ec3.claseAlma(p.d, p.tw, m.eps, alfa, -1);
    const ala = ec3.claseAla((p.b - p.tw - 2 * p.r) / 2, p.tf, m.eps);
    const clase = Math.max(alma.clase, ala.clase);
    const v = ec3.VplRd(p, m);
    const Npl = ec3.NplRd(p, m);
    const mn = ec3.MNyRd(p, m, d.NEd);
    const f3 = (x) => fmt(x, 3), f4 = (x) => fmt(x, 4);
    const pasos = [
      ...pasosMaterial(p, m),
      num({ titulo: "Altura comprimida extra del alma por el axil", simbolo: "d<sub>N</sub>", unidad: "mm", valor: dN, dec: 2,
        formula: "d<sub>N</sub> = N<sub>Ed</sub> / (t<sub>w</sub>·f<sub>y</sub>)", sustitucion: `${fmt(d.NEd * 1e3, 0)} / (${fmt(p.tw, 1)}·${m.fy}) = ${fmt(dN, 2)} mm`, ref: "EN 1993-1-1 Tabla 5.2" }),
      num({ titulo: "Fracción comprimida del alma", simbolo: "α", unidad: "", valor: alfa, dec: 3,
        formula: "α = (d + d<sub>N</sub>) / 2d", sustitucion: `(${fmt(p.d, 1)} + ${fmt(dN, 2)}) / (2·${fmt(p.d, 1)}) = ${f3(alfa)}`, ref: "EN 1993-1-1 Tabla 5.2" }),
      num({ titulo: "Límite clase 1 del alma", simbolo: "396ε/(13α−1)", unidad: "", valor: alma.limites[0], dec: 2,
        formula: "α > 0,5 → c/t ≤ 396ε / (13α − 1)", sustitucion: `396·${fmt(m.eps, 3)} / (13·${f3(alfa)} − 1) = ${fmt(alma.limites[0], 2)} ; c/t<sub>w</sub> = ${fmt(alma.esbeltez, 2)} → clase ${alma.clase}`,
        ref: "EN 1993-1-1 Tabla 5.2" }),
      opc({ titulo: "Clase de la sección", simbolo: "Clase", valor: clase, opciones: [1, 2, 3, 4],
        formula: `Ala: c/t<sub>f</sub> = ${fmt(ala.esbeltez, 2)} (9ε = ${fmt(9 * m.eps, 2)}) ; alma clase ${alma.clase}`, ref: "EN 1993-1-1 §5.5" }),
      num({ titulo: "Resistencia a cortante", simbolo: "V<sub>pl,Rd</sub>", unidad: "kN", valor: v.VplRd, dec: 0,
        formula: "A<sub>v</sub>·(f<sub>y</sub>/√3)/γ<sub>M0</sub>", sustitucion: `${fmt(v.Av, 0)}·(${m.fy}/√3) = ${fmt(v.VplRd, 0)} kN ; V<sub>Ed</sub>/V<sub>pl,Rd</sub> = ${f3(d.VEd / v.VplRd)} ${d.VEd <= 0.5 * v.VplRd ? "< 0,5: no reduce el momento" : "> 0,5: reduce el momento (§6.2.8)"}`,
        ref: "EN 1993-1-1 §6.2.6 y §6.2.8" }),
      num({ titulo: "Resistencia plástica a axil", simbolo: "N<sub>pl,Rd</sub>", unidad: "kN", valor: Npl, dec: 0,
        formula: "A·f<sub>y</sub>/γ<sub>M0</sub>", sustitucion: `${fmt(p.A, 0)}·${m.fy} = ${fmt(Npl, 0)} kN`, ref: "EN 1993-1-1 §6.2.4",
        nota: mn.sinReduccion ? "N<sub>Ed</sub> ≤ 0,25·N<sub>pl,Rd</sub> y ≤ 0,5·h<sub>w</sub>t<sub>w</sub>f<sub>y</sub>: el axil no reduce el momento plástico." : `El axil reduce el momento: M<sub>N,y,Rd</sub> = ${fmt(mn.MNyRd, 1)} kNm (§6.2.9)` }),
      num({ titulo: "Resistencia de la sección a flexión", simbolo: "M<sub>N,y,Rd</sub>", unidad: "kNm", valor: mn.MNyRd, dec: 1,
        formula: "M<sub>pl,y,Rd</sub> = W<sub>pl,y</sub>·f<sub>y</sub>/γ<sub>M0</sub> (reducido por axil si procede)", sustitucion: `= ${fmt(mn.MNyRd, 1)} kNm ; M<sub>Ed</sub> = ${fmt(d.MEd, 1)} kNm → ${d.MEd <= mn.MNyRd ? "CUMPLE" : "NO CUMPLE"}`,
        ref: "EN 1993-1-1 §6.2.5 y §6.2.9" }),
      num({ titulo: "Axil crítico eje y", simbolo: "N<sub>cr,y</sub>", unidad: "kN", valor: r.pf.y.Ncr, dec: 0,
        formula: "π²EI<sub>y</sub>/L<sub>cr,y</sub>²", sustitucion: `= ${fmt(r.pf.y.Ncr, 0)} kN ; λ̄<sub>y</sub> = ${f3(r.pf.y.lambda)} ; curva ${r.pf.y.curva}`, ref: "EN 1993-1-1 §6.3.1.2" }),
      num({ titulo: "Reducción por pandeo eje y", simbolo: "χ<sub>y</sub>", unidad: "", valor: r.pf.y.chi, dec: 4, tol: 0.01,
        formula: "χ = 1/[φ + √(φ² − λ̄²)]", sustitucion: `φ<sub>y</sub> = ${f4(r.pf.y.phi)} → χ<sub>y</sub> = ${f4(r.pf.y.chi)}`, ref: "EN 1993-1-1 §6.3.1.2" }),
      num({ titulo: "Axil crítico eje z", simbolo: "N<sub>cr,z</sub>", unidad: "kN", valor: r.pf.z.Ncr, dec: 0,
        formula: "π²EI<sub>z</sub>/L<sub>cr,z</sub>²", sustitucion: `= ${fmt(r.pf.z.Ncr, 0)} kN ; λ̄<sub>z</sub> = ${f3(r.pf.z.lambda)} ; curva ${r.pf.z.curva}`, ref: "EN 1993-1-1 §6.3.1.2" }),
      num({ titulo: "Reducción por pandeo eje z", simbolo: "χ<sub>z</sub>", unidad: "", valor: r.pf.z.chi, dec: 4, tol: 0.01,
        formula: "χ = 1/[φ + √(φ² − λ̄²)]", sustitucion: `φ<sub>z</sub> = ${f4(r.pf.z.phi)} → χ<sub>z</sub> = ${f4(r.pf.z.chi)}`, ref: "EN 1993-1-1 §6.3.1.2" }),
      num({ titulo: "Momento crítico (ley lineal)", simbolo: "M<sub>cr</sub>", unidad: "kNm", valor: r.Mcr, dec: 0, tol: 0.015,
        formula: "M<sub>cr</sub> = C₁·(π²EI<sub>z</sub>/L²)·√(I<sub>w</sub>/I<sub>z</sub> + L²GI<sub>t</sub>/π²EI<sub>z</sub>)", sustitucion: `ψ = ${fmt(d.psi, 2)} → C₁ = ${fmt(r.C1, 2)} → M<sub>cr</sub> = ${fmt(r.Mcr, 0)} kNm`, ref: "SN003" }),
      num({ titulo: "Esbeltez a pandeo lateral", simbolo: "λ̄<sub>LT</sub>", unidad: "", valor: r.lt.lambda, dec: 4, tol: 0.01,
        formula: "√(W<sub>pl,y</sub>f<sub>y</sub>/M<sub>cr</sub>)", sustitucion: `= ${f4(r.lt.lambda)} ; curva ${r.lt.curva} (α<sub>LT</sub> = ${r.lt.alfa})`, ref: "EN 1993-1-1 §6.3.2.2" }),
      num({ titulo: "χLT modificado", simbolo: "χ<sub>LT,mod</sub>", unidad: "", valor: r.lt.chiMod, dec: 4, tol: 0.01,
        formula: "χ<sub>LT,mod</sub> = χ<sub>LT</sub>/f ; k<sub>c</sub> = 1/(1,33 − 0,33ψ)", sustitucion: `χ<sub>LT</sub> = ${f4(r.lt.chi)} ; k<sub>c</sub> = ${f4(r.kc)} ; f = ${f4(r.lt.f)} → χ<sub>LT,mod</sub> = ${f4(r.lt.chiMod)}`, ref: "EN 1993-1-1 §6.3.2.3" }),
      num({ titulo: "Coeficiente μy", simbolo: "μ<sub>y</sub>", unidad: "", valor: r.muy, dec: 4, tol: 0.005,
        formula: "μ = (1 − N<sub>Ed</sub>/N<sub>cr</sub>) / (1 − χ·N<sub>Ed</sub>/N<sub>cr</sub>)", sustitucion: `μ<sub>y</sub> = ${f4(r.muy)} ; μ<sub>z</sub> = ${f4(r.muz)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Coeficiente μz", simbolo: "μ<sub>z</sub>", unidad: "", valor: r.muz, dec: 4, tol: 0.005,
        formula: "μ<sub>z</sub> = (1 − N<sub>Ed</sub>/N<sub>cr,z</sub>) / (1 − χ<sub>z</sub>·N<sub>Ed</sub>/N<sub>cr,z</sub>)", sustitucion: `= ${f4(r.muz)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Factor plástico wy", simbolo: "w<sub>y</sub>", unidad: "", valor: r.wy, dec: 3, tol: 0.01,
        formula: "w = W<sub>pl</sub>/W<sub>el</sub> ≤ 1,5", sustitucion: `w<sub>y</sub> = ${f3(r.wy)} ; w<sub>z</sub> = ${f3(r.wz)} ; n<sub>pl</sub> = N<sub>Ed</sub>/(N<sub>Rk</sub>/γ<sub>M1</sub>) = ${f4(r.npl)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Axil crítico de pandeo por torsión", simbolo: "N<sub>cr,T</sub>", unidad: "kN", valor: r.NcrT, dec: 0, tol: 0.015,
        formula: "N<sub>cr,T</sub> = (A/I₀)·(GI<sub>t</sub> + π²EI<sub>w</sub>/L²) ; I₀ = I<sub>y</sub> + I<sub>z</sub>", sustitucion: `I₀ = ${fmt(r.I0 / 1e4, 0)} cm⁴ → N<sub>cr,T</sub> = ${fmt(r.NcrT, 0)} kN`, ref: "SN003" }),
      num({ titulo: "Momento crítico con momento uniforme", simbolo: "M<sub>cr,0</sub>", unidad: "kNm", valor: r.Mcr0, dec: 1, tol: 0.015,
        formula: "M<sub>cr</sub> con C₁ = 1", sustitucion: `= ${fmt(r.Mcr0, 1)} kNm → λ̄₀ = √(W<sub>pl,y</sub>f<sub>y</sub>/M<sub>cr,0</sub>) = ${f3(r.lambda0)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Esbeltez límite", simbolo: "λ̄<sub>0,lim</sub>", unidad: "", valor: r.lambda0lim, dec: 4, tol: 0.01,
        formula: "λ̄<sub>0,lim</sub> = 0,2·√C₁·⁴√[(1 − N<sub>Ed</sub>/N<sub>cr,z</sub>)(1 − N<sub>Ed</sub>/N<sub>cr,TF</sub>)]",
        sustitucion: `= ${f4(r.lambda0lim)} → λ̄₀ ${r.sensibleLT ? ">" : "≤"} λ̄<sub>0,lim</sub>: ${r.sensibleLT ? "la barra es sensible al pandeo lateral" : "no hay pandeo lateral (χ<sub>LT</sub> = 1)"}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Coeficiente Cmy,0", simbolo: "C<sub>my,0</sub>", unidad: "", valor: r.Cmy0, dec: 4, tol: 0.005,
        formula: "C<sub>my,0</sub> = 0,79 + 0,21ψ + 0,36(ψ − 0,33)·N<sub>Ed</sub>/N<sub>cr,y</sub>", sustitucion: `= ${f4(r.Cmy0)}`, ref: "EN 1993-1-1 Anexo A, Tabla A.2" }),
      num({ titulo: "Coeficiente Cmy", simbolo: "C<sub>my</sub>", unidad: "", valor: r.Cmy, dec: 4, tol: 0.005,
        formula: "C<sub>my</sub> = C<sub>my,0</sub> + (1 − C<sub>my,0</sub>)·√ε<sub>y</sub>a<sub>LT</sub>/(1 + √ε<sub>y</sub>a<sub>LT</sub>)",
        sustitucion: `ε<sub>y</sub> = (M<sub>Ed</sub>/N<sub>Ed</sub>)·(A/W<sub>el,y</sub>) = ${fmt(r.epsY, 2)} ; a<sub>LT</sub> = 1 − I<sub>t</sub>/I<sub>y</sub> = ${f4(r.aLT)} → C<sub>my</sub> = ${f4(r.Cmy)} ; C<sub>mLT</sub> = ${f4(r.CmLT)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Coeficiente Cyy", simbolo: "C<sub>yy</sub>", unidad: "", valor: r.Cyy, dec: 4, tol: 0.005,
        formula: "C<sub>yy</sub> = 1 + (w<sub>y</sub> − 1)[(2 − 1,6C<sub>my</sub>²λ̄<sub>máx</sub>/w<sub>y</sub> − 1,6C<sub>my</sub>²λ̄<sub>máx</sub>²/w<sub>y</sub>)n<sub>pl</sub> − b<sub>LT</sub>] ≥ W<sub>el,y</sub>/W<sub>pl,y</sub>",
        sustitucion: `λ̄<sub>máx</sub> = ${f3(r.lmax)} ; b<sub>LT</sub> = 0 (M<sub>z</sub> = 0) → C<sub>yy</sub> = ${f4(r.Cyy)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Coeficiente Czy", simbolo: "C<sub>zy</sub>", unidad: "", valor: r.Czy, dec: 4, tol: 0.01,
        formula: "C<sub>zy</sub> = 1 + (w<sub>y</sub> − 1)[(2 − 14C<sub>my</sub>²λ̄<sub>máx</sub>²/w<sub>y</sub>⁵)n<sub>pl</sub> − d<sub>LT</sub>] ≥ 0,6√(w<sub>y</sub>/w<sub>z</sub>)·W<sub>el,y</sub>/W<sub>pl,y</sub>",
        sustitucion: `= ${f4(r.Czy)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Factor de interacción kyy", simbolo: "k<sub>yy</sub>", unidad: "", valor: r.kyy, dec: 4, tol: 0.01,
        formula: "k<sub>yy</sub> = C<sub>my</sub>C<sub>mLT</sub>·μ<sub>y</sub>/(1 − N<sub>Ed</sub>/N<sub>cr,y</sub>)·1/C<sub>yy</sub>", sustitucion: `= ${f4(r.kyy)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Factor de interacción kzy", simbolo: "k<sub>zy</sub>", unidad: "", valor: r.kzy, dec: 4, tol: 0.01,
        formula: "k<sub>zy</sub> = C<sub>my</sub>C<sub>mLT</sub>·μ<sub>z</sub>/(1 − N<sub>Ed</sub>/N<sub>cr,y</sub>)·1/C<sub>zy</sub>·0,6√(w<sub>y</sub>/w<sub>z</sub>)", sustitucion: `= ${f4(r.kzy)}`, ref: "EN 1993-1-1 Anexo A" }),
      num({ titulo: "Interacción, ecuación 6.61", simbolo: "Ec. 6.61", unidad: "", valor: r.ec661, dec: 3, tol: 0.015,
        formula: "N<sub>Ed</sub>/(χ<sub>y</sub>N<sub>Rk</sub>/γ<sub>M1</sub>) + k<sub>yy</sub>·M<sub>y,Ed</sub>/(χ<sub>LT</sub>M<sub>y,Rk</sub>/γ<sub>M1</sub>) ≤ 1",
        sustitucion: `= ${f3(r.ec661)} → ${r.ec661 <= 1 ? "CUMPLE" : "NO CUMPLE"}`, ref: "EN 1993-1-1 §6.3.3(4)" }),
      num({ titulo: "Interacción, ecuación 6.62", simbolo: "Ec. 6.62", unidad: "", valor: r.ec662, dec: 3, tol: 0.015,
        formula: "N<sub>Ed</sub>/(χ<sub>z</sub>N<sub>Rk</sub>/γ<sub>M1</sub>) + k<sub>zy</sub>·M<sub>y,Ed</sub>/(χ<sub>LT</sub>M<sub>y,Rk</sub>/γ<sub>M1</sub>) ≤ 1",
        sustitucion: `= ${f3(r.ec662)} → ${r.ec662 <= 1 ? "CUMPLE" : "NO CUMPLE"}`, ref: "EN 1993-1-1 §6.3.3(4)" }),
    ];
    return pasos;
  },
};

// ---------- Placa base a compresión (SN037) ----------
TIPOS.placa_base = {
  nombre: "Placa base de pilar a compresión centrada (SN037)",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil del pilar" },
    { k: "NEd", t: "num", n: "Axil de cálculo Nj,Ed", u: "kN" },
    { k: "fck", t: "num", n: "Resistencia del hormigón fck", u: "N/mm²" },
    { k: "acero", t: "acero", n: "Acero de la placa" },
    { k: "bp", t: "num", n: "Ancho de la placa bp", u: "mm" },
    { k: "hp", t: "num", n: "Largo de la placa hp", u: "mm" },
    { k: "alfa", t: "num", n: "α = √(Ac1/Ac0) de la cimentación (1 a 3)", u: "" },
  ],
  pasos(d) {
    const p = perfil(d.perfil);
    const fyp = ec3.acero(d.acero, 30).fy;
    const r = un.placaBaseCompresion(p, { NEd: d.NEd, fck: d.fck, fyp, bp: d.bp, hp: d.hp, alfa: d.alfa });
    return [
      num({ titulo: "Resistencia de cálculo del hormigón", simbolo: "f<sub>cd</sub>", unidad: "N/mm²", valor: r.fcd, dec: 2,
        formula: "f<sub>cd</sub> = α<sub>cc</sub>·f<sub>ck</sub>/γ<sub>c</sub> (α<sub>cc</sub> = 1, γ<sub>c</sub> = 1,5)", sustitucion: `${d.fck}/1,5 = ${fmt(r.fcd, 2)} N/mm²`, ref: "EN 1992-1-1 §3.1.6" }),
      num({ titulo: "Resistencia de apoyo de la unión", simbolo: "f<sub>jd</sub>", unidad: "N/mm²", valor: r.fjd, dec: 2,
        formula: "f<sub>jd</sub> = α·β<sub>j</sub>·f<sub>cd</sub> (β<sub>j</sub> = 2/3)", sustitucion: `${fmt(d.alfa, 2)}·0,667·${fmt(r.fcd, 2)} = ${fmt(r.fjd, 2)} N/mm²`,
        ref: "EN 1993-1-8 §6.2.5 ; SN037 Tabla 4.1", nota: "Si no se conocen las dimensiones de la cimentación, SN037 propone α = 1,5." }),
      num({ titulo: "Área de apoyo necesaria", simbolo: "A<sub>c0</sub>", unidad: "mm²", valor: r.Ac0req, dec: 0,
        formula: "A<sub>c0</sub> = máx[ (1/h<sub>c</sub>b<sub>fc</sub>)·(N/f<sub>cd</sub>)² ; N/f<sub>cd</sub> ]",
        sustitucion: `máx(${fmt(r.A1, 0)} ; ${fmt(r.A2, 0)}) = ${fmt(r.Ac0req, 0)} mm² ${r.cortaProyeccion ? `< 0,95·h·b = ${fmt(0.95 * p.h * p.b, 0)}: placa de corta proyección` : "≥ 0,95·h·b: hace falta placa de gran proyección"}`,
        ref: "SN037 §3" }),
      num({ titulo: "Término independiente de la ecuación de c", simbolo: "C", unidad: "mm²", valor: r.C, dec: 0,
        formula: "C = 0,5·N/f<sub>jd</sub> − (2b<sub>fc</sub>t<sub>fc</sub> + 4t<sub>fc</sub>² + 0,5h<sub>c</sub>t<sub>wc</sub> − t<sub>fc</sub>t<sub>wc</sub>)",
        sustitucion: `= ${fmt(r.C, 0)} mm² ; B = −(b<sub>fc</sub> − t<sub>wc</sub> + h<sub>c</sub>) = ${fmt(r.B, 0)} mm ; A = 2`, ref: "SN037 §4" }),
      num({ titulo: "Anchura de apoyo adicional", simbolo: "c", unidad: "mm", valor: r.c, dec: 1,
        formula: "c = [−B − √(B² − 4AC)] / 2A", sustitucion: `= ${fmt(r.c, 1)} mm ; ≤ (h<sub>c</sub> − 2t<sub>fc</sub>)/2 = ${fmt(r.limSolape, 1)} y ≤ (b<sub>p</sub> − t<sub>w</sub>)/2 = ${fmt(r.limAncho, 1)} → ${r.c <= r.limSolape && r.c <= r.limAncho ? "CUMPLE" : "NO CUMPLE"}`,
        ref: "SN037 §4" }),
      num({ titulo: "Área eficaz bajo cada ala", simbolo: "A<sub>c0,f</sub>", unidad: "mm²", valor: r.Af, dec: 0,
        formula: "A<sub>c0,f</sub> = (b<sub>fc</sub> + 2·vuelo)·(vuelo + t<sub>fc</sub> + c)", sustitucion: `= ${fmt(r.Af, 0)} mm²`, ref: "SN037 §4" }),
      num({ titulo: "Área eficaz bajo el alma", simbolo: "A<sub>c0,w</sub>", unidad: "mm²", valor: r.Aw, dec: 0,
        formula: "A<sub>c0,w</sub> = [h<sub>c</sub> − 2(t<sub>fc</sub> + c)]·(2c + t<sub>wc</sub>)", sustitucion: `[${p.h} − 2(${fmt(p.tf, 1)} + ${fmt(r.c, 1)})]·(2·${fmt(r.c, 1)} + ${fmt(p.tw, 1)}) = ${fmt(r.Aw, 0)} mm²`, ref: "SN037 §4" }),
      num({ titulo: "Resistencia de la placa base", simbolo: "N<sub>j,Rd</sub>", unidad: "kN", valor: r.NRd, dec: 0,
        formula: "N<sub>j,Rd</sub> = (2A<sub>c0,f</sub> + A<sub>c0,w</sub>)·f<sub>jd</sub>", sustitucion: `(2·${fmt(r.Af, 0)} + ${fmt(r.Aw, 0)})·${fmt(r.fjd, 2)} = ${fmt(r.NRd, 0)} kN → ${d.NEd <= r.NRd ? "CUMPLE" : "NO CUMPLE"}`,
        ref: "EN 1993-1-8 §6.2.8.2 ; SN037" }),
      num({ titulo: "Espesor mínimo de la placa", simbolo: "t<sub>p,mín</sub>", unidad: "mm", valor: r.tmin, dec: 1,
        formula: "t<sub>p</sub> ≥ c / √(f<sub>yp</sub> / (3·f<sub>jd</sub>·γ<sub>M0</sub>))", sustitucion: `${fmt(r.c, 1)} / √(${fyp} / (3·${fmt(r.fjd, 2)})) = ${fmt(r.tmin, 1)} mm → adopta el espesor comercial superior`,
        ref: "EN 1993-1-8 §6.2.5(4)" }),
    ];
  },
};

// ---------- Unión articulada con chapa frontal (SN014 / SN015) ----------
TIPOS.union_chapa_frontal = {
  nombre: "Unión articulada viga-pilar con chapa frontal atornillada",
  campos: [
    { k: "viga", t: "perfil", n: "Viga" },
    { k: "pilar", t: "perfil", n: "Pilar (apoyo en su ala)" },
    { k: "acero", t: "acero", n: "Acero de viga, pilar y chapa" },
    { k: "VEd", t: "num", n: "Cortante de cálculo VEd", u: "kN" },
    { k: "hp", t: "num", n: "Altura de la chapa hp", u: "mm" },
    { k: "bp", t: "num", n: "Ancho de la chapa bp", u: "mm" },
    { k: "tp", t: "num", n: "Espesor de la chapa tp", u: "mm" },
    { k: "tornillo", t: "lista", n: "Tornillo", op: ["M12", "M16", "M20", "M22", "M24", "M27", "M30"] },
    { k: "grado", t: "lista", n: "Calidad", op: ["4.6", "5.6", "6.8", "8.8", "10.9"] },
    { k: "n1", t: "num", n: "Filas horizontales n1", u: "" },
    { k: "e1", t: "num", n: "Distancia al borde vertical e1", u: "mm" },
    { k: "p1", t: "num", n: "Separación entre filas p1", u: "mm" },
    { k: "p3", t: "num", n: "Gramil entre columnas de tornillos p3", u: "mm" },
    { k: "a", t: "num", n: "Garganta de soldadura a", u: "mm" },
  ],
  pasos(d) {
    const v = perfil(d.viga), c = perfil(d.pilar);
    const m = ec3.acero(d.acero, Math.max(d.tp, v.tf));
    const t = un.tornillo(d.tornillo, d.grado);
    const e2 = (d.bp - d.p3) / 2, e2c = (c.b - d.p3) / 2;
    const r = un.chapaFrontalArticulada(v, { hp: d.hp, bp: d.bp, tp: d.tp, fy: m.fy, fu: m.fu }, t,
      { n1: d.n1, n2: 2, e1: d.e1, p1: d.p1, e2, e2c, p3: d.p3, a: d.a }, { acero_viga: d.acero, fyv: m.fy, fyc: m.fy, tfc: c.tf });
    const gob = r.VRd === r.VRd1 ? "tornillos a cortante" : r.VRd === r.VRd2 ? "aplastamiento de la chapa" : "alma de la viga a cortante";
    return [
      num({ titulo: "Espesor máximo de chapa para que la unión sea dúctil", simbolo: "t<sub>p,máx</sub>", unidad: "mm", valor: r.ductil, dec: 2,
        formula: "t<sub>p</sub> ≤ (d/2,8)·√(f<sub>ub</sub>/f<sub>y,p</sub>)", sustitucion: `(${t.d}/2,8)·√(${t.fub}/${m.fy}) = ${fmt(r.ductil, 2)} mm ; t<sub>p</sub> = ${d.tp} mm → ${r.ductilOK ? "CUMPLE" : "NO CUMPLE"}`, ref: "SN014" }),
      num({ titulo: "Garganta mínima de la soldadura", simbolo: "a<sub>mín</sub>", unidad: "mm", valor: r.amin, dec: 1,
        formula: `a ≥ ${fmt(un.COEF_SOLDADURA[d.acero] ?? 0.38, 2)}·t<sub>w,viga</sub> (${d.acero})`, sustitucion: `${fmt(un.COEF_SOLDADURA[d.acero] ?? 0.38, 2)}·${fmt(v.tw, 1)} = ${fmt(r.amin, 1)} mm ; a = ${d.a} mm → ${d.a >= r.amin ? "CUMPLE" : "NO CUMPLE"}`,
        ref: "SN014", nota: "Evita que la soldadura rompa antes de que la unión se deforme." }),
      num({ titulo: "Resistencia a cortante de un tornillo", simbolo: "F<sub>v,Rd</sub>", unidad: "kN", valor: r.FvRd, dec: 2,
        formula: "F<sub>v,Rd</sub> = α<sub>v</sub>·f<sub>ub</sub>·A<sub>s</sub>/γ<sub>M2</sub>", sustitucion: `${t.av}·${t.fub}·${t.As}/1,25 = ${fmt(r.FvRd, 2)} kN`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Tornillos a cortante (n = " + r.n + ")", simbolo: "V<sub>Rd,1</sub>", unidad: "kN", valor: r.VRd1, dec: 0,
        formula: "V<sub>Rd,1</sub> = 0,8·n·F<sub>v,Rd</sub>", sustitucion: `0,8·${r.n}·${fmt(r.FvRd, 2)} = ${fmt(r.VRd1, 0)} kN`, ref: "SN014",
        nota: "El 0,8 tiene en cuenta la tracción que aparece en los tornillos superiores." }),
      num({ titulo: "Coeficiente αb", simbolo: "α<sub>b</sub>", unidad: "", valor: r.ab, dec: 2,
        formula: "α<sub>b</sub> = mín(e₁/3d₀ ; p₁/3d₀ − ¼ ; f<sub>ub</sub>/f<sub>u,p</sub> ; 1)",
        sustitucion: `mín(${fmt(d.e1 / (3 * t.d0), 2)} ; ${fmt(d.p1 / (3 * t.d0) - 0.25, 2)} ; ${fmt(t.fub / m.fu, 2)} ; 1) = ${fmt(r.ab, 2)}`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Coeficiente k1", simbolo: "k₁", unidad: "", valor: r.k1, dec: 2,
        formula: "k₁ = mín(2,8·e₂/d₀ − 1,7 ; 1,4·p₂/d₀ − 1,7 ; 2,5)", sustitucion: `e₂ = ${fmt(e2, 1)} mm → k₁ = ${fmt(r.k1, 2)}`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Aplastamiento de la chapa por tornillo", simbolo: "F<sub>b,Rd</sub>", unidad: "kN", valor: r.FbRd, dec: 2,
        formula: "F<sub>b,Rd</sub> = k₁·α<sub>b</sub>·f<sub>u,p</sub>·d·t<sub>p</sub>/γ<sub>M2</sub>", sustitucion: `${fmt(r.k1, 2)}·${fmt(r.ab, 2)}·${m.fu}·${t.d}·${d.tp}/1,25 = ${fmt(r.FbRd, 2)} kN → V<sub>Rd,2</sub> = ${fmt(r.VRd2, 0)} kN`,
        ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Alma de la viga a cortante", simbolo: "V<sub>Rd,8</sub>", unidad: "kN", valor: r.VRd8, dec: 0,
        formula: "V<sub>Rd,8</sub> = 0,9·h<sub>p</sub>·t<sub>w</sub>·f<sub>y</sub>/(√3·γ<sub>M0</sub>)", sustitucion: `0,9·${d.hp}·${fmt(v.tw, 1)}·${m.fy}/√3 = ${fmt(r.VRd8, 0)} kN`, ref: "SN014" }),
      num({ titulo: "Resistencia a cortante de la unión", simbolo: "V<sub>Rd</sub>", unidad: "kN", valor: r.VRd, dec: 0,
        formula: "V<sub>Rd</sub> = mín(V<sub>Rd,1</sub> ; V<sub>Rd,2</sub> ; V<sub>Rd,8</sub>)", sustitucion: `= ${fmt(r.VRd, 0)} kN (gobierna ${gob}) ; V<sub>Ed</sub> = ${d.VEd} kN → ${d.VEd <= r.VRd + 0.5 ? "CUMPLE" : "NO CUMPLE"}`,
        nota: "El ejemplo SX012 incluye otros modos (secciones bruta y neta, desgarro) que no gobiernan en este caso." }),
      num({ titulo: "Brazo m de la chapa", simbolo: "m<sub>p</sub>", unidad: "mm", valor: r.mp, dec: 2,
        formula: "m<sub>p</sub> = (p₃ − t<sub>w</sub> − 2·0,8·a·√2)/2", sustitucion: `(${d.p3} − ${fmt(v.tw, 1)} − 2·0,8·${d.a}·√2)/2 = ${fmt(r.mp, 2)} mm ; n<sub>p</sub> = ${fmt(r.np, 1)} mm ; e<sub>w</sub> = d<sub>w</sub>/4 = ${fmt(r.ew, 2)} mm`,
        ref: "EN 1993-1-8 §6.2.4" }),
      num({ titulo: "Momento plástico de la chapa (atado)", simbolo: "M<sub>pl,Rd,u</sub>", unidad: "kNm", valor: r.Mpl, dec: 2,
        formula: "¼·h<sub>p</sub>·t<sub>p</sub>²·f<sub>u,p</sub>/γ<sub>M,u</sub> (γ<sub>M,u</sub> = 1,1)", sustitucion: `¼·${d.hp}·${d.tp}²·${m.fu}/1,1 = ${fmt(r.Mpl, 2)} kNm`, ref: "SN015" }),
      num({ titulo: "Modo 1: chapa en flexión", simbolo: "F<sub>Rd,u,ep1</sub>", unidad: "kN", valor: r.F1, dec: 0,
        formula: "(8n<sub>p</sub> − 2e<sub>w</sub>)·M<sub>pl</sub> / [2m<sub>p</sub>n<sub>p</sub> − e<sub>w</sub>(m<sub>p</sub> + n<sub>p</sub>)]", sustitucion: `= ${fmt(r.F1, 0)} kN`, ref: "EN 1993-1-8 Tabla 6.2" }),
      num({ titulo: "Modo 2: flexión de chapa y rotura de tornillos", simbolo: "F<sub>Rd,u,ep2</sub>", unidad: "kN", valor: r.F2, dec: 0,
        formula: "(2M<sub>pl</sub> + n<sub>p</sub>·ΣF<sub>t,Rd,u</sub>) / (m<sub>p</sub> + n<sub>p</sub>) ; F<sub>t,Rd,u</sub> = 0,9·f<sub>ub</sub>A<sub>s</sub>/1,1",
        sustitucion: `F<sub>t,Rd,u</sub> = ${fmt(r.FtRd, 1)} kN ; ΣF = ${fmt(r.sumFt, 1)} kN → ${fmt(r.F2, 0)} kN`, ref: "EN 1993-1-8 Tabla 6.2" }),
      num({ titulo: "Resistencia de atado de la chapa", simbolo: "N<sub>Rd,u,2</sub>", unidad: "kN", valor: r.NRd2, dec: 0,
        formula: "mín(F<sub>Rd,u,ep1</sub> ; F<sub>Rd,u,ep2</sub>)", sustitucion: `= ${fmt(r.NRd2, 0)} kN`, ref: "SN015",
        nota: "La resistencia de atado evita el colapso progresivo; se compara con la fuerza de atado exigida (EN 1991-1-7)." }),
    ];
  },
};

// ---------- Celosías ----------
const UPES = ["UPE 80", "UPE 100", "UPE 120", "UPE 140", "UPE 160", "UPE 180", "UPE 200", "UPE 220", "UPE 240", "UPE 270", "UPE 300"];

function pasosPandeoBarra(r, A, I, Lcr, fy, eje, titulo) {
  return [
    num({ titulo: `${titulo}: axil crítico`, simbolo: `N<sub>cr,${eje}</sub>`, unidad: "kN", valor: r.Ncr, dec: 0,
      formula: "N<sub>cr</sub> = π²·E·I / L<sub>cr</sub>²", sustitucion: `π²·210000·${fmt(I / 1e4, 1)}·10⁴ / ${fmt(Lcr, 0)}² = ${fmt(r.Ncr, 0)} kN`, ref: "EN 1993-1-1 §6.3.1.2" }),
    num({ titulo: `${titulo}: esbeltez adimensional`, simbolo: `λ̄<sub>${eje}</sub>`, unidad: "", valor: r.lambda, dec: 3, tol: 0.01,
      formula: "λ̄ = √(A·f<sub>y</sub> / N<sub>cr</sub>)", sustitucion: `√(${fmt(A, 0)}·${fy} / ${fmt(r.Ncr * 1000, 0)}) = ${fmt(r.lambda, 3)}` }),
    num({ titulo: `${titulo}: coeficiente de reducción`, simbolo: `χ<sub>${eje}</sub>`, unidad: "", valor: r.chi, dec: 3, tol: 0.01,
      formula: "Φ = 0,5[1 + α(λ̄ − 0,2) + λ̄²] ; χ = 1/(Φ + √(Φ² − λ̄²))", sustitucion: `α = 0,49 (curva c) ; Φ = ${fmt(r.phi, 3)} → χ = ${fmt(r.chi, 3)}`, ref: "EN 1993-1-1 Tabla 6.2" }),
    num({ titulo: `${titulo}: resistencia a pandeo`, simbolo: `N<sub>b,Rd,${eje}</sub>`, unidad: "kN", valor: r.NbRd, dec: 0,
      formula: "N<sub>b,Rd</sub> = χ·A·f<sub>y</sub> / γ<sub>M1</sub>", sustitucion: `${fmt(r.chi, 3)}·${fmt(A, 0)}·${fy} / 1,0 = ${fmt(r.NbRd, 0)} kN`, ref: "EN 1993-1-1 §6.3.1.1" }),
  ];
}

TIPOS.cordon_empresillado = {
  nombre: "Cordón de celosía con dos U empresilladas",
  campos: [
    { k: "cordon", t: "lista", n: "Perfil de cada cordón", op: UPES },
    { k: "presilla", t: "lista", n: "Perfil de las presillas", op: UPES },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "panel", t: "num", n: "Longitud de panel en planta", u: "m" },
    { k: "alfa", t: "num", n: "Pendiente del cordón", u: "°" },
    { k: "paneles_correa", t: "num", n: "Paneles entre correas (arriostramiento lateral)", u: "" },
    { k: "a", t: "num", n: "Separación entre presillas a", u: "m" },
    { k: "l_pres", t: "num", n: "Longitud de cada presilla", u: "mm" },
    { k: "NEd", t: "num", n: "Compresión de cálculo NEd", u: "kN" },
    { k: "NtEd", t: "num", n: "Tracción de cálculo (otra combinación)", u: "kN" },
  ],
  pasos(d) {
    const ch = perfilU(d.cordon), pr = perfilU(d.presilla);
    const m = ec3.acero(d.acero, ch.tf), fy = m.fy;
    const c = Math.cos((d.alfa * Math.PI) / 180);
    const L1 = (d.panel * 1000) / c, L2 = (d.paneles_correa * d.panel * 1000) / c;
    const h0 = pr.h + 2 * ch.ys, a = d.a * 1000;
    const r = ec3.cordonEmpresillado(ch, fy, { L_plano: L1, L_fuera: L2, a, h0, l_pres: d.l_pres, t_pres: pr.tw }, d.NEd);
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const P = r.presilla;
    return [
      info({ titulo: "Datos de un cordón", simbolo: `A (${d.cordon})`, unidad: "mm²", valor: ch.A, dec: 0,
        formula: "A<sub>ch</sub>, I<sub>y</sub>, I<sub>z</sub> = I<sub>ch</sub>, W<sub>pl,z</sub>, y<sub>s</sub> (cg desde el dorso del alma)",
        sustitucion: `A = ${fmt(ch.A / 100, 2)} cm² ; I<sub>y</sub> = ${fmt(ch.Iy / 1e4, 0)} cm⁴ ; I<sub>z</sub> = ${fmt(ch.Iz / 1e4, 1)} cm⁴ ; W<sub>pl,z</sub> = ${fmt(ch.Wplz / 1e3, 1)} cm³ ; y<sub>s</sub> = ${fmt(ch.ys, 1)} mm ; f<sub>y</sub> = ${fy} N/mm²` }),
      num({ titulo: "Distancia entre centros de gravedad de los cordones", simbolo: "h<sub>0</sub>", unidad: "mm", valor: h0, dec: 1,
        formula: "h<sub>0</sub> = h<sub>presilla</sub> + 2·y<sub>s</sub>", sustitucion: `${pr.h} + 2·${fmt(ch.ys, 1)} = ${fmt(h0, 1)} mm`,
        nota: "Las U se colocan con el dorso del alma contra la presilla, que es también la barra del alma de la celosía." }),
      num({ titulo: "Longitud de pandeo en el plano", simbolo: "L<sub>cr,y</sub>", unidad: "mm", valor: L1, dec: 0,
        formula: "L<sub>cr</sub> = L<sub>panel</sub> / cos α (distancia entre nudos)", sustitucion: `${fmt(d.panel * 1000, 0)} / cos ${d.alfa}° = ${fmt(L1, 0)} mm`, ref: "EN 1993-1-1 Anexo BB.1" }),
      ...pasosPandeoBarra(r.plano, 2 * ch.A, 2 * ch.Iy, L1, fy, "y", "En el plano"),
      num({ titulo: "Longitud de pandeo fuera del plano", simbolo: "L<sub>cr,z</sub>", unidad: "mm", valor: L2, dec: 0,
        formula: "L<sub>cr</sub> = separación entre correas / cos α", sustitucion: `${d.paneles_correa}·${fmt(d.panel * 1000, 0)} / cos ${d.alfa}° = ${fmt(L2, 0)} mm`,
        nota: "Las correas, unidas a la chapa o al arriostramiento, sujetan lateralmente el cordón superior." }),
      num({ titulo: "Inercia I₁ del elemento armado", simbolo: "I<sub>1</sub>", unidad: "cm⁴", valor: r.I1 / 1e4, dec: 0,
        formula: "I<sub>1</sub> = 0,5·h<sub>0</sub>²·A<sub>ch</sub> + 2·I<sub>ch</sub>", sustitucion: `0,5·${fmt(h0, 1)}²·${fmt(ch.A, 0)} + 2·${fmt(ch.Iz / 1e4, 1)}·10⁴ = ${fmt(r.I1 / 1e4, 0)} cm⁴`, ref: "EN 1993-1-1 Tabla 6.8" }),
      num({ titulo: "Esbeltez del elemento armado", simbolo: "λ", unidad: "", valor: r.lambda, dec: 1, tol: 0.015,
        formula: "i<sub>0</sub> = √(I<sub>1</sub> / 2A<sub>ch</sub>) ; λ = L<sub>cr</sub> / i<sub>0</sub>", sustitucion: `i<sub>0</sub> = ${fmt(r.i0, 1)} mm → λ = ${fmt(L2, 0)}/${fmt(r.i0, 1)} = ${fmt(r.lambda, 1)}` }),
      num({ titulo: "Coeficiente de eficacia", simbolo: "μ", unidad: "", valor: r.mu, dec: 2, tol: 0.02,
        formula: "λ ≤ 75 → μ = 1 ; 75 < λ < 150 → μ = 2 − λ/75 ; λ ≥ 150 → μ = 0", sustitucion: `λ = ${fmt(r.lambda, 1)} → μ = ${fmt(r.mu, 2)}`, ref: "EN 1993-1-1 Tabla 6.8" }),
      num({ titulo: "Inercia eficaz", simbolo: "I<sub>eff</sub>", unidad: "cm⁴", valor: r.Ieff / 1e4, dec: 0,
        formula: "I<sub>eff</sub> = 0,5·h<sub>0</sub>²·A<sub>ch</sub> + 2·μ·I<sub>ch</sub>", sustitucion: `= ${fmt(r.Ieff / 1e4, 0)} cm⁴`, ref: "EN 1993-1-1 Ec. (6.74)" }),
      num({ titulo: "Axil crítico del elemento armado", simbolo: "N<sub>cr</sub>", unidad: "kN", valor: r.Ncr, dec: 0,
        formula: "N<sub>cr</sub> = π²·E·I<sub>eff</sub> / L<sub>cr</sub>²", sustitucion: `π²·210000·${fmt(r.Ieff / 1e4, 0)}·10⁴ / ${fmt(L2, 0)}² = ${fmt(r.Ncr, 0)} kN` }),
      num({ titulo: "Rigidez a cortante de las presillas", simbolo: "S<sub>v</sub>", unidad: "kN", valor: r.Sv, dec: 0,
        formula: "S<sub>v</sub> = 2π²·E·I<sub>ch</sub> / a² (presillas rígidas)", sustitucion: `2π²·210000·${fmt(ch.Iz / 1e4, 1)}·10⁴ / ${fmt(a, 0)}² = ${fmt(r.Sv, 0)} kN`, ref: "EN 1993-1-1 Ec. (6.73)" }),
      num({ titulo: "Momento de segundo orden por la imperfección", simbolo: "M<sub>Ed</sub>", unidad: "kNm", valor: r.MEd, dec: 2, tol: 0.015,
        formula: "M<sub>Ed</sub> = (N<sub>Ed</sub>·e<sub>0</sub> + M<sub>Ed</sub><sup>I</sup>) / (1 − N<sub>Ed</sub>/N<sub>cr</sub> − N<sub>Ed</sub>/S<sub>v</sub>) ; e<sub>0</sub> = L/500",
        sustitucion: `(${d.NEd}·${fmt(r.e0 / 1000, 4)} + 0) / (1 − ${d.NEd}/${fmt(r.Ncr, 0)} − ${d.NEd}/${fmt(r.Sv, 0)}) = ${fmt(r.MEd, 2)} kNm`, ref: "EN 1993-1-1 §6.4.1" }),
      num({ titulo: "Axil en el cordón más cargado", simbolo: "N<sub>ch,Ed</sub>", unidad: "kN", valor: r.Nch, dec: 1,
        formula: "N<sub>ch,Ed</sub> = 0,5·N<sub>Ed</sub> + M<sub>Ed</sub>·h<sub>0</sub>·A<sub>ch</sub> / (2·I<sub>eff</sub>)",
        sustitucion: `0,5·${d.NEd} + ${fmt(r.MEd, 2)}·10⁶·${fmt(h0, 1)}·${fmt(ch.A, 0)} / (2·${fmt(r.Ieff / 1e4, 0)}·10⁴) = ${fmt(r.Nch, 1)} kN`, ref: "EN 1993-1-1 Ec. (6.69)" }),
      num({ titulo: "Cortante en el elemento empresillado", simbolo: "V<sub>Ed</sub>", unidad: "kN", valor: r.VEd, dec: 2, tol: 0.015,
        formula: "V<sub>Ed</sub> = π·M<sub>Ed</sub> / L", sustitucion: `π·${fmt(r.MEd, 2)} / ${fmt(L2 / 1000, 2)} = ${fmt(r.VEd, 2)} kN`, ref: "EN 1993-1-1 Ec. (6.70)" }),
      num({ titulo: "Momento local en el cordón junto a la presilla", simbolo: "M<sub>ch,Ed</sub>", unidad: "kNm", valor: r.Mch, dec: 2, tol: 0.015,
        formula: "M<sub>ch,Ed</sub> = V<sub>Ed</sub>·a / 4", sustitucion: `${fmt(r.VEd, 2)}·${fmt(d.a, 2)} / 4 = ${fmt(r.Mch, 2)} kNm`, ref: "EN 1993-1-1 Figura 6.11" }),
      ...pasosPandeoBarra(r.cordon, ch.A, ch.Iz, a, fy, "ch", "Cordón entre presillas"),
      num({ titulo: "Cortante plástico de un cordón", simbolo: "V<sub>pl,Rd</sub>", unidad: "kN", valor: r.VplRd, dec: 0,
        formula: "A<sub>v</sub> = 2·(b − t<sub>w</sub> − r)·t<sub>f</sub> ; V<sub>pl,Rd</sub> = A<sub>v</sub>·f<sub>y</sub> / (√3·γ<sub>M0</sub>)",
        sustitucion: `A<sub>v</sub> = 2·(${ch.b} − ${ch.tw} − ${ch.r})·${ch.tf} = ${fmt(r.Av, 0)} mm² → ${fmt(r.VplRd, 0)} kN ; 0,5·V<sub>pl,Rd</sub> = ${fmt(r.VplRd / 2, 0)} > V<sub>Ed</sub>/2 → sin reducción`,
        ref: "EN 1993-1-1 §6.2.10", nota: "El SX017 da 409 kN por un error aritmético; con su propia fórmula sale 204 kN. No cambia la conclusión." }),
      num({ titulo: "Momento resistente del cordón (eje débil)", simbolo: "M<sub>z,Rd</sub>", unidad: "kNm", valor: r.MzRd, dec: 2,
        formula: "M<sub>z,Rd</sub> = W<sub>pl,z</sub>·f<sub>y</sub> / γ<sub>M0</sub>", sustitucion: `${fmt(ch.Wplz / 1e3, 1)}·10³·${fy} = ${fmt(r.MzRd, 2)} kNm`, ref: "EN 1993-1-1 §6.2.5" }),
      num({ titulo: "Coeficiente de interacción", simbolo: "k<sub>zz</sub>", unidad: "", valor: r.kzz, dec: 2, tol: 0.015,
        formula: "k<sub>zz</sub> = C<sub>mz</sub>[1 + (2λ̄<sub>z</sub> − 0,6)·n] ≤ C<sub>mz</sub>(1 + 1,4·n) ; C<sub>mz</sub> = 0,9",
        sustitucion: `n = ${fmt(r.Nch, 1)}/${fmt(r.cordon.NbRd, 0)} = ${fmt(r.n, 3)} → k<sub>zz</sub> = ${fmt(r.kzz, 2)}`, ref: "EN 1993-1-1 Anexo B" }),
      num({ titulo: "Interacción axil + flexión en el cordón", simbolo: "η<sub>ch</sub>", unidad: "", valor: r.interaccion, dec: 2, tol: 0.015,
        formula: "N<sub>ch,Ed</sub>/N<sub>b,Rd</sub> + k<sub>zz</sub>·M<sub>ch,Ed</sub>/M<sub>z,Rd</sub> ≤ 1",
        sustitucion: `${fmt(r.n, 3)} + ${fmt(r.kzz, 2)}·${fmt(r.Mch, 2)}/${fmt(r.MzRd, 2)} = ${fmt(r.interaccion, 2)} → ${ok(r.interaccion <= 1)}`, ref: "EN 1993-1-1 §6.3.3(4)" }),
      num({ titulo: "Presilla: cortante", simbolo: "V<sub>b,Ed</sub>", unidad: "kN", valor: P.Vb, dec: 1, tol: 0.015,
        formula: "V<sub>b,Ed</sub> = V<sub>Ed</sub>·a / h<sub>0</sub> ; V<sub>pl,Rd</sub> = l·t<sub>w</sub>·f<sub>y</sub>/√3",
        sustitucion: `${fmt(r.VEd, 2)}·${fmt(a, 0)}/${fmt(h0, 1)} = ${fmt(P.Vb, 1)} kN ; V<sub>pl,Rd</sub> = ${d.l_pres}·${pr.tw}·${fy}/√3 = ${fmt(P.VplRd, 0)} kN → ${ok(P.Vb <= P.VplRd)}`, ref: "EN 1993-1-1 Figura 6.11" }),
      num({ titulo: "Presilla: momento", simbolo: "M<sub>b,Ed</sub>", unidad: "kNm", valor: P.MEd, dec: 2, tol: 0.015,
        formula: "M<sub>b,Ed</sub> = V<sub>Ed</sub>·a / 2 ; M<sub>pl,Rd</sub> = t<sub>w</sub>·l²/4·f<sub>y</sub>",
        sustitucion: `${fmt(r.VEd, 2)}·${fmt(d.a, 2)}/2 = ${fmt(P.MEd, 2)} kNm ; M<sub>pl,Rd</sub> = ${fmt(P.MplRd, 1)} kNm → ${ok(P.MEd <= P.MplRd)}`,
        nota: "Solo trabaja el alma de la U de la presilla, de longitud l." }),
      num({ titulo: "Tracción en el cordón (otra combinación)", simbolo: "N<sub>t,Rd</sub>", unidad: "kN", valor: r.NtRd, dec: 0,
        formula: "N<sub>t,Rd</sub> = 2·A<sub>ch</sub>·f<sub>y</sub> / γ<sub>M0</sub>", sustitucion: `2·${fmt(ch.A, 0)}·${fy} = ${fmt(r.NtRd, 0)} kN ; N<sub>Ed</sub> = ${d.NtEd} kN → ${ok(d.NtEd <= r.NtRd)}`, ref: "EN 1993-1-1 §6.2.3" }),
    ];
  },
};

TIPOS.barra_celosia = {
  nombre: "Diagonal o montante de celosía (perfil U)",
  campos: [
    { k: "perfil", t: "lista", n: "Perfil", op: UPES },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Longitud entre nudos", u: "m" },
    { k: "kplano", t: "num", n: "Coeficiente de longitud en el plano", u: "" },
    { k: "NEd", t: "num", n: "Compresión de cálculo", u: "kN" },
    { k: "NtEd", t: "num", n: "Tracción de cálculo", u: "kN" },
  ],
  pasos(d) {
    const p = perfilU(d.perfil), m = ec3.acero(d.acero, p.tf), fy = m.fy, L = d.L * 1000;
    const r1 = ec3.pandeoBarra(p.A, p.Iz, d.kplano * L, fy);
    const r2 = ec3.pandeoBarra(p.A, p.Iy, L, fy);
    const Nt = (p.A * fy) / 1000;
    return [
      info({ titulo: "Datos del perfil", simbolo: `A (${d.perfil})`, unidad: "mm²", valor: p.A, dec: 0, formula: "A, I<sub>y</sub>, I<sub>z</sub>",
        sustitucion: `A = ${fmt(p.A / 100, 2)} cm² ; I<sub>y</sub> = ${fmt(p.Iy / 1e4, 1)} cm⁴ ; I<sub>z</sub> = ${fmt(p.Iz / 1e4, 1)} cm⁴ ; f<sub>y</sub> = ${fy} N/mm²` }),
      num({ titulo: "Longitud de pandeo en el plano", simbolo: "L<sub>cr,z</sub>", unidad: "mm", valor: d.kplano * L, dec: 0,
        formula: "L<sub>cr</sub> = 0,9·L (barras del alma, en el plano)", sustitucion: `${d.kplano}·${fmt(L, 0)} = ${fmt(d.kplano * L, 0)} mm`, ref: "EN 1993-1-1 Anexo BB.1.1",
        nota: "En el plano la U flecta según su eje débil, porque el alma de la U queda en el plano de la celosía." }),
      ...pasosPandeoBarra(r1, p.A, p.Iz, d.kplano * L, fy, "z", "En el plano"),
      ...pasosPandeoBarra(r2, p.A, p.Iy, L, fy, "y", "Fuera del plano"),
      num({ titulo: "Aprovechamiento a compresión", simbolo: "N<sub>Ed</sub>/N<sub>b,Rd</sub>", unidad: "", valor: d.NEd / Math.min(r1.NbRd, r2.NbRd), dec: 3, tol: 0.015,
        formula: "N<sub>Ed</sub> / mín(N<sub>b,Rd,z</sub> ; N<sub>b,Rd,y</sub>) ≤ 1",
        sustitucion: `${d.NEd} / ${fmt(Math.min(r1.NbRd, r2.NbRd), 0)} = ${fmt(d.NEd / Math.min(r1.NbRd, r2.NbRd), 3)} → ${d.NEd <= Math.min(r1.NbRd, r2.NbRd) ? "CUMPLE" : "NO CUMPLE"}` }),
      num({ titulo: "Resistencia a tracción", simbolo: "N<sub>t,Rd</sub>", unidad: "kN", valor: Nt, dec: 0,
        formula: "N<sub>t,Rd</sub> = A·f<sub>y</sub> / γ<sub>M0</sub>", sustitucion: `${fmt(p.A, 0)}·${fy} = ${fmt(Nt, 0)} kN ; N<sub>Ed</sub> = ${d.NtEd} kN → ${d.NtEd <= Nt ? "CUMPLE" : "NO CUMPLE"}`, ref: "EN 1993-1-1 §6.2.3" }),
    ];
  },
};

// ---------- Acciones CTE (DB SE-AE) ----------
import * as cte from "./cte.js";

TIPOS.viento_cubierta_cte = {
  nombre: "Viento en cubierta a dos aguas (CTE DB SE-AE, Anejo D)",
  norma: "CTE DB SE-AE",
  campos: [
    { k: "zona", t: "lista", n: "Zona eólica", op: ["A", "B", "C"] },
    { k: "grado", t: "lista", n: "Grado de aspereza", op: ["I", "II", "III", "IV", "V"] },
    { k: "d", t: "num", n: "Luz de la nave d", u: "m" },
    { k: "b", t: "num", n: "Longitud de la nave b", u: "m" },
    { k: "hp", t: "num", n: "Altura de pilares", u: "m" },
    { k: "pendiente", t: "num", n: "Pendiente de la cubierta", u: "%" },
  ],
  pasos(d) {
    const alfa = (Math.atan(d.pendiente / 100) * 180) / Math.PI;
    const r = cte.vientoCubiertaCTE({ d: d.d, b: d.b, hp: d.hp, alfa, zona: d.zona, grado: d.grado });
    const A = cte.ASPEREZA[d.grado];
    const cp = (titulo, sim, zona, area, caso, nota) => {
      const c = cte.cpeCubierta(alfa, zona, area, caso);
      return num({ titulo, simbolo: sim, unidad: "", valor: c.valor, dec: 2, tol: 0.02,
        formula: area < 10 ? "c<sub>pe</sub> = c<sub>pe,1</sub> + (c<sub>pe,10</sub> − c<sub>pe,1</sub>)·log₁₀A, e interpolación lineal en la pendiente" : "A ≥ 10 m² → c<sub>pe,10</sub>; interpolación lineal en la pendiente",
        sustitucion: `A = ${fmt(area, 2)} m² ; ${c.p0}° → ${fmt(c.v0, 2)} ; ${c.p1}° → ${fmt(c.v1, 2)} ; α = ${fmt(alfa, 2)}° → c<sub>pe</sub> = ${fmt(c.valor, 2)}`,
        ref: caso === "longitudinal" ? "DB SE-AE Tabla D.4 b)" : "DB SE-AE Tabla D.4 a)", nota });
    };
    const q = (titulo, sim, c, int, nota) => {
      const n = r.neto(c), v = int === "S" ? n.conSuccionInt : n.conPresionInt, qi = int === "S" ? r.qeiS : r.qeiP;
      return num({ titulo, simbolo: sim, unidad: "kN/m²", valor: v, dec: 2, tol: 0.02,
        formula: "q<sub>e</sub> = q<sub>b</sub>·C<sub>e</sub>·c<sub>pe</sub> − q<sub>b</sub>·C<sub>ei</sub>·c<sub>pi</sub>  (+ = hacia la cubierta)",
        sustitucion: `${fmt(r.qb, 2)}·${fmt(r.ex.Ce, 2)}·(${fmt(c, 2)}) ${qi >= 0 ? "+" : "−"} ${fmt(Math.abs(qi), 2)} = ${fmt(v, 2)} kN/m²`, nota });
    };
    return [
      num({ titulo: "Pendiente de la cubierta", simbolo: "α", unidad: "°", valor: alfa, dec: 2, formula: "α = arctg(pendiente)", sustitucion: `arctg(${fmt(d.pendiente / 100, 2)}) = ${fmt(alfa, 2)}°` }),
      num({ titulo: "Altura de cumbrera", simbolo: "h", unidad: "m", valor: r.h, dec: 2, formula: "h = h<sub>pilar</sub> + (d/2)·tg α", sustitucion: `${d.hp} + ${fmt(d.d / 2, 2)}·${fmt(d.pendiente / 100, 2)} = ${fmt(r.h, 2)} m` }),
      num({ titulo: "Presión dinámica del viento", simbolo: "q<sub>b</sub>", unidad: "kN/m²", valor: r.qb, dec: 2, tol: 0,
        formula: "Zona A: 0,42 ; B: 0,45 ; C: 0,52 kN/m²", sustitucion: `Zona ${d.zona} → q<sub>b</sub> = ${fmt(r.qb, 2)} kN/m²`, ref: "DB SE-AE Anejo D.1" }),
      num({ titulo: "Coeficiente de exposición en cumbrera", simbolo: "C<sub>e</sub>", unidad: "", valor: r.ex.Ce, dec: 2, tol: 0.015,
        formula: "F = k·ln(máx(z, Z)/L) ; C<sub>e</sub> = F·(F + 7k)",
        sustitucion: `Grado ${d.grado}: k = ${A.k}, L = ${A.L}, Z = ${A.Z} ; F = ${A.k}·ln(${fmt(Math.max(r.h, A.Z), 2)}/${A.L}) = ${fmt(r.ex.F, 3)} → C<sub>e</sub> = ${fmt(r.ex.Ce, 3)}`,
        ref: "DB SE-AE Anejo D.2, Tabla D.2", nota: "Con la tabla 3.3 se obtiene prácticamente lo mismo." }),
      num({ titulo: "Viento transversal: parámetro e", simbolo: "e", unidad: "m", valor: r.e1, dec: 2, formula: "e = mín(b ; 2h)", sustitucion: `mín(${d.b} ; 2·${fmt(r.h, 2)}) = ${fmt(r.e1, 2)} m → e/10 = ${fmt(r.e1 / 10, 2)} m ; e/4 = ${fmt(r.e1 / 4, 2)} m`, ref: "DB SE-AE Figura D.4" }),
      num({ titulo: "Área de la zona F (esquina)", simbolo: "A<sub>F</sub>", unidad: "m²", valor: r.AT.F, dec: 2, formula: "A<sub>F</sub> = (e/10)·(e/4)", sustitucion: `${fmt(r.e1 / 10, 2)}·${fmt(r.e1 / 4, 2)} = ${fmt(r.AT.F, 2)} m² (G = ${fmt(r.AT.G, 1)} ; H = I = ${fmt(r.AT.H, 1)} ; J = ${fmt(r.AT.J, 1)} m²)` }),
      cp("V1 (presión exterior), zona G", "c<sub>pe,G</sub> (V1)", "G", r.AT.G, "presion", "Segunda fila de la tabla: el caso de presión en el faldón de barlovento."),
      cp("V1 (presión exterior), zona J", "c<sub>pe,J</sub> (V1)", "J", r.AT.J, "presion"),
      cp("V2 (succión exterior), zona F", "c<sub>pe,F</sub> (V2)", "F", r.AT.F, "succion", "La zona F tiene menos de 10 m²: se interpola con el logaritmo del área."),
      cp("V2 (succión exterior), zona G", "c<sub>pe,G</sub> (V2)", "G", r.AT.G, "succion"),
      cp("V2 (succión exterior), zona J", "c<sub>pe,J</sub> (V2)", "J", r.AT.J, "succion"),
      num({ titulo: "Viento longitudinal: parámetro e", simbolo: "e<sub>90</sub>", unidad: "m", valor: r.e2, dec: 2, formula: "e = mín(b' ; 2h), con b' = luz d (ancho frente al viento)", sustitucion: `mín(${d.d} ; 2·${fmt(r.h, 2)}) = ${fmt(r.e2, 2)} m ; A<sub>F</sub> = ${fmt(r.AL.F, 2)} m² ; A<sub>G</sub> = ${fmt(r.AL.G, 2)} m²` }),
      cp("V3 (longitudinal), zona F", "c<sub>pe,F</sub> (V3)", "F", r.AL.F, "longitudinal"),
      cp("V3 (longitudinal), zona H", "c<sub>pe,H</sub> (V3)", "H", r.AL.H, "longitudinal"),
      num({ titulo: "Coeficiente de exposición de los huecos", simbolo: "C<sub>ei</sub>", unidad: "", valor: r.exi.Ce, dec: 2, tol: 0.015,
        formula: "C<sub>e</sub> a la altura media de los huecos, z = 2/3·h<sub>pilar</sub>", sustitucion: `z = ${fmt(r.zi, 2)} m → F = ${fmt(r.exi.F, 3)} → C<sub>ei</sub> = ${fmt(r.exi.Ce, 2)}` }),
      num({ titulo: "Succión interior (huecos a sotavento)", simbolo: "q<sub>ei,s</sub>", unidad: "kN/m²", valor: r.qeiS, dec: 2, tol: 0.02,
        formula: `c<sub>pi</sub> = ${fmt(r.cpi.succion, 2)} (h/d ≤ 1, todos los huecos en zona de succión) ; q<sub>ei</sub> = −q<sub>b</sub>·C<sub>ei</sub>·c<sub>pi</sub>`,
        sustitucion: `−${fmt(r.qb, 2)}·${fmt(r.exi.Ce, 2)}·(${fmt(r.cpi.succion, 2)}) = +${fmt(r.qeiS, 2)} kN/m² (empuja la cubierta hacia abajo)`, ref: "DB SE-AE Tabla 3.5" }),
      num({ titulo: "Presión interior (huecos a barlovento)", simbolo: "q<sub>ei,p</sub>", unidad: "kN/m²", valor: r.qeiP, dec: 2, tol: 0.02,
        formula: `c<sub>pi</sub> = +${fmt(r.cpi.presion, 2)} ; q<sub>ei</sub> = −q<sub>b</sub>·C<sub>ei</sub>·c<sub>pi</sub>`,
        sustitucion: `−${fmt(r.qb, 2)}·${fmt(r.exi.Ce, 2)}·${fmt(r.cpi.presion, 2)} = ${fmt(r.qeiP, 2)} kN/m² (levanta la cubierta)`, ref: "DB SE-AE Tabla 3.5" }),
      q("Máxima presión: V1, zona G, con succión interior", "q<sub>e,máx</sub>", r.V1.G, "S", "Valor para dimensionar las correas (zonas G, J y H; las esquinas F se refuerzan aparte)."),
      q("Máxima succión: V2, zona G, con presión interior", "q<sub>e,mín</sub>", r.V2.G, "P"),
      q("Succión en la esquina: V3, zona F, con presión interior", "q<sub>e,F</sub>", r.V3.F, "P", "Afecta a menos del 5 % de la cubierta; sirve para las correas y anclajes de las esquinas."),
    ];
  },
};

TIPOS.correa_cte = {
  nombre: "Correa IPE continua: combinaciones CTE y flexión esviada",
  norma: "CTE DB SE-AE y DB SE-A · γ<sub>M0</sub> = 1,05",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil de la correa" },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "l", t: "num", n: "Separación entre pórticos l", u: "m" },
    { k: "vanos", t: "num", n: "Número de vanos de la correa (1, 2, 3 o más)", u: "" },
    { k: "n", t: "num", n: "Tramos entre tirantillas (1 = sin tirantillas)", u: "" },
    { k: "d", t: "num", n: "Luz de la nave", u: "m" },
    { k: "pendiente", t: "num", n: "Pendiente", u: "%" },
    { k: "smax", t: "num", n: "Separación máxima entre correas", u: "m" },
    { k: "g_cub", t: "num", n: "Peso de la cubierta", u: "kN/m²" },
    { k: "g_correa", t: "num", n: "Peso propio de la correa", u: "kN/m" },
    { k: "q_pres", t: "num", n: "Viento: presión máxima", u: "kN/m²" },
    { k: "q_succ", t: "num", n: "Viento: succión máxima (negativa)", u: "kN/m²" },
    { k: "nieve", t: "num", n: "Nieve", u: "kN/m²" },
    { k: "mant", t: "num", n: "Sobrecarga de mantenimiento", u: "kN/m²" },
  ],
  pasos(d) {
    const p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), fyd = m.fy / 1.05;
    const a = Math.atan(d.pendiente / 100), sa = Math.sin(a), ca = Math.cos(a);
    const faldon = d.d / 2 / ca, nv = Math.ceil(faldon / d.smax - 1e-9), s = faldon / nv;
    const G = d.g_cub * s + d.g_correa, V1 = d.q_pres * s, V2 = d.q_succ * s, N = d.nieve * s * ca, M = d.mant * s * ca;
    const Gy = G * sa, Gz = G * ca, Ny = N * sa, Nz = N * ca, My_ = M * sa, Mz_ = M * ca;
    const combos = [
      ["I (V1FN1)", 1.35 * Gy + 0.75 * Ny, 1.35 * Gz + 1.5 * V1 + 0.75 * Nz, Gz + V1 + 0.5 * Nz],
      ["II (V2FN1)", 1.35 * Gy + 0.75 * Ny, 1.35 * Gz + 1.5 * V2 + 0.75 * Nz, Gz + V2 + 0.5 * Nz],
      ["III (N1V1F)", 1.35 * Gy + 1.5 * Ny, 1.35 * Gz + 0.9 * V1 + 1.5 * Nz, Gz + Nz + 0.6 * V1],
      ["IV (N1V2F)", 1.35 * Gy + 1.5 * Ny, 1.35 * Gz + 0.9 * V2 + 1.5 * Nz, Gz + Nz + 0.6 * V2],
      ["V (M)", 1.35 * Gy + 1.5 * My_, 1.35 * Gz + 1.5 * Mz_, Gz + Mz_],
      ["VI (V2FN0)", 0.8 * Gy, 0.8 * Gz + 1.5 * V2, Gz + V2],
    ];
    const pes = combos.reduce((x, c) => (Math.abs(c[2]) > Math.abs(x[2]) ? c : x));
    const els = combos.reduce((x, c) => (Math.abs(c[3]) > Math.abs(x[3]) ? c : x));
    const k = cte.coefCorrea(d.vanos, d.n), k1n = cte.coefCorrea(d.vanos, 1);
    const qz = pes[2], qy = pes[1];
    const MyEd = k.k1 * Math.abs(qz) * d.l ** 2, MzEd = k.k2 * Math.abs(qy) * (d.l / d.n) ** 2, Mz1 = k1n.k2 * Math.abs(qy) * d.l ** 2;
    const Av = p.h * p.tw, Vpl = (Av * fyd) / Math.sqrt(3) / 1000, VEd = k.kv * Math.abs(qz) * d.l;
    const Mply = (p.Wply * fyd) / 1e6, Mplz = (p.Wplz * fyd) / 1e6;
    const eta = MyEd / Mply + MzEd / Mplz, eta1 = MyEd / Mply + Mz1 / Mplz;
    const flecha = (k.k3 * Math.abs(els[3]) * d.l ** 4) / (p.Iy / 1e4);
    const R = k.k4 * Math.abs(qz) * d.l;
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Separación entre correas", simbolo: "s", unidad: "m", valor: s, dec: 2,
        formula: "faldón = (d/2)/cos α ; nº de vanos = ⌈faldón/s<sub>máx</sub>⌉ ; s = faldón / nº", sustitucion: `faldón = ${fmt(d.d / 2, 2)}/cos ${fmt((a * 180) / Math.PI, 2)}° = ${fmt(faldon, 2)} m → ${nv} vanos → s = ${fmt(s, 2)} m` }),
      num({ titulo: "Carga permanente por metro", simbolo: "G", unidad: "kN/m", valor: G, dec: 2, formula: "G = g<sub>cub</sub>·s + peso propio", sustitucion: `${d.g_cub}·${fmt(s, 2)} + ${d.g_correa} = ${fmt(G, 2)} kN/m` }),
      num({ titulo: "Viento de succión por metro", simbolo: "V2", unidad: "kN/m", valor: V2, dec: 2, formula: "V2 = q<sub>e</sub>·s (perpendicular al faldón)", sustitucion: `${d.q_succ}·${fmt(s, 2)} = ${fmt(V2, 2)} kN/m ; presión V1 = ${fmt(V1, 2)} kN/m` }),
      num({ titulo: "Nieve por metro de correa", simbolo: "N1", unidad: "kN/m", valor: N, dec: 2, formula: "N1 = q<sub>n</sub>·s·cos α (la nieve se da por m² en planta)", sustitucion: `${d.nieve}·${fmt(s, 2)}·${fmt(ca, 3)} = ${fmt(N, 2)} kN/m ; mantenimiento M = ${fmt(M, 2)} kN/m`, ref: "DB SE-AE §3.5" }),
      info({ titulo: "Combinaciones ELU (q<sub>z</sub>, perpendicular al faldón)", simbolo: "q<sub>z</sub>", unidad: "kN/m", valor: qz, dec: 2,
        formula: "γ<sub>G</sub> = 1,35 (0,80 si es favorable) ; γ<sub>Q</sub> = 1,50 ; ψ₀ viento = 0,6 ; ψ₀ nieve = 0,5 ; el mantenimiento no se combina",
        sustitucion: combos.map((c) => `${c[0]}: ${fmt(c[2], 2)}`).join(" ; "), ref: "DB SE Tabla 4.1 y 4.2" }),
      num({ titulo: "Carga pésima perpendicular al faldón", simbolo: "q<sub>z,Ed</sub>", unidad: "kN/m", valor: qz, dec: 2, tol: 0.015,
        formula: "La combinación de mayor valor absoluto", sustitucion: `Comb. ${pes[0]}: q<sub>z</sub> = ${fmt(qz, 2)} kN/m ; q<sub>y</sub> = ${fmt(qy, 2)} kN/m`,
        nota: "Con succión gobierna 0,80·G + 1,50·V2: el peso propio ayuda y no se suma nieve." }),
      num({ titulo: "Momento en el plano del alma", simbolo: "M<sub>y,Ed</sub>", unidad: "kNm", valor: MyEd, dec: 2, tol: 0.015,
        formula: "M<sub>y</sub> = k₁·q<sub>z</sub>·l²", sustitucion: `${k.k1}·${fmt(Math.abs(qz), 2)}·${d.l}² = ${fmt(MyEd, 2)} kNm`, ref: "Formulario 09, Anejo 13" }),
      num({ titulo: "Momento en el plano del faldón sin tirantillas", simbolo: "M<sub>z,Ed</sub> (n=1)", unidad: "kNm", valor: Mz1, dec: 2, tol: 0.03,
        formula: "M<sub>z</sub> = k₂·q<sub>y</sub>·l²", sustitucion: `${k1n.k2}·${fmt(Math.abs(qy), 2)}·${d.l}² = ${fmt(Mz1, 2)} kNm` }),
      num({ titulo: "Resistencia plástica a cortante", simbolo: "V<sub>pl,Rd</sub>", unidad: "kN", valor: Vpl, dec: 1,
        formula: "A<sub>v</sub> = h·t<sub>w</sub> ; V<sub>pl,Rd</sub> = A<sub>v</sub>·f<sub>yd</sub>/√3 ; f<sub>yd</sub> = f<sub>y</sub>/1,05",
        sustitucion: `${p.h}·${fmt(p.tw, 1)} = ${fmt(Av, 0)} mm² → ${fmt(Vpl, 1)} kN ; V<sub>Ed</sub> = ${fmt(VEd, 2)} kN < 0,5·V<sub>pl,Rd</sub> → sin interacción`, ref: "DB SE-A §6.2.4" }),
      num({ titulo: "Momento plástico eje fuerte", simbolo: "M<sub>pl,y,Rd</sub>", unidad: "kNm", valor: Mply, dec: 2,
        formula: "M<sub>pl,y</sub> = W<sub>pl,y</sub>·f<sub>yd</sub>", sustitucion: `${fmt(p.Wply / 1e3, 1)}·10³·${m.fy}/1,05 = ${fmt(Mply, 2)} kNm ; M<sub>pl,z</sub> = ${fmt(p.Wplz / 1e3, 1)}·10³·${m.fy}/1,05 = ${fmt(Mplz, 2)} kNm`, ref: "DB SE-A §6.2.6" }),
      num({ titulo: "Flexión esviada sin tirantillas", simbolo: "η<sub>1</sub>", unidad: "", valor: eta1, dec: 2, tol: 0.02,
        formula: "M<sub>y,Ed</sub>/M<sub>pl,y</sub> + M<sub>z,Ed</sub>/M<sub>pl,z</sub> ≤ 1", sustitucion: `${fmt(MyEd / Mply, 2)} + ${fmt(Mz1 / Mplz, 2)} = ${fmt(eta1, 2)} → ${eta1 <= 1 ? "bastaría sin tirantillas" : "sin tirantillas no valdría"}`, ref: "DB SE-A §6.2.8",
        nota: "Es una comparación: la comprobación que cuenta es la del paso siguiente, con las tirantillas." }),
      num({ titulo: `Flexión esviada con ${d.n > 1 ? d.n + " tramos de tirantillas" : "la disposición dada"}`, simbolo: "η", unidad: "", valor: eta, dec: 2, tol: 0.02,
        formula: "M<sub>z</sub> = k₂·q<sub>y</sub>·(l/n)²", sustitucion: `M<sub>z</sub> = ${k.k2}·${fmt(Math.abs(qy), 2)}·(${d.l}/${d.n})² = ${fmt(MzEd, 2)} kNm → ${fmt(MyEd / Mply, 2)} + ${fmt(MzEd / Mplz, 2)} = ${fmt(eta, 2)} → ${ok(eta <= 1)}`,
        nota: "Las tirantillas acortan la luz de la correa en el plano del faldón." }),
      num({ titulo: "Carga característica pésima (ELS)", simbolo: "q<sub>z,k</sub>", unidad: "kN/m", valor: Math.abs(els[3]), dec: 2, tol: 0.015,
        formula: "Combinación característica: G + Q<sub>k,1</sub> + Σψ₀·Q<sub>k,i</sub>", sustitucion: combos.map((c) => `${c[0]}: ${fmt(c[3], 2)}`).join(" ; "), ref: "DB SE §4.3.2" }),
      num({ titulo: "Flecha máxima", simbolo: "δ<sub>máx</sub>", unidad: "cm", valor: flecha, dec: 2, tol: 0.02,
        formula: "δ ≈ k₃·q<sub>z,k</sub>·l⁴ / I<sub>y</sub> (q en kN/m, l en m, I<sub>y</sub> en cm⁴)", sustitucion: `${k.k3}·${fmt(Math.abs(els[3]), 2)}·${d.l}⁴ / ${fmt(p.Iy / 1e4, 0)} = ${fmt(flecha, 2)} cm ; l/300 = ${fmt((d.l * 100) / 300, 2)} cm → ${ok(flecha <= (d.l * 100) / 300 + 0.005)}`,
        nota: "El apunte original escribe I = 541 cm⁴ (IPE 140) pero opera con 318 cm⁴, el del IPE 120." }),
      num({ titulo: "Fuerza de arranque en el anclaje", simbolo: "R", unidad: "kN", valor: R, dec: 2, tol: 0.015,
        formula: "R = k₄·q<sub>z</sub>·l (reacción en el apoyo interior)", sustitucion: `${k.k4}·${fmt(Math.abs(qz), 2)}·${d.l} = ${fmt(R, 2)} kN` }),
    ];
  },
};

TIPOS.viento_pilares_cte = {
  nombre: "Viento en pilares laterales de nave y esfuerzos en la base (CTE)",
  norma: "CTE DB SE-AE y DB SE-A · γ<sub>M0</sub> = 1,05",
  campos: [
    { k: "zona", t: "lista", n: "Zona eólica", op: ["A", "B", "C"] },
    { k: "grado", t: "lista", n: "Grado de aspereza", op: ["I", "II", "III", "IV", "V"] },
    { k: "d", t: "num", n: "Luz de la nave d", u: "m" },
    { k: "b", t: "num", n: "Longitud de la nave b", u: "m" },
    { k: "hp", t: "num", n: "Altura de pilares", u: "m" },
    { k: "pendiente", t: "num", n: "Pendiente de la cubierta", u: "%" },
    { k: "Sp", t: "num", n: "Separación entre pórticos", u: "m" },
    { k: "perfil", t: "perfil", n: "Perfil del pilar" },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "R", t: "num", n: "Reacción vertical de la cercha (mayorada)", u: "kN" },
  ],
  pasos(d) {
    const alfa = (Math.atan(d.pendiente / 100) * 180) / Math.PI;
    const r = cte.vientoPilaresCTE({ d: d.d, b: d.b, hp: d.hp, alfa, zona: d.zona, grado: d.grado, Sp: d.Sp });
    const [c1, c3, c4] = r.combos, P = r.pes;
    const p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), fyd = m.fy / 1.05;
    const MEd = Math.max(Math.abs(P.Mf), Math.abs(P.Md)), VEd = Math.abs(Math.abs(P.Mf) >= Math.abs(P.Md) ? P.Vf : P.Vd);
    const NEd = d.R + 1.35 * (p.masa * 9.81 / 1000) * d.hp;
    const Av = p.A - 2 * p.b * p.tf + (p.tw + 2 * p.r) * p.tf, Vpl = (Av * fyd) / Math.sqrt(3) / 1000;
    const Aw = (p.h - 2 * p.tf - 2 * p.r) * p.tw, Nplw = (Aw * fyd) / 1000;
    const Mpl = (p.Wply * fyd) / 1e6;
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const A = cte.ASPEREZA[d.grado];
    const combo = (c) => `V<sub>pf</sub> = ${fmt(c.Vpf, 2)} ; V<sub>pd</sub> = ${fmt(c.Vpd, 2)} kN/m²`;
    return [
      num({ titulo: "Coeficiente de exposición a la altura del pilar", simbolo: "C<sub>e</sub>", unidad: "", valor: r.ex.Ce, dec: 2, tol: 0.015,
        formula: "F = k·ln(máx(z, Z)/L) ; C<sub>e</sub> = F·(F + 7k), con z = h<sub>pilar</sub>",
        sustitucion: `F = ${A.k}·ln(${fmt(Math.max(d.hp, A.Z), 2)}/${A.L}) = ${fmt(r.ex.F, 3)} → C<sub>e</sub> = ${fmt(r.ex.Ce, 2)}`, ref: "DB SE-AE Anejo D.2" }),
      num({ titulo: "Esbeltez de la nave frente al viento transversal", simbolo: "h/d", unidad: "", valor: r.hd, dec: 2, formula: "h = altura de cumbrera ; d = luz", sustitucion: `${fmt(r.cub.h, 2)} / ${d.d} = ${fmt(r.hd, 2)}` }),
      num({ titulo: "Pilar frontal (barlovento): zona D", simbolo: "c<sub>pe,D</sub>", unidad: "", valor: r.cD, dec: 2, tol: 0.02,
        formula: "A ≥ 10 m² ; interpolación lineal entre h/d ≤ 0,25 (0,7) y h/d = 1 (0,8)", sustitucion: `h/d = ${fmt(r.hd, 2)} → c<sub>pe,D</sub> = ${fmt(r.cD, 2)}`, ref: "DB SE-AE Tabla D.1" }),
      num({ titulo: "Pilar dorsal (sotavento): zona E", simbolo: "c<sub>pe,E</sub>", unidad: "", valor: r.cE, dec: 2, tol: 0.02,
        formula: "Interpolación entre h/d ≤ 0,25 (−0,3) y h/d = 1 (−0,5)", sustitucion: `c<sub>pe,E</sub> = ${fmt(r.cE, 2)}`, ref: "DB SE-AE Tabla D.1" }),
      num({ titulo: "Viento longitudinal (V3): pilares laterales en zona B", simbolo: "c<sub>pe,B</sub>", unidad: "", valor: r.cB, dec: 2, tol: 0.02,
        formula: "Zona B con A ≥ 10 m²", sustitucion: `c<sub>pe,B</sub> = ${fmt(r.cB, 2)}`, ref: "DB SE-AE Tabla D.1",
        nota: "Los pilares de esquina del hastial caen en la zona A, con más succión: se calculan aparte." }),
      num({ titulo: "Combinación 1 (V1, succión interior): pilar frontal", simbolo: "V<sub>pf,1</sub>", unidad: "kN/m²", valor: c1.Vpf, dec: 2, tol: 0.02,
        formula: "V<sub>pf</sub> = q<sub>b</sub>·C<sub>e</sub>·c<sub>pe,D</sub> − q<sub>b</sub>·C<sub>ei</sub>·c<sub>pi</sub>", sustitucion: `${fmt(r.qb, 2)}·${fmt(r.ex.Ce, 2)}·${fmt(r.cD, 2)} + ${fmt(r.iS, 2)} = ${fmt(c1.Vpf, 2)} kN/m² ; dorsal: ${fmt(c1.Vpd, 2)} kN/m²`,
        nota: "Positivo: el viento empuja en su sentido (hacia dentro en el frontal, hacia fuera en el dorsal)." }),
      num({ titulo: "Combinación 3 (V1, presión interior): pilar dorsal", simbolo: "V<sub>pd,3</sub>", unidad: "kN/m²", valor: c3.Vpd, dec: 2, tol: 0.02,
        formula: "V<sub>pd</sub> = q<sub>b</sub>·C<sub>e</sub>·c<sub>pe,E</sub> − q<sub>b</sub>·C<sub>ei</sub>·c<sub>pi</sub>", sustitucion: `${fmt(r.qb, 2)}·${fmt(r.ex.Ce, 2)}·(${fmt(r.cE, 2)}) ${fmt(r.iP, 2)} = ${fmt(c3.Vpd, 2)} kN/m² ; frontal: ${fmt(c3.Vpf, 2)} kN/m²` }),
      num({ titulo: "Combinación 4 (V3, presión interior)", simbolo: "V<sub>p,4</sub>", unidad: "kN/m²", valor: c4.Vpf, dec: 2, tol: 0.02,
        formula: "V = q<sub>b</sub>·C<sub>e</sub>·c<sub>pe,B</sub> − q<sub>b</sub>·C<sub>ei</sub>·c<sub>pi</sub> (igual en ambos pilares)", sustitucion: `${fmt(r.qb, 2)}·${fmt(r.ex.Ce, 2)}·(${fmt(r.cB, 2)}) ${fmt(r.iP, 2)} = ${fmt(c4.Vpf, 2)} kN/m²` }),
      num({ titulo: "Combinación 1: reacción del dintel", simbolo: "X", unidad: "kN", valor: c1.X, dec: 2, tol: 0.02,
        formula: "X = (3·S<sub>p</sub>·h/16)·(V<sub>pf,d</sub> + V<sub>pd,d</sub>), con V<sub>d</sub> = 1,5·V",
        sustitucion: `(3·${d.Sp}·${d.hp}/16)·(${fmt(1.5 * c1.Vpf, 3)} + ${fmt(1.5 * c1.Vpd, 3)}) = ${fmt(c1.X, 2)} kN`, ref: "Pilares empotrados, dintel infinitamente rígido",
        nota: "Pórtico de dos pilares empotrados unidos por la cercha, que obliga a que las cabezas se desplacen igual." }),
      num({ titulo: "Combinación 1: componente horizontal del viento en cubierta", simbolo: "C", unidad: "kN", valor: c1.C, dec: 2, tol: 0.02,
        formula: "C = (V<sub>cf,d</sub> − V<sub>cd,d</sub>)·S<sub>p</sub>·f·sen α ; f = (d/2)/cos α", sustitucion: `(1,5·${fmt(c1.Vcf, 2)} − 1,5·${fmt(c1.Vcd, 2)})·${d.Sp}·${fmt(r.f, 2)}·sen ${fmt(alfa, 2)}° = ${fmt(c1.C, 2)} kN`,
        nota: "V<sub>cf</sub> y V<sub>cd</sub> son las cargas netas en los faldones de barlovento y sotavento (zonas G y J)." }),
      num({ titulo: "Combinación 1: momento en la base del pilar frontal", simbolo: "M<sub>Ed,y</sub>", unidad: "kNm", valor: c1.Mf, dec: 2, tol: 0.02,
        formula: "M = [S<sub>p</sub>·h/16·(5V<sub>pf,d</sub> − 3V<sub>pd,d</sub>) + C/2]·h", sustitucion: `[${d.Sp}·${d.hp}/16·(5·${fmt(1.5 * c1.Vpf, 3)} − 3·${fmt(1.5 * c1.Vpd, 3)}) + ${fmt(c1.C, 2)}/2]·${d.hp} = ${fmt(c1.Mf, 2)} kNm` }),
      num({ titulo: "Combinación 1: cortante en la base del pilar frontal", simbolo: "V<sub>Ed</sub>", unidad: "kN", valor: c1.Vf, dec: 2, tol: 0.02,
        formula: "V = V<sub>pf,d</sub>·S<sub>p</sub>·h + C/2 − X", sustitucion: `${fmt(1.5 * c1.Vpf, 3)}·${d.Sp}·${d.hp} + ${fmt(c1.C / 2, 2)} − ${fmt(c1.X, 2)} = ${fmt(c1.Vf, 2)} kN` }),
      info({ titulo: "Resumen de esfuerzos en la base", simbolo: "M<sub>máx</sub>", unidad: "kNm", valor: MEd, dec: 2,
        formula: "Pilar frontal y dorsal en las tres combinaciones", sustitucion: r.combos.map((c) => `Comb. ${c.n}: M<sub>f</sub> = ${fmt(c.Mf, 1)}, V<sub>f</sub> = ${fmt(c.Vf, 1)} ; M<sub>d</sub> = ${fmt(c.Md, 1)}, V<sub>d</sub> = ${fmt(c.Vd, 1)}`).join("<br>"),
        nota: `Gobierna la combinación ${P.n} (${P.txt}).` }),
      num({ titulo: "Axil en la base", simbolo: "N<sub>Ed</sub>", unidad: "kN", valor: NEd, dec: 2, formula: "N<sub>Ed</sub> = R + 1,35·peso propio", sustitucion: `${d.R} + 1,35·${fmt(p.masa * 9.81 / 1000, 3)}·${d.hp} = ${fmt(NEd, 2)} kN` }),
      num({ titulo: "Cortante plástico del pilar", simbolo: "V<sub>pl,Rd</sub>", unidad: "kN", valor: Vpl, dec: 1,
        formula: "A<sub>v</sub> = A − 2b·t<sub>f</sub> + (t<sub>w</sub> + 2r)·t<sub>f</sub> ; V<sub>pl,Rd</sub> = A<sub>v</sub>·f<sub>yd</sub>/√3", sustitucion: `A<sub>v</sub> = ${fmt(Av, 0)} mm² → ${fmt(Vpl, 1)} kN ; V<sub>Ed</sub> = ${fmt(VEd, 2)} ≤ 0,5·V<sub>pl,Rd</sub> = ${fmt(Vpl / 2, 1)} → ${VEd <= Vpl / 2 ? "sin interacción" : "hay que reducir"}`, ref: "DB SE-A §6.2.8" }),
      num({ titulo: "Resistencia a tracción del alma", simbolo: "N<sub>pl,w</sub>", unidad: "kN", valor: Nplw, dec: 1,
        formula: "N<sub>pl,w</sub> = (h − 2t<sub>f</sub> − 2r)·t<sub>w</sub>·f<sub>yd</sub>", sustitucion: `${fmt(Aw, 0)}·${m.fy}/1,05 = ${fmt(Nplw, 1)} kN ; N<sub>Ed</sub> = ${fmt(NEd, 1)} ${NEd < Nplw / 2 ? "<" : "≥"} 0,5·N<sub>pl,w</sub> → ${NEd < Nplw / 2 ? "se desprecia el axil" : "hay que considerar el axil"}`, ref: "DB SE-A §6.2.8" }),
      num({ titulo: "Aprovechamiento a flexión de la sección", simbolo: "M<sub>Ed</sub>/M<sub>pl,Rd</sub>", unidad: "", valor: MEd / Mpl, dec: 2, tol: 0.02,
        formula: "M<sub>pl,Rd</sub> = W<sub>pl,y</sub>·f<sub>yd</sub>", sustitucion: `M<sub>pl,Rd</sub> = ${fmt(p.Wply / 1e3, 0)}·10³·${m.fy}/1,05 = ${fmt(Mpl, 2)} kNm → ${fmt(MEd, 2)}/${fmt(Mpl, 2)} = ${fmt(MEd / Mpl, 2)} → ${ok(MEd <= Mpl)}`,
        nota: "Falta la comprobación de la barra a pandeo con flexión (L<sub>k,y</sub> = 2h, L<sub>k,z</sub> = 0,7h): puedes hacerla con el ejercicio de pilar a flexocompresión." }),
    ];
  },
};

TIPOS.union_cartela = {
  nombre: "Unión articulada viga-pilar con cartela atornillada",
  campos: [
    { k: "viga", t: "perfil", n: "Viga" },
    { k: "pilar", t: "perfil", n: "Pilar (cartela soldada a su ala)" },
    { k: "acero", t: "acero", n: "Acero de viga, pilar y cartela" },
    { k: "VEd", t: "num", n: "Cortante de cálculo VEd", u: "kN" },
    { k: "hp", t: "num", n: "Altura de la cartela hp", u: "mm" },
    { k: "bp", t: "num", n: "Ancho de la cartela bp", u: "mm" },
    { k: "tp", t: "num", n: "Espesor de la cartela tp", u: "mm" },
    { k: "tornillo", t: "lista", n: "Tornillo", op: ["M12", "M16", "M20", "M22", "M24", "M27", "M30"] },
    { k: "grado", t: "lista", n: "Calidad", op: ["4.6", "5.6", "6.8", "8.8", "10.9"] },
    { k: "n1", t: "num", n: "Número de tornillos (una fila vertical)", u: "" },
    { k: "e1", t: "num", n: "Borde vertical de la cartela e1", u: "mm" },
    { k: "p1", t: "num", n: "Separación entre tornillos p1", u: "mm" },
    { k: "e2", t: "num", n: "Borde horizontal de la cartela e2", u: "mm" },
    { k: "e2b", t: "num", n: "Extremo de la viga al tornillo e2,b", u: "mm" },
    { k: "z", t: "num", n: "Brazo: cara del pilar a los tornillos z", u: "mm" },
    { k: "a", t: "num", n: "Garganta de soldadura a", u: "mm" },
  ],
  pasos(d) {
    const v = perfil(d.viga), m = ec3.acero(d.acero, Math.max(d.tp, v.tf)), t = un.tornillo(d.tornillo, d.grado);
    const r = un.cartelaArticulada(v, t, { tp: d.tp, fu: m.fu }, { n1: d.n1, e1: d.e1, p1: d.p1, e2: d.e2, e2b: d.e2b, z: d.z }, m.fu);
    const cw = un.COEF_SOLDADURA_CARTELA[d.acero] ?? 0.46, amin = cw * d.tp;
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const grupo = (sim, Fv, Fh, V) => `${d.n1} / √[(1/${fmt(Fv, 2)})² + (${fmt(r.beta, 2)}·${d.n1}/${fmt(Fh, 2)})²] = ${fmt(V, 0)} kN`;
    const gob = r.VRd === r.VRd1 ? "tornillos a cortante" : r.VRd === r.VRd2 ? "aplastamiento de la cartela" : "aplastamiento del alma de la viga";
    return [
      num({ titulo: "Garganta mínima de la soldadura", simbolo: "a<sub>mín</sub>", unidad: "mm", valor: amin, dec: 1,
        formula: `a ≥ ${fmt(cw, 2)}·t<sub>p</sub>`, sustitucion: `${fmt(cw, 2)}·${d.tp} = ${fmt(amin, 1)} mm ; a = ${d.a} mm → ${ok(d.a >= amin)}`, ref: "SN017 §15",
        nota: d.acero === "S235" ? "Asegura que la soldadura no rompa antes de que la unión gire." : "Coeficiente contrastado solo para S235: revisa el SN017 para otros aceros." }),
      num({ titulo: "Excentricidad del grupo de tornillos", simbolo: "β", unidad: "", valor: r.beta, dec: 2,
        formula: "Una fila vertical (n₂ = 1): α = 0 ; β = 6z / [n(n+1)p₁]", sustitucion: `6·${d.z} / (${d.n1}·${d.n1 + 1}·${d.p1}) = ${fmt(r.beta, 3)}`, ref: "SN017",
        nota: "El cortante llega a los tornillos con una excentricidad z respecto a la cara del pilar: aparece un momento en el grupo." }),
      num({ titulo: "Resistencia a cortante de un tornillo", simbolo: "F<sub>v,Rd</sub>", unidad: "kN", valor: r.FvRd, dec: 2,
        formula: "F<sub>v,Rd</sub> = α<sub>v</sub>·f<sub>ub</sub>·A<sub>s</sub>/γ<sub>M2</sub>", sustitucion: `${t.av}·${t.fub}·${t.As}/1,25 = ${fmt(r.FvRd, 2)} kN`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Tornillos a cortante", simbolo: "V<sub>Rd,1</sub>", unidad: "kN", valor: r.VRd1, dec: 0,
        formula: "V<sub>Rd,1</sub> = n·F<sub>v,Rd</sub> / √[(1 + αn)² + (βn)²]", sustitucion: `${d.n1}·${fmt(r.FvRd, 2)} / √[1 + (${fmt(r.beta, 2)}·${d.n1})²] = ${fmt(r.VRd1, 0)} kN`, ref: "SN017" }),
      num({ titulo: "Cartela: aplastamiento vertical por tornillo", simbolo: "F<sub>b,Rd,ver</sub>", unidad: "kN", valor: r.FbPv, dec: 1, tol: 0.015,
        formula: "α<sub>b</sub> = mín(e₁/3d₀ ; p₁/3d₀ − ¼ ; f<sub>ub</sub>/f<sub>u</sub> ; 1) ; k₁ = mín(2,8e₂/d₀ − 1,7 ; 2,5)",
        sustitucion: `α<sub>b</sub> = ${fmt(r.cv.ab, 2)} ; k₁ = ${fmt(r.cv.k1, 2)} → ${fmt(r.cv.k1, 2)}·${fmt(r.cv.ab, 2)}·${m.fu}·${t.d}·${d.tp}/1,25 = ${fmt(r.FbPv, 1)} kN`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Cartela: aplastamiento horizontal por tornillo", simbolo: "F<sub>b,Rd,hor</sub>", unidad: "kN", valor: r.FbPh, dec: 1, tol: 0.015,
        formula: "α<sub>b</sub> = mín(e₂/3d₀ ; f<sub>ub</sub>/f<sub>u</sub> ; 1) ; k₁ = mín(2,8e₁/d₀ − 1,7 ; 1,4p₁/d₀ − 1,7 ; 2,5)",
        sustitucion: `α<sub>b</sub> = ${fmt(r.ch.ab, 2)} ; k₁ = ${fmt(r.ch.k1, 2)} → ${fmt(r.FbPh, 1)} kN` }),
      num({ titulo: "Cartela a aplastamiento", simbolo: "V<sub>Rd,2</sub>", unidad: "kN", valor: r.VRd2, dec: 0,
        formula: "V<sub>Rd,2</sub> = n / √[((1 + αn)/F<sub>b,ver</sub>)² + (βn/F<sub>b,hor</sub>)²]", sustitucion: grupo("", r.FbPv, r.FbPh, r.VRd2), ref: "SN017" }),
      num({ titulo: "Alma de la viga: aplastamiento vertical por tornillo", simbolo: "F<sub>b,w,ver</sub>", unidad: "kN", valor: r.FbWv, dec: 1, tol: 0.015,
        formula: "α<sub>b</sub> = mín(p₁/3d₀ − ¼ ; f<sub>ub</sub>/f<sub>u</sub> ; 1) ; k₁ = mín(2,8e<sub>2,b</sub>/d₀ − 1,7 ; 2,5)",
        sustitucion: `α<sub>b</sub> = ${fmt(r.wv.ab, 2)} ; k₁ = ${fmt(r.wv.k1, 2)} → ${fmt(r.wv.k1, 2)}·${fmt(r.wv.ab, 2)}·${m.fu}·${t.d}·${fmt(v.tw, 1)}/1,25 = ${fmt(r.FbWv, 1)} kN`,
        nota: "En el alma de la viga no hay borde vertical cerca: no interviene e₁." }),
      num({ titulo: "Alma de la viga: aplastamiento horizontal por tornillo", simbolo: "F<sub>b,w,hor</sub>", unidad: "kN", valor: r.FbWh, dec: 1, tol: 0.015,
        formula: "α<sub>b</sub> = mín(e<sub>2,b</sub>/3d₀ ; f<sub>ub</sub>/f<sub>u</sub> ; 1) ; k₁ = mín(1,4p₁/d₀ − 1,7 ; 2,5)", sustitucion: `α<sub>b</sub> = ${fmt(r.wh.ab, 2)} ; k₁ = ${fmt(r.wh.k1, 2)} → ${fmt(r.FbWh, 1)} kN` }),
      num({ titulo: "Alma de la viga a aplastamiento", simbolo: "V<sub>Rd,8</sub>", unidad: "kN", valor: r.VRd8, dec: 0, formula: "Igual que V<sub>Rd,2</sub> con el alma de la viga", sustitucion: grupo("", r.FbWv, r.FbWh, r.VRd8), ref: "SN017" }),
      num({ titulo: "Resistencia a cortante de la unión", simbolo: "V<sub>Rd</sub>", unidad: "kN", valor: r.VRd, dec: 0,
        formula: "V<sub>Rd</sub> = mín(V<sub>Rd,1</sub> ; V<sub>Rd,2</sub> ; V<sub>Rd,8</sub>)", sustitucion: `= ${fmt(r.VRd, 0)} kN (gobierna ${gob}) ; V<sub>Ed</sub> = ${d.VEd} kN → ${ok(d.VEd <= r.VRd)}`,
        nota: "El SX013 también calcula cortante en secciones bruta y neta, desgarro y pandeo de la cartela; en este caso ninguno gobierna." }),
      opc({ titulo: "Ductilidad: ¿falla antes el aplastamiento que los tornillos?", simbolo: "Dúctil", valor: r.VRd < r.VRd1 ? "Sí" : "No", opciones: ["Sí", "No"],
        formula: "V<sub>Rd</sub> < V<sub>Rd,1</sub> (tornillos a cortante)", sustitucion: `${fmt(r.VRd, 0)} ${r.VRd < r.VRd1 ? "<" : "≥"} ${fmt(r.VRd1, 0)} kN`, ref: "SN017",
        nota: "El aplastamiento es un fallo dúctil; el corte de un tornillo es frágil." }),
      num({ titulo: "Atado: tornillos a cortante", simbolo: "N<sub>Rd,u,1</sub>", unidad: "kN", valor: r.NRdu1, dec: 0,
        formula: "N = n·α<sub>v</sub>·f<sub>ub</sub>·A<sub>s</sub>/γ<sub>M,u</sub> (γ<sub>M,u</sub> = 1,1)", sustitucion: `${d.n1}·${fmt(r.FvRdu, 1)} = ${fmt(r.NRdu1, 0)} kN`, ref: "SN018" }),
      num({ titulo: "Atado: cartela a aplastamiento", simbolo: "N<sub>Rd,u,2</sub>", unidad: "kN", valor: r.NRdu2, dec: 0, tol: 0.015,
        formula: "N = n·F<sub>b,hor</sub> con γ<sub>M,u</sub> = 1,1", sustitucion: `= ${fmt(r.NRdu2, 0)} kN` }),
      num({ titulo: "Atado: alma de la viga a aplastamiento", simbolo: "N<sub>Rd,u,5</sub>", unidad: "kN", valor: r.NRdu5, dec: 0, tol: 0.015,
        formula: "N = n·F<sub>b,w,hor</sub> con γ<sub>M,u</sub> = 1,1", sustitucion: `= ${fmt(r.NRdu5, 0)} kN → resistencia de atado = ${fmt(r.NRdu, 0)} kN` }),
    ];
  },
};

TIPOS.empalme_pilar = {
  nombre: "Empalme de pilar sin contacto con platabandas atornilladas",
  campos: [
    { k: "superior", t: "perfil", n: "Pilar superior" },
    { k: "inferior", t: "perfil", n: "Pilar inferior" },
    { k: "acero", t: "acero", n: "Acero de pilares y platabandas" },
    { k: "NG", t: "num", n: "Axil de cálculo por cargas permanentes", u: "kN" },
    { k: "NQ", t: "num", n: "Axil de cálculo por cargas variables", u: "kN" },
    { k: "M", t: "num", n: "Momento nominal de cálculo", u: "kNm" },
    { k: "Nu", t: "num", n: "Fuerza de atado", u: "kN" },
    { k: "tornillo", t: "lista", n: "Tornillo", op: ["M16", "M20", "M22", "M24", "M27", "M30"] },
    { k: "grado", t: "lista", n: "Calidad", op: ["5.6", "8.8", "10.9"] },
    { k: "bfp", t: "num", n: "Platabanda de ala: ancho", u: "mm" },
    { k: "tfp", t: "num", n: "Platabanda de ala: espesor", u: "mm" },
    { k: "nfp", t: "num", n: "Tornillos por platabanda de ala y lado", u: "" },
    { k: "e1fp", t: "num", n: "Ala: e1", u: "mm" },
    { k: "p1fp", t: "num", n: "Ala: p1", u: "mm" },
    { k: "p1j", t: "num", n: "Paso a través de la junta p1,j", u: "mm" },
    { k: "e2fp", t: "num", n: "Ala: e2", u: "mm" },
    { k: "p2fp", t: "num", n: "Ala: p2", u: "mm" },
    { k: "tpa", t: "num", n: "Espesor del forro de ala", u: "mm" },
    { k: "bwp", t: "num", n: "Platabanda de alma: ancho", u: "mm" },
    { k: "twp", t: "num", n: "Platabanda de alma: espesor", u: "mm" },
    { k: "nwp", t: "num", n: "Tornillos por platabanda de alma y lado", u: "" },
    { k: "e1wp", t: "num", n: "Alma: e1 de la platabanda", u: "mm" },
    { k: "p1wp", t: "num", n: "Alma: p1", u: "mm" },
    { k: "e2wp", t: "num", n: "Alma: e2", u: "mm" },
    { k: "p2wp", t: "num", n: "Alma: p2", u: "mm" },
    { k: "e1w", t: "num", n: "Extremo del pilar a la 1ª fila del alma", u: "mm" },
  ],
  pasos(d) {
    const s = perfil(d.superior), m = ec3.acero(d.acero, s.tf), t = un.tornillo(d.tornillo, d.grado);
    const fp = { b: d.bfp, t: d.tfp, e1: d.e1fp, p1: d.p1fp, p1j: d.p1j, e2: d.e2fp, p2: d.p2fp, n: d.nfp, filas: d.nfp / 2 };
    const wp = { b: d.bwp, t: d.twp, e1: d.e1wp, p1: d.p1wp, p1j: d.p1j, e2: d.e2wp, p2: d.p2wp, n: d.nwp, filas: d.nwp / 2 };
    const r = un.empalmePilar(s, t, fp, wp, { e1: d.e1w }, d.tpa, { fy: m.fy, fu: m.fu, eps: m.eps }, { NG: d.NG, NQ: d.NQ, M: d.M, Nu: d.Nu });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const pandeo = (pc, b, tt) => pc.compacta ? `p<sub>1,j</sub>/t = ${fmt(d.p1j / tt, 1)} ≤ 9ε → sin pandeo` :
      `p<sub>1,j</sub>/t = ${fmt(d.p1j / tt, 1)} > 9ε = ${fmt(9 * m.eps, 1)} → L<sub>cr</sub> = 0,6·${d.p1j} = ${fmt(pc.Lcr, 0)} mm ; λ̄ = ${fmt(pc.lambda, 3)} ; χ = ${fmt(pc.chi, 3)} (curva c) → ${fmt(pc.chi, 3)}·${b}·${tt}·${m.fy} = ${fmt(pc.NRd, 0)} kN`;
    return [
      num({ titulo: "Compresión máxima en la platabanda del ala", simbolo: "N<sub>Ed,fp,c</sub>", unidad: "kN", valor: r.Nfc, dec: 0, tol: 0.015,
        formula: "N<sub>Ed,fp,c</sub> = M<sub>Ed</sub>/h<sub>uc</sub> + (N<sub>Ed,G</sub> + N<sub>Ed,Q</sub>)·A<sub>f,uc</sub>/A<sub>uc</sub>",
        sustitucion: `${d.M}/${fmt(s.h / 1000, 3)} + ${fmt(r.NEd, 0)}·${fmt(r.Af / 100, 2)}/${fmt(s.A / 100, 2)} = ${fmt(r.Nfc, 0)} kN`, ref: "SN023",
        nota: "El SX018 divide por 260 mm (el ancho) en lugar del canto de 250 mm: da 719 kN." }),
      num({ titulo: "Tracción en la platabanda del ala", simbolo: "N<sub>Ed,fp,t</sub>", unidad: "kN", valor: r.Nft, dec: 0, tol: 0.02,
        formula: "N<sub>Ed,fp,t</sub> = M<sub>Ed</sub>/h<sub>uc</sub> − N<sub>Ed,G</sub>·A<sub>f,uc</sub>/A<sub>uc</sub> (solo permanentes)",
        sustitucion: `${d.M}/${fmt(s.h / 1000, 3)} − ${d.NG}·${fmt(r.Af / 100, 2)}/${fmt(s.A / 100, 2)} = ${fmt(r.Nft, 0)} kN → ${r.Nft < 0 ? "no hay tracción" : "hay que comprobar la tracción"}` }),
      num({ titulo: "Platabanda del ala a compresión", simbolo: "N<sub>Rd,fp,c</sub>", unidad: "kN", valor: r.pfp.NRd, dec: 0, tol: 0.02,
        formula: "Si p<sub>1,j</sub>/t<sub>fp</sub> > 9ε se comprueba a pandeo con L<sub>cr</sub> = 0,6·p<sub>1,j</sub>", sustitucion: pandeo(r.pfp, d.bfp, d.tfp) + ` → ${ok(r.Nfc <= r.pfp.NRd)}`,
        ref: "EN 1993-1-8 Tabla 3.3 nota 2", nota: "El SX018 toma χ = 1,0 y obtiene 1108 kN." }),
      num({ titulo: "Factor por forro grueso", simbolo: "β<sub>p</sub>", unidad: "", valor: r.bp, dec: 2,
        formula: "t<sub>pa</sub> > d/3 → β<sub>p</sub> = 9d/(8d + 3t<sub>pa</sub>) ≤ 1", sustitucion: `9·${t.d}/(8·${t.d} + 3·${d.tpa}) = ${fmt(r.bp, 3)}`, ref: "EN 1993-1-8 §3.6.1(12)" }),
      num({ titulo: "Tornillo del ala a cortante", simbolo: "F<sub>v,Rd,fp</sub>", unidad: "kN", valor: r.FvFp, dec: 1,
        formula: "F<sub>v,Rd</sub> = β<sub>p</sub>·α<sub>v</sub>·f<sub>ub</sub>·A<sub>s</sub>/γ<sub>M2</sub>", sustitucion: `${fmt(r.bp, 3)}·${t.av}·${t.fub}·${t.As}/1,25 = ${fmt(r.FvFp, 1)} kN`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Aplastamiento en la platabanda del ala (tornillo de extremo)", simbolo: "(F<sub>b,Rd</sub>)<sub>mín</sub>", unidad: "kN", valor: r.fpMin, dec: 0, tol: 0.015,
        formula: "k₁·α<sub>b</sub>·f<sub>u</sub>·d·t/γ<sub>M2</sub> ; α<sub>b</sub> = e₁/3d₀ (extremo) o p₁/3d₀ − ¼ (interior)", sustitucion: `k₁ = ${fmt(r.k1fp, 2)} ; α<sub>b</sub> = ${fmt(d.e1fp / (3 * t.d0), 2)} → ${fmt(r.fpMin, 0)} kN ; interiores: ${fmt(r.fpMax, 0)} kN` }),
      num({ titulo: "Grupo de tornillos de la platabanda del ala", simbolo: "V<sub>Rd,fp</sub>", unidad: "kN", valor: r.gFp.V, dec: 0, tol: 0.01,
        formula: "F<sub>v</sub> ≥ F<sub>b,máx</sub> → ΣF<sub>b</sub> ; F<sub>b,mín</sub> ≤ F<sub>v</sub> < F<sub>b,máx</sub> → n·F<sub>b,mín</sub> ; F<sub>v</sub> < F<sub>b,mín</sub> → n·F<sub>v</sub>",
        sustitucion: `Gobierna ${r.gFp.caso} = ${fmt(r.gFp.V, 0)} kN ; N<sub>Ed</sub> = ${fmt(r.Nfc, 0)} → ${ok(r.Nfc <= r.gFp.V)}`, ref: "EN 1993-1-8 §3.7" }),
      num({ titulo: "Axil en una platabanda del alma", simbolo: "N<sub>Ed,wp</sub>", unidad: "kN", valor: r.Nwp, dec: 0,
        formula: "N<sub>Ed,wp</sub> = N<sub>Ed</sub>·A<sub>w,uc</sub> / (2A<sub>uc</sub>)", sustitucion: `${fmt(r.NEd, 0)}·${fmt(r.Aw / 100, 2)}/(2·${fmt(s.A / 100, 2)}) = ${fmt(r.Nwp, 0)} kN` }),
      num({ titulo: "Platabanda del alma a compresión", simbolo: "N<sub>Rd,wp,c</sub>", unidad: "kN", valor: r.pwp.NRd, dec: 0, tol: 0.015,
        formula: "Igual que el ala, con t<sub>wp</sub>", sustitucion: pandeo(r.pwp, d.bwp, d.twp) + ` → ${ok(r.Nwp <= r.pwp.NRd)}` }),
      num({ titulo: "Grupo de tornillos de la platabanda del alma", simbolo: "V<sub>Rd,wp</sub>", unidad: "kN", valor: r.gWp.V, dec: 0, tol: 0.01,
        formula: "F<sub>v,Rd</sub> sin forro (β<sub>p</sub> = 1) frente a F<sub>b,Rd</sub> con t<sub>wp</sub>", sustitucion: `F<sub>v</sub> = ${fmt(r.FvW, 0)} ; F<sub>b</sub> = ${fmt(r.wpMin, 0)} / ${fmt(r.wpMax, 0)} kN (k₁ = ${fmt(r.k1wp, 2)}) → ${r.gWp.caso} = ${fmt(r.gWp.V, 0)} kN → ${ok(r.Nwp <= r.gWp.V)}` }),
      num({ titulo: "Axil que pasa por el alma del pilar", simbolo: "N<sub>Ed,w</sub>", unidad: "kN", valor: r.Nw, dec: 0,
        formula: "N<sub>Ed,w</sub> = N<sub>Ed</sub>·A<sub>w,uc</sub>/A<sub>uc</sub>", sustitucion: `${fmt(r.NEd, 0)}·${fmt(r.Aw / 100, 2)}/${fmt(s.A / 100, 2)} = ${fmt(r.Nw, 0)} kN` }),
      num({ titulo: "Grupo de tornillos en el alma del pilar", simbolo: "V<sub>Rd,w</sub>", unidad: "kN", valor: r.gW.V, dec: 0, tol: 0.01,
        formula: "Aplastamiento con t<sub>w,uc</sub> ; k₁ = mín(1,4p₂/d₀ − 1,7 ; 2,5)", sustitucion: `F<sub>b</sub> = ${fmt(r.wMin, 0)} / ${fmt(r.wMax, 0)} kN ; F<sub>v</sub> = ${fmt(r.FvW, 0)} kN → ${r.gW.caso} = ${fmt(r.gW.V, 0)} kN ; N<sub>Ed,w</sub> = ${fmt(r.Nw, 0)} → ${ok(r.Nw <= r.gW.V)}`,
        ref: "SN023", nota: "Es el modo crítico del ejemplo (aprovechamiento 0,94)." }),
      num({ titulo: "Atado: sección neta de una platabanda de ala", simbolo: "N<sub>net,u</sub>", unidad: "kN", valor: r.Nnet, dec: 0, tol: 0.01,
        formula: "0,9·A<sub>net</sub>·f<sub>u</sub>/γ<sub>M,u</sub> ; A<sub>net</sub> = b·t − 2d₀·t", sustitucion: `A<sub>net</sub> = ${fmt(r.Anet, 0)} mm² → ${fmt(r.Nnet, 0)} kN ; n·F<sub>v,u</sub> = ${fmt(d.nfp * r.FvU, 0)} ; ΣF<sub>b,u</sub> = ${fmt(r.sumFbU, 0)} kN` }),
      num({ titulo: "Resistencia de atado del empalme", simbolo: "N<sub>Rd,u</sub>", unidad: "kN", valor: r.NRdu, dec: 0, tol: 0.01,
        formula: "N<sub>Rd,u</sub> = 2·mín(N<sub>net,u</sub> ; n·F<sub>v,Rd,u</sub> ; ΣF<sub>b,Rd,u</sub>) (solo platabandas de ala)", sustitucion: `2·${fmt(r.NRdufp, 0)} = ${fmt(r.NRdu, 0)} kN ; N<sub>Ed,u</sub> = ${d.Nu} kN → ${ok(d.Nu <= r.NRdu)}`, ref: "SN023" }),
    ];
  },
};

// ---------- Conformados en frío (EN 1993-1-3) ----------
import * as cf from "./conformado.js";

const CAMPOS_C = [
  { k: "h", t: "num", n: "Altura total h", u: "mm" },
  { k: "b1", t: "num", n: "Ancho del ala 1 b₁ (comprimida en flexión)", u: "mm" },
  { k: "b2", t: "num", n: "Ancho del ala 2 b₂", u: "mm" },
  { k: "c", t: "num", n: "Reborde c", u: "mm" },
  { k: "r", t: "num", n: "Radio interior r", u: "mm" },
  { k: "tnom", t: "num", n: "Espesor nominal tnom", u: "mm" },
  { k: "t", t: "num", n: "Espesor del núcleo de acero t", u: "mm" },
  { k: "fyb", t: "num", n: "Límite elástico básico fyb", u: "N/mm²" },
];
const NORMA_CF = "EN 1993-1-3 · γ<sub>M0</sub> = γ<sub>M1</sub> = 1,0";
const ratio = (a, b) => `${fmt(a, 2)}/${fmt(b, 2)} = ${fmt(a / b, 3)}`;

function pasosGeometriaC(d, g) {
  return [
    info({ titulo: "Dimensiones de la línea media: altura del alma", simbolo: "h<sub>p</sub>", unidad: "mm", valor: g.hp, dec: 1,
      sustitucion: `h<sub>p</sub> = ${fmt(g.hp, 1)} ; b<sub>p1</sub> = ${fmt(g.bp1, 1)} ; b<sub>p2</sub> = ${fmt(g.bp2, 1)} ; c<sub>p</sub> = ${fmt(g.cp, 1)}`,
      formula: "h<sub>p</sub> = h − t<sub>nom</sub> ; b<sub>p</sub> = b − t<sub>nom</sub> ; c<sub>p</sub> = c − t<sub>nom</sub>/2", ref: "EN 1993-1-3 §5.1",
      nota: `Esquinas despreciables: r/t = ${fmt(d.r / d.t, 2)} ≤ 5 y r/b<sub>p</sub> = ${fmt(d.r / g.bp2, 2)} ≤ 0,10. Proporciones: b/t = ${fmt(d.b1 / d.t, 1)} ≤ 60 ; c/b = ${fmt(d.c / d.b1, 2)} entre 0,2 y 0,6.` }),
    num({ titulo: "Área bruta", simbolo: "A<sub>br</sub>", unidad: "mm²", valor: g.Abr, dec: 0,
      formula: "A<sub>br</sub> = t(2c<sub>p</sub> + b<sub>p1</sub> + b<sub>p2</sub> + h<sub>p</sub>)", sustitucion: `${d.t}·(2·${fmt(g.cp, 1)} + ${fmt(g.bp1, 1)} + ${fmt(g.bp2, 1)} + ${fmt(g.hp, 1)}) = ${fmt(g.Abr, 1)} mm²` }),
  ];
}

function pasosRigidizador(r, bp, cp, t, eps, i = "") {
  const n = i ? " " + i : "";
  return [
    num({ titulo: `Ala${n}: esbeltez de placa (interna, ψ = 1, k<sub>σ</sub> = 4)`, simbolo: `λ̄<sub>p,b${i}</sub>`, unidad: "", valor: r.lb, dec: 3,
      formula: "λ̄<sub>p</sub> = (b<sub>p</sub>/t) / (28,4·ε·√k<sub>σ</sub>)", sustitucion: `(${fmt(bp, 1)}/${t}) / (28,4·${fmt(eps, 3)}·2) = ${fmt(r.lb, 3)}`, ref: "EN 1993-1-5 §4.4" }),
    num({ titulo: `Ala${n}: factor de reducción`, simbolo: `ρ${i}`, unidad: "", valor: r.rho, dec: 3,
      formula: "ρ = [λ̄<sub>p</sub> − 0,055(3 + ψ)] / λ̄<sub>p</sub>² ≤ 1", sustitucion: `(${fmt(r.lb, 3)} − 0,22)/${fmt(r.lb, 3)}² = ${fmt(r.rho, 3)} → b<sub>e1</sub> = b<sub>e2</sub> = ${fmt(r.be, 1)} mm` }),
    num({ titulo: `Reborde${n}: esbeltez (voladizo, k<sub>σ</sub> = ${fmt(r.ks, 2)})`, simbolo: `λ̄<sub>p,c${i}</sub>`, unidad: "", valor: r.lc, dec: 3,
      formula: "c<sub>p</sub>/b<sub>p</sub> ≤ 0,35 → k<sub>σ</sub> = 0,5 ; si no 0,5 + 0,83·∛(c<sub>p</sub>/b<sub>p</sub> − 0,35)²", sustitucion: `c<sub>p</sub>/b<sub>p</sub> = ${fmt(cp / bp, 3)} → (${fmt(cp, 1)}/${t}) / (28,4·${fmt(eps, 3)}·√${fmt(r.ks, 2)}) = ${fmt(r.lc, 3)}`,
      ref: "EN 1993-1-3 §5.5.3.2(5a)", nota: `ρ = (λ̄ − 0,188)/λ̄² ≤ 1 → ρ = ${fmt(r.rhoc, 3)} ; c<sub>eff</sub> = ${fmt(r.ceff, 1)} mm` }),
    num({ titulo: `Área del rigidizador de borde${n}`, simbolo: `A<sub>s${i}</sub>`, unidad: "mm²", valor: r.As, dec: 1,
      formula: "A<sub>s</sub> = t(b<sub>e2</sub> + c<sub>eff</sub>)", sustitucion: `${t}·(${fmt(r.be, 1)} + ${fmt(r.ceff, 1)}) = ${fmt(r.As, 1)} mm²`, ref: "EN 1993-1-3 §5.5.3.2(6)" }),
    num({ titulo: `Inercia del rigidizador${n}`, simbolo: `I<sub>s${i}</sub>`, unidad: "mm⁴", valor: r.Is, dec: 0, tol: 0.01,
      formula: "Alrededor de su propio centro de gravedad, paralelo al ala", sustitucion: `b<sub>1</sub> (alma–centro del rigidizador) = ${fmt(r.b1, 2)} mm ; I<sub>s</sub> = ${fmt(r.Is, 0)} mm⁴` }),
  ];
}

TIPOS.c_flexion = {
  nombre: "Sección C con reborde conformada en frío a flexión: propiedades eficaces",
  norma: NORMA_CF,
  campos: CAMPOS_C,
  pasos(d) {
    const s = cf.seccionCFlexion(d), { ini, p1 } = s;
    return [
      ...pasosGeometriaC(d, s),
      num({ titulo: "Centro de gravedad bruto desde el ala comprimida", simbolo: "z<sub>b1</sub>", unidad: "mm", valor: s.zb1, dec: 2,
        formula: "z = t[c<sub>p</sub>(h<sub>p</sub> − c<sub>p</sub>/2) + b<sub>p2</sub>h<sub>p</sub> + h<sub>p</sub>²/2 + c<sub>p</sub>²/2] / A<sub>br</sub>", sustitucion: `= ${fmt(s.zb1, 2)} mm` }),
      ...pasosRigidizador(ini, s.bp1, s.cp, d.t, s.eps),
      num({ titulo: "Rigidez del resorte (solo un ala comprimida, k<sub>f</sub> = 0)", simbolo: "K", unidad: "N/mm²", valor: p1.K, dec: 3,
        formula: "K = E t³ / [4(1 − ν²)] · 1/(b₁²h<sub>p</sub> + b₁³ + 0,5b₁b₂h<sub>p</sub>k<sub>f</sub>)", sustitucion: `210000·${d.t}³/3,64 / (${fmt(ini.b1, 2)}²·${fmt(s.hp, 0)} + ${fmt(ini.b1, 2)}³) = ${fmt(p1.K, 3)}`, ref: "EN 1993-1-3 §5.5.3.1(5)" }),
      num({ titulo: "Tensión crítica del rigidizador", simbolo: "σ<sub>cr,s</sub>", unidad: "N/mm²", valor: p1.scr, dec: 1,
        formula: "σ<sub>cr,s</sub> = 2√(K E I<sub>s</sub>) / A<sub>s</sub>", sustitucion: `2√(${fmt(p1.K, 3)}·210000·${fmt(ini.Is, 0)}) / ${fmt(ini.As, 1)} = ${fmt(p1.scr, 1)}`, ref: "EN 1993-1-3 §5.5.3.2(7)" }),
      num({ titulo: "Pandeo distorsional: primer χ<sub>d</sub>", simbolo: "χ<sub>d</sub>", unidad: "", valor: p1.chi, dec: 3,
        formula: "λ̄<sub>d</sub> = √(f<sub>yb</sub>/σ<sub>cr,s</sub>) ; 0,65 < λ̄<sub>d</sub> < 1,38 → χ<sub>d</sub> = 1,47 − 0,723λ̄<sub>d</sub>", sustitucion: `λ̄<sub>d</sub> = √(${d.fyb}/${fmt(p1.scr, 1)}) = ${fmt(p1.ld, 3)} → χ<sub>d</sub> = ${fmt(p1.chi, 3)}`, ref: "EN 1993-1-3 §5.5.3.1(7)" }),
      num({ titulo: "χ<sub>d</sub> tras iterar", simbolo: "χ<sub>d,n</sub>", unidad: "", valor: s.chi, dec: 3, tol: 0.015,
        formula: "Se repite con λ̄<sub>p,red</sub> = λ̄<sub>p</sub>·√χ<sub>d</sub> hasta que χ<sub>d</sub> converge", sustitucion: `${s.iter} iteraciones → χ<sub>d</sub> = ${fmt(s.chi, 3)} ; b<sub>e2</sub> = ${fmt(s.be2, 1)} mm ; t<sub>red</sub> = ${fmt(s.tred, 2)} mm`,
        ref: "EN 1993-1-3 §5.5.3.2(10)", nota: "El SX022 da 0,737 (b<sub>e2</sub> = 35,9); el punto fijo exacto es 0,746. La diferencia en W<sub>eff</sub> es del 0,3 %." }),
      num({ titulo: "Eje neutro (alma bruta) desde el ala comprimida", simbolo: "h<sub>c</sub>", unidad: "mm", valor: s.hc, dec: 1,
        formula: "h<sub>c</sub> = [c<sub>p</sub>(h<sub>p</sub> − c<sub>p</sub>/2) + b<sub>p2</sub>h<sub>p</sub> + h<sub>p</sub>²/2 + c<sub>eff</sub>²χ<sub>d</sub>/2] / [c<sub>p</sub> + b<sub>p2</sub> + h<sub>p</sub> + b<sub>e1</sub> + (b<sub>e2</sub> + c<sub>eff</sub>)χ<sub>d</sub>]", sustitucion: `= ${fmt(s.hc, 1)} mm` }),
      num({ titulo: "Alma: relación de tensiones", simbolo: "ψ", unidad: "", valor: s.psi, dec: 3,
        formula: "ψ = (h<sub>c</sub> − h<sub>p</sub>)/h<sub>c</sub>", sustitucion: `(${fmt(s.hc, 1)} − ${fmt(s.hp, 0)})/${fmt(s.hc, 1)} = ${fmt(s.psi, 3)} → k<sub>σ</sub> = 7,81 − 6,29ψ + 9,78ψ² = ${fmt(s.ksw, 2)}`, ref: "EN 1993-1-5 Tabla 4.1" }),
      num({ titulo: "Alma: factor de reducción", simbolo: "ρ<sub>w</sub>", unidad: "", valor: s.rhow, dec: 3,
        formula: "λ̄<sub>p,h</sub> = (h<sub>p</sub>/t)/(28,4ε√k<sub>σ</sub>) ; ρ = [λ̄ − 0,055(3 + ψ)]/λ̄²", sustitucion: `λ̄ = ${fmt(s.lh, 3)} → ρ = ${fmt(s.rhow, 3)} ; h<sub>eff</sub> = ρh<sub>c</sub> = ${fmt(s.heff, 1)} mm` }),
      info({ titulo: "Partes eficaces del alma: tramo junto al ala traccionada", simbolo: "h₂", unidad: "mm", valor: s.h2, dec: 1,
        sustitucion: `h₁ = 0,4h<sub>eff</sub> = ${fmt(s.h1, 1)} ; h₂ = h<sub>p</sub> − (h<sub>c</sub> − 0,6h<sub>eff</sub>) = ${fmt(s.h2, 1)}`,
        formula: "h<sub>e1</sub> = 0,4h<sub>eff</sub> junto al ala comprimida ; h<sub>e2</sub> = 0,6h<sub>eff</sub> junto al eje neutro", ref: "EN 1993-1-5 Tabla 4.1" }),
      num({ titulo: "Área eficaz", simbolo: "A<sub>eff</sub>", unidad: "mm²", valor: s.Aeff, dec: 1,
        formula: "A<sub>eff</sub> = t[c<sub>p</sub> + b<sub>p2</sub> + h₁ + h₂ + b<sub>e1</sub> + (b<sub>e2</sub> + c<sub>eff</sub>)χ<sub>d</sub>]", sustitucion: `= ${fmt(s.Aeff, 1)} mm²` }),
      num({ titulo: "Eje neutro eficaz desde el ala comprimida", simbolo: "z<sub>c</sub>", unidad: "mm", valor: s.zc, dec: 1,
        formula: "Momentos estáticos de las partes eficaces", sustitucion: `z<sub>c</sub> = ${fmt(s.zc, 1)} ; z<sub>t</sub> = ${fmt(s.zt, 1)} mm` }),
      num({ titulo: "Inercia eficaz", simbolo: "I<sub>eff,y</sub>", unidad: "mm⁴", valor: s.Ieff, dec: 0, tol: 0.01,
        formula: "Steiner de cada parte; b<sub>e2</sub> y c<sub>eff</sub> con t<sub>red</sub> = χ<sub>d</sub>t", sustitucion: `= ${fmt(s.Ieff / 1e6, 3)}·10⁶ mm⁴` }),
      num({ titulo: "Módulo eficaz (ala comprimida)", simbolo: "W<sub>eff,y,c</sub>", unidad: "mm³", valor: s.Wc, dec: 0, tol: 0.01,
        formula: "W = I<sub>eff,y</sub>/z<sub>c</sub>", sustitucion: `${fmt(s.Ieff, 0)}/${fmt(s.zc, 1)} = ${fmt(s.Wc, 0)} ; W<sub>eff,y,t</sub> = ${fmt(s.Wt, 0)} mm³` }),
      num({ titulo: "Momento resistente", simbolo: "M<sub>c,Rd</sub>", unidad: "kNm", valor: s.McRd, dec: 2,
        formula: "M<sub>c,Rd</sub> = W<sub>eff,y,mín</sub>·f<sub>yb</sub>/γ<sub>M0</sub>", sustitucion: `${fmt(s.Weff, 0)}·${d.fyb}/10⁶ = ${fmt(s.McRd, 2)} kNm`, ref: "EN 1993-1-3 §6.1.4" }),
    ];
  },
};

TIPOS.c_compresion = {
  nombre: "Sección C con reborde conformada en frío a compresión: área eficaz",
  norma: NORMA_CF,
  campos: CAMPOS_C,
  pasos(d) {
    const s = cf.seccionCCompresion(d), { p1 } = s;
    return [
      ...pasosGeometriaC(d, s),
      ...pasosRigidizador(s.ini1, s.bp1, s.cp, d.t, s.eps, "1"),
      num({ titulo: "Rigidizador 2 (ala b₂): área", simbolo: "A<sub>s2</sub>", unidad: "mm²", valor: s.ini2.As, dec: 1,
        formula: "Mismo cálculo con b<sub>p2</sub>", sustitucion: `ρ = ${fmt(s.ini2.rho, 3)} ; b<sub>e2</sub> = ${fmt(s.ini2.be, 1)} ; c<sub>eff</sub> = ${fmt(s.ini2.ceff, 1)} → A<sub>s2</sub> = ${fmt(s.ini2.As, 1)} mm² ; I<sub>s2</sub> = ${fmt(s.ini2.Is, 0)} mm⁴` }),
      num({ titulo: "Rigidez del resorte del ala 1 (las dos alas comprimidas)", simbolo: "K₁", unidad: "N/mm²", valor: p1.K1, dec: 3,
        formula: "K₁ = E t³/[4(1 − ν²)] · 1/(b₁²h<sub>p</sub> + b₁³ + 0,5b₁b₂h<sub>p</sub>k<sub>f</sub>) ; k<sub>f</sub> = A<sub>s2</sub>/A<sub>s1</sub>",
        sustitucion: `b₁ = ${fmt(s.ini1.b1, 2)} ; b₂ = ${fmt(s.ini2.b1, 2)} ; k<sub>f</sub> = ${fmt(p1.kf, 3)} → K₁ = ${fmt(p1.K1, 3)} ; K₂ = ${fmt(p1.K2, 3)}`, ref: "EN 1993-1-3 §5.5.3.1(5)" }),
      num({ titulo: "Tensión crítica del rigidizador 1", simbolo: "σ<sub>cr,s1</sub>", unidad: "N/mm²", valor: p1.s1, dec: 1,
        formula: "σ<sub>cr,s</sub> = 2√(K E I<sub>s</sub>)/A<sub>s</sub>", sustitucion: `2√(${fmt(p1.K1, 3)}·210000·${fmt(s.ini1.Is, 0)})/${fmt(s.ini1.As, 1)} = ${fmt(p1.s1, 1)} ; σ<sub>cr,s2</sub> = ${fmt(p1.s2, 1)}` }),
      num({ titulo: "Primer χ<sub>d1</sub>", simbolo: "χ<sub>d1</sub>", unidad: "", valor: p1.chi1, dec: 3,
        formula: "λ̄<sub>d</sub> = √(f<sub>yb</sub>/σ<sub>cr,s</sub>) ; χ<sub>d</sub> = 1,47 − 0,723λ̄<sub>d</sub>", sustitucion: `λ̄<sub>d1</sub> = ${fmt(p1.l1, 3)} → ${fmt(p1.chi1, 3)} ; λ̄<sub>d2</sub> = ${fmt(p1.l2, 3)} → χ<sub>d2</sub> = ${fmt(p1.chi2, 3)}` }),
      num({ titulo: "χ<sub>d1</sub> tras iterar", simbolo: "χ<sub>d1,n</sub>", unidad: "", valor: s.chi1, dec: 3, tol: 0.02,
        formula: "λ̄<sub>p,red</sub> = λ̄<sub>p</sub>√χ<sub>d</sub>, actualizando a la vez los dos rigidizadores", sustitucion: `χ<sub>d1</sub> = ${fmt(s.chi1, 3)} (b<sub>e12</sub> = ${fmt(s.r1.be, 1)}) ; χ<sub>d2</sub> = ${fmt(s.chi2, 3)} (b<sub>e22</sub> = ${fmt(s.r2.be, 1)})`,
        ref: "EN 1993-1-3 §5.5.3.2(10)", nota: "El SX023 da χ<sub>d1</sub> = 0,683 y χ<sub>d2</sub> = 0,744." }),
      num({ titulo: "Alma comprimida: factor de reducción", simbolo: "ρ<sub>w</sub>", unidad: "", valor: s.rhow, dec: 3,
        formula: "ψ = 1, k<sub>σ</sub> = 4 ; ρ = (λ̄ − 0,22)/λ̄²", sustitucion: `λ̄<sub>p,h</sub> = (${fmt(s.hp, 0)}/${d.t})/(28,4·${fmt(s.eps, 3)}·2) = ${fmt(s.lh, 3)} → ρ = ${fmt(s.rhow, 3)} ; h<sub>eff</sub> = ${fmt(s.heff, 1)} mm` }),
      num({ titulo: "Área eficaz", simbolo: "A<sub>eff</sub>", unidad: "mm²", valor: s.Aeff, dec: 1,
        formula: "A<sub>eff</sub> = t[b<sub>e11</sub> + b<sub>e21</sub> + h<sub>eff</sub> + (b<sub>e12</sub> + c<sub>eff1</sub>)χ<sub>d1</sub> + (b<sub>e22</sub> + c<sub>eff2</sub>)χ<sub>d2</sub>]", sustitucion: `= ${fmt(s.Aeff, 1)} mm² (${fmt(100 * s.Aeff / s.Abr, 0)} % de la bruta)` }),
      num({ titulo: "Centro de gravedad eficaz desde el ala 1", simbolo: "z<sub>G1</sub>", unidad: "mm", valor: s.zG1, dec: 1, tol: 0.01,
        formula: "Momentos estáticos de las partes eficaces", sustitucion: `z<sub>G1</sub> = ${fmt(s.zG1, 2)} ; z<sub>G2</sub> = ${fmt(s.zG2, 2)} mm`, nota: "Si no coincide con el bruto, el axil produce un momento adicional ΔM = N·e<sub>N</sub>." }),
      num({ titulo: "Resistencia a compresión de la sección", simbolo: "N<sub>c,Rd</sub>", unidad: "kN", valor: s.NcRd, dec: 1,
        formula: "N<sub>c,Rd</sub> = A<sub>eff</sub>·f<sub>yb</sub>/γ<sub>M0</sub>", sustitucion: `${fmt(s.Aeff, 1)}·${d.fyb}/1000 = ${fmt(s.NcRd, 1)} kN`, ref: "EN 1993-1-3 §6.1.3" }),
    ];
  },
};

TIPOS.montante_compresion = {
  nombre: "Montante de muro de C conformada a compresión (paneles a ambos lados)",
  norma: NORMA_CF,
  campos: [...CAMPOS_C,
    { k: "L", t: "num", n: "Luz del forjado que apoya", u: "m" },
    { k: "s", t: "num", n: "Separación entre montantes", u: "m" },
    { k: "gk", t: "num", n: "Carga permanente del forjado", u: "kN/m²" },
    { k: "qk", t: "num", n: "Sobrecarga del forjado", u: "kN/m²" },
    { k: "Q", t: "num", n: "Carga ELU de plantas superiores y cubierta", u: "kN" },
    { k: "Wz", t: "num", n: "Weff,z,com (del fabricante)", u: "mm³" },
  ],
  pasos(d) {
    const s = cf.seccionCCompresion(d);
    const qG = d.gk * d.s, qQ = d.qk * d.s, NEd = (1.35 * qG + 1.5 * qQ) * d.L + d.Q;
    const NcRd = s.NcRd, MzRd = d.Wz * d.fyb / 1e6, dM = NEd * s.eNz / 1000;
    const u = NEd / NcRd + dM / MzRd;
    return [
      num({ titulo: "Axil de cálculo en el montante", simbolo: "N<sub>Ed</sub>", unidad: "kN", valor: NEd, dec: 2,
        formula: "N<sub>Ed</sub> = (1,35q<sub>G</sub> + 1,5q<sub>Q</sub>)·L + Q", sustitucion: `(1,35·${fmt(qG, 2)} + 1,5·${fmt(qQ, 2)})·${d.L} + ${d.Q} = ${fmt(NEd, 2)} kN`, ref: "EN 1990",
        nota: "El forjado apoya en el montante como viga biapoyada: la reacción es qL/2 por cada lado, qL en total si hay vano a los dos lados, como en el SX024." }),
      num({ titulo: "Área eficaz a compresión", simbolo: "A<sub>eff</sub>", unidad: "mm²", valor: s.Aeff, dec: 0, tol: 0.015,
        formula: "Como en la ficha de la sección C a compresión (SX023)", sustitucion: `A<sub>br</sub> = ${fmt(s.Abr, 0)} → A<sub>eff</sub> = ${fmt(s.Aeff, 1)} mm² (χ<sub>d</sub> = ${fmt(s.chi1, 3)} ; ρ<sub>w</sub> = ${fmt(s.rhow, 3)})`, ref: "EN 1993-1-3 §5.5" }),
      num({ titulo: "Desplazamiento del eje z-z", simbolo: "e<sub>Nz</sub>", unidad: "mm", valor: s.eNz, dec: 2, tol: 0.02,
        formula: "e<sub>Nz</sub> = y<sub>c,eff</sub> − y<sub>c</sub> (distancias desde el alma)", sustitucion: `${fmt(s.ycEff, 2)} − ${fmt(s.yc, 2)} = ${fmt(s.eNz, 2)} mm`,
        nota: "Al perder eficacia el alma, el centro de gravedad se va hacia las alas: el axil queda excéntrico. El SX024 escribe 15,92 − 15,5 pero quiere decir 12,88." }),
      num({ titulo: "Resistencia a compresión", simbolo: "N<sub>c,Rd</sub>", unidad: "kN", valor: NcRd, dec: 1, tol: 0.015,
        formula: "N<sub>c,Rd</sub> = A<sub>eff</sub>·f<sub>yb</sub>/γ<sub>M0</sub>", sustitucion: `${fmt(s.Aeff, 1)}·${d.fyb}/1000 = ${fmt(NcRd, 1)} kN` }),
      num({ titulo: "Momento adicional", simbolo: "ΔM<sub>z,Ed</sub>", unidad: "kNm", valor: dM, dec: 3, tol: 0.02,
        formula: "ΔM<sub>z,Ed</sub> = N<sub>Ed</sub>·e<sub>Nz</sub>", sustitucion: `${fmt(NEd, 2)}·${fmt(s.eNz, 2)}/1000 = ${fmt(dM, 3)} kNm` }),
      num({ titulo: "Interacción en la sección", simbolo: "η", unidad: "", valor: u, dec: 3, tol: 0.02,
        formula: "N<sub>Ed</sub>/N<sub>c,Rd</sub> + (M<sub>z,Ed</sub> + ΔM<sub>z,Ed</sub>)/M<sub>cz,Rd,com</sub> ≤ 1", sustitucion: `${ratio(NEd, NcRd)} + ${fmt(dM, 3)}/(${d.Wz}·${d.fyb}/10⁶) = ${fmt(u, 3)} → ${u <= 1 ? "CUMPLE" : "NO CUMPLE"}`,
        ref: "EN 1993-1-3 §6.1.9", nota: "Los paneles a ambos lados impiden el pandeo por el eje débil y el torsional; el SX024 no comprueba pandeo por el eje fuerte." }),
    ];
  },
};

TIPOS.montante_traccion = {
  nombre: "Montante de C conformada a tracción: límite elástico medio",
  norma: NORMA_CF,
  campos: [
    { k: "Ag", t: "num", n: "Área bruta Ag", u: "mm²" },
    { k: "t", t: "num", n: "Espesor del núcleo t", u: "mm" },
    { k: "fyb", t: "num", n: "Límite elástico básico fyb", u: "N/mm²" },
    { k: "fu", t: "num", n: "Resistencia a tracción fu", u: "N/mm²" },
    { k: "n", t: "num", n: "Pliegues de 90° con r ≤ 5t", u: "" },
    { k: "k", t: "lista", n: "Conformado (k)", op: ["7", "5"] },
    { k: "NEd", t: "num", n: "Tracción de cálculo NEd", u: "kN" },
  ],
  pasos(d) {
    const k = Number(d.k), f = cf.fyMedio({ fyb: d.fyb, fu: d.fu, t: d.t, Ag: d.Ag, k, n: d.n });
    const Nt = f.fya * d.Ag / 1000, NtB = d.fyb * d.Ag / 1000;
    return [
      num({ titulo: "Límite elástico medio por conformado", simbolo: "f<sub>ya</sub>", unidad: "N/mm²", valor: f.fya0, dec: 1,
        formula: "f<sub>ya</sub> = f<sub>yb</sub> + (f<sub>u</sub> − f<sub>yb</sub>)·k·n·t²/A<sub>g</sub>", sustitucion: `${d.fyb} + (${d.fu} − ${d.fyb})·${k}·${d.n}·${d.t}²/${d.Ag} = ${fmt(f.fya0, 1)}`,
        ref: "EN 1993-1-3 §3.2.2", nota: "k = 7 para perfilado en rodillos, 5 para plegadora. El trabajo en frío de las esquinas sube el límite elástico." }),
      num({ titulo: "Tope del límite elástico medio", simbolo: "(f<sub>u</sub> + f<sub>yb</sub>)/2", unidad: "N/mm²", valor: f.tope, dec: 0,
        formula: "f<sub>ya</sub> ≤ (f<sub>u</sub> + f<sub>yb</sub>)/2", sustitucion: `(${d.fu} + ${d.fyb})/2 = ${fmt(f.tope, 0)} → f<sub>ya</sub> = ${fmt(f.fya, 1)}` }),
      num({ titulo: "Resistencia a tracción", simbolo: "N<sub>t,Rd</sub>", unidad: "kN", valor: Nt, dec: 1,
        formula: "N<sub>t,Rd</sub> = f<sub>ya</sub>·A<sub>g</sub>/γ<sub>M0</sub>", sustitucion: `${fmt(f.fya, 1)}·${d.Ag}/1000 = ${fmt(Nt, 1)} kN (con f<sub>yb</sub> serían ${fmt(NtB, 1)} kN)`, ref: "EN 1993-1-3 §6.1.2",
        nota: "Si hay agujeros, también se limita a la resistencia de la sección neta F<sub>n,Rd</sub>." }),
      num({ titulo: "Aprovechamiento", simbolo: "N<sub>Ed</sub>/N<sub>t,Rd</sub>", unidad: "", valor: d.NEd / Nt, dec: 3,
        formula: "N<sub>Ed</sub>/N<sub>t,Rd</sub> ≤ 1", sustitucion: `${ratio(d.NEd, Nt)} → ${d.NEd <= Nt ? "CUMPLE" : "NO CUMPLE"}` }),
    ];
  },
};

TIPOS.vigueta_conformada = {
  nombre: "Vigueta de forjado de C conformada: ELU y flecha con inercia ficticia",
  norma: NORMA_CF,
  campos: [...CAMPOS_C,
    { k: "L", t: "num", n: "Luz de la vigueta", u: "m" },
    { k: "qG", t: "num", n: "Carga permanente (lineal)", u: "kN/m" },
    { k: "qQ", t: "num", n: "Sobrecarga (lineal)", u: "kN/m" },
    { k: "ss", t: "num", n: "Longitud de apoyo ss", u: "mm" },
  ],
  pasos(d) {
    const v = cf.viguetaC(d, { L: d.L, qG: d.qG, qQ: d.qQ, ss: d.ss }), s = v.s;
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Carga de cálculo ELU", simbolo: "q<sub>d</sub>", unidad: "kN/m", valor: v.qd, dec: 2,
        formula: "q<sub>d</sub> = 1,35q<sub>G</sub> + 1,5q<sub>Q</sub>", sustitucion: `1,35·${d.qG} + 1,5·${d.qQ} = ${fmt(v.qd, 3)} kN/m ; M<sub>Ed</sub> = q<sub>d</sub>L²/8 = ${fmt(v.MEd, 2)} kNm`, ref: "EN 1990" }),
      num({ titulo: "Módulo eficaz mínimo", simbolo: "W<sub>eff,y</sub>", unidad: "mm³", valor: s.Weff, dec: 0, tol: 0.01,
        formula: "Del cálculo de la sección eficaz a flexión (ficha SX022)", sustitucion: `W<sub>c</sub> = ${fmt(s.Wc, 0)} ; W<sub>t</sub> = ${fmt(s.Wt, 0)} mm³ (χ<sub>d</sub> = ${fmt(s.chi, 3)})` }),
      num({ titulo: "Flexión", simbolo: "M<sub>Ed</sub>/M<sub>c,Rd</sub>", unidad: "", valor: v.MEd / v.McRd, dec: 3, tol: 0.015,
        formula: "M<sub>c,Rd</sub> = W<sub>eff,y</sub>·f<sub>yb</sub>/γ<sub>M0</sub>", sustitucion: `M<sub>c,Rd</sub> = ${fmt(v.McRd, 2)} kNm → ${ratio(v.MEd, v.McRd)} → ${ok(v.MEd <= v.McRd)}`, ref: "EN 1993-1-3 §6.1.4.1",
        nota: "Las alas están sujetas lateralmente en continuo: no hay pandeo lateral." }),
      num({ titulo: "Esbeltez del alma a cortante", simbolo: "λ̄<sub>w</sub>", unidad: "", valor: v.lw, dec: 3,
        formula: "λ̄<sub>w</sub> = 0,346·(s<sub>w</sub>/t)·√(f<sub>yb</sub>/E)", sustitucion: `0,346·(${fmt(v.hw, 0)}/${d.t})·√(${d.fyb}/210000) = ${fmt(v.lw, 3)}`, ref: "EN 1993-1-3 §6.1.5" }),
      num({ titulo: "Resistencia a cortante con pandeo", simbolo: "V<sub>b,Rd</sub>", unidad: "kN", valor: v.VbRd, dec: 2,
        formula: "λ̄<sub>w</sub> > 0,83 → f<sub>bv</sub> = 0,48f<sub>yb</sub>/λ̄<sub>w</sub> (alma con rigidez en apoyo) ; V<sub>b,Rd</sub> = h<sub>w</sub>t f<sub>bv</sub>/γ<sub>M0</sub>",
        sustitucion: `f<sub>bv</sub> = ${fmt(v.fbv, 1)} → ${fmt(v.hw, 0)}·${d.t}·${fmt(v.fbv, 1)}/1000 = ${fmt(v.VbRd, 2)} kN ; V<sub>pl,Rd</sub> = ${fmt(v.VplRd, 2)} ; V<sub>Ed</sub> = ${fmt(v.VEd, 2)} → ${ok(v.VEd <= v.VcRd)}`, ref: "EN 1993-1-3 Tabla 6.1" }),
      num({ titulo: "Resistencia del alma a carga local en el apoyo", simbolo: "R<sub>w,Rd</sub>", unidad: "kN", valor: v.RwRd, dec: 2,
        formula: "R<sub>w,Rd</sub> = k₁k₂k₃[5,92 − (h<sub>w</sub>/t)/132][1 + 0,01s<sub>s</sub>/t]t²f<sub>yb</sub>/γ<sub>M1</sub>",
        sustitucion: `k₁ = 1,33 − 0,33·${fmt(v.k, 3)} = ${fmt(v.k1, 3)} ; k₂ = 1,15 − 0,15r/t = ${fmt(v.k2, 3)} ; k₃ = 1 → ${fmt(v.RwRd, 2)} kN ; F<sub>Ed</sub> = ${fmt(v.VEd, 2)} → ${ok(v.VEd <= v.RwRd)}`,
        ref: "EN 1993-1-3 §6.1.7.3", nota: "Es la comprobación más ajustada: las almas finas sin rigidizar se abollan bajo las reacciones." }),
      num({ titulo: "Tensión máxima en servicio (sección bruta)", simbolo: "σ<sub>gr</sub>", unidad: "N/mm²", valor: v.sgr, dec: 1,
        formula: "σ<sub>gr</sub> = M<sub>Ed,ser</sub>·z<sub>c,gr</sub>/I<sub>gr</sub> ; q<sub>ser</sub> = q<sub>G</sub> + q<sub>Q</sub>", sustitucion: `M<sub>ser</sub> = ${fmt(v.Mser, 2)} kNm ; I<sub>gr</sub> = ${fmt(v.b.Igr / 1e6, 3)}·10⁶ ; z = ${fmt(v.b.zb1, 2)} → ${fmt(v.sgr, 1)}` }),
      num({ titulo: "Inercia ficticia para la flecha", simbolo: "I<sub>fic</sub>", unidad: "mm⁴", valor: v.Ific, dec: 0, tol: 0.01,
        formula: "I<sub>fic</sub> = I<sub>gr</sub> − (σ<sub>gr</sub>/σ)(I<sub>gr</sub> − I(σ)<sub>eff</sub>) ; del lado de la seguridad σ = f<sub>yb</sub>", sustitucion: `${fmt(v.b.Igr, 0)} − (${fmt(v.sgr, 1)}/${d.fyb})·(${fmt(v.b.Igr, 0)} − ${fmt(s.Ieff, 0)}) = ${fmt(v.Ific, 0)}`, ref: "EN 1993-1-3 §7.1(3)" }),
      num({ titulo: "Flecha", simbolo: "δ", unidad: "mm", valor: v.flecha, dec: 2,
        formula: "δ = 5q<sub>ser</sub>L⁴/(384EI<sub>fic</sub>)", sustitucion: `5·${fmt(v.qser, 2)}·${d.L * 1000}⁴/(384·210000·${fmt(v.Ific, 0)}) = ${fmt(v.flecha, 2)} mm = L/${fmt(v.relacion, 0)}`,
        nota: "Los límites los fija el cliente o el Anejo Nacional (L/250 es habitual en forjados)." }),
    ];
  },
};

TIPOS.union_autorroscante = {
  nombre: "Unión con tornillos autorroscantes entre perfiles conformados",
  norma: "EN 1993-1-3 · γ<sub>M2</sub> = 1,25",
  campos: [
    { k: "d", t: "num", n: "Diámetro del tornillo d", u: "mm" },
    { k: "nf", t: "num", n: "Número de tornillos", u: "" },
    { k: "e1", t: "num", n: "Distancia al extremo e₁", u: "mm" },
    { k: "e2", t: "num", n: "Distancia al borde e₂", u: "mm" },
    { k: "p1", t: "num", n: "Separación p₁", u: "mm" },
    { k: "t", t: "num", n: "Chapa más fina (cabeza) t", u: "mm" },
    { k: "t1", t: "num", n: "Chapa más gruesa t₁", u: "mm" },
    { k: "A1", t: "num", n: "Área bruta del montante", u: "mm²" },
    { k: "nAg", t: "num", n: "Agujeros en la sección neta", u: "" },
    { k: "fu", t: "num", n: "fu de las chapas", u: "N/mm²" },
    { k: "FvRk", t: "num", n: "Fv,Rk del tornillo (catálogo)", u: "kN" },
    { k: "NEd", t: "num", n: "Esfuerzo en la unión NEd", u: "kN" },
  ],
  pasos(d) {
    const Anet = d.A1 - d.nAg * d.d * d.t1;
    const r = cf.tornilloAutorroscante({ d: d.d, t: d.t, t1: d.t1, fu: d.fu, nf: d.nf, Anet, FvRk: d.FvRk });
    const Fv = d.NEd / d.nf, u = Fv / r.FRd;
    const valido = d.e1 >= 3 * d.d && d.p1 >= 3 * d.d && d.e2 >= 1.5 * d.d && d.d >= 3 && d.d <= 8;
    return [
      opc({ titulo: "¿Se pueden aplicar las fórmulas de la Tabla 8.4?", simbolo: "Validez", valor: valido ? "Sí" : "No", opciones: ["Sí", "No"],
        formula: "e₁ ≥ 3d ; p₁ ≥ 3d ; e₂ ≥ 1,5d ; 3 ≤ d ≤ 8 mm", sustitucion: `3d = ${fmt(3 * d.d, 1)} ; 1,5d = ${fmt(1.5 * d.d, 2)} → e₁ = ${d.e1}, p₁ = ${d.p1}, e₂ = ${d.e2}`, ref: "EN 1993-1-3 Tabla 8.4" }),
      num({ titulo: "Cortante por tornillo", simbolo: "F<sub>v,Ed</sub>", unidad: "kN", valor: Fv, dec: 2, formula: "F<sub>v,Ed</sub> = N<sub>Ed</sub>/n<sub>f</sub>", sustitucion: `${d.NEd}/${d.nf} = ${fmt(Fv, 2)} kN` }),
      num({ titulo: "Coeficiente de aplastamiento", simbolo: "α", unidad: "", valor: r.alfa, dec: 3,
        formula: "t₁ = t: α = 3,2√(t/d) ≤ 2,1 ; t₁ ≥ 2,5t (t ≥ 1 mm): α = 2,1 ; intermedio: interpolación lineal",
        sustitucion: `3,2√(${d.t}/${d.d}) = ${fmt(r.a1, 3)} ; t₁/t = ${fmt(d.t1 / d.t, 3)} → α = ${fmt(r.alfa, 3)}` }),
      num({ titulo: "Resistencia a aplastamiento", simbolo: "F<sub>b,Rd</sub>", unidad: "kN", valor: r.FbRd, dec: 2,
        formula: "F<sub>b,Rd</sub> = α·f<sub>u</sub>·d·t/γ<sub>M2</sub>", sustitucion: `${fmt(r.alfa, 3)}·${d.fu}·${d.d}·${d.t}/1,25 = ${fmt(r.FbRd, 2)} kN`,
        nota: "Gobierna la chapa fina que está bajo la cabeza del tornillo." }),
      num({ titulo: "Resistencia de la sección neta", simbolo: "F<sub>n,Rd</sub>", unidad: "kN", valor: r.FnRd, dec: 1,
        formula: "F<sub>n,Rd</sub> = A<sub>net</sub>·f<sub>u</sub>/γ<sub>M2</sub>", sustitucion: `A<sub>net</sub> = ${d.A1} − ${d.nAg}·${d.d}·${d.t1} = ${fmt(Anet, 1)} → ${fmt(r.FnRd, 1)} kN (${fmt(r.FnRd / d.nf, 1)} por tornillo)` }),
      num({ titulo: "Resistencia a cortante del tornillo", simbolo: "F<sub>v,Rd</sub>", unidad: "kN", valor: r.FvRd, dec: 2,
        formula: "F<sub>v,Rd</sub> = F<sub>v,Rk</sub>/γ<sub>M2</sub> (F<sub>v,Rk</sub> del fabricante)", sustitucion: `${d.FvRk}/1,25 = ${fmt(r.FvRd, 2)} kN`,
        nota: "Si se necesita capacidad de deformación: F<sub>v,Rd</sub> ≥ 1,2·F<sub>b,Rd</sub> y ≥ 1,2·F<sub>n,Rd</sub>/n<sub>f</sub>." }),
      num({ titulo: "Aprovechamiento de la unión", simbolo: "η", unidad: "", valor: u, dec: 3,
        formula: "F<sub>v,Ed</sub> / mín(F<sub>b,Rd</sub> ; F<sub>n,Rd</sub>/n<sub>f</sub> ; F<sub>v,Rd</sub>) ≤ 1", sustitucion: `${fmt(Fv, 2)}/${fmt(r.FRd, 2)} = ${fmt(u, 3)} → ${u <= 1 ? "CUMPLE" : "NO CUMPLE"}` }),
    ];
  },
};

TIPOS.montante_flexocompresion = {
  nombre: "Montante de doble C conformada a compresión y flexión (viento)",
  norma: NORMA_CF,
  campos: [
    { k: "A", t: "num", n: "Área bruta A", u: "mm²" },
    { k: "Aeff", t: "num", n: "Área eficaz a compresión Aeff", u: "mm²" },
    { k: "Weff", t: "num", n: "Módulo eficaz mínimo Weff,y", u: "mm³" },
    { k: "Iy", t: "num", n: "Inercia Iy", u: "mm⁴" },
    { k: "Iz", t: "num", n: "Inercia Iz", u: "mm⁴" },
    { k: "Iw", t: "num", n: "Constante de alabeo Iw", u: "mm⁶" },
    { k: "It", t: "num", n: "Módulo de torsión It", u: "mm⁴" },
    { k: "fyb", t: "num", n: "Límite elástico fyb", u: "N/mm²" },
    { k: "H", t: "num", n: "Altura del montante H", u: "m" },
    { k: "L", t: "num", n: "Luz del forjado que apoya", u: "m" },
    { k: "s", t: "num", n: "Separación entre montantes", u: "m" },
    { k: "gk", t: "num", n: "Carga permanente del forjado", u: "kN/m²" },
    { k: "qk", t: "num", n: "Sobrecarga del forjado", u: "kN/m²" },
    { k: "Q", t: "num", n: "Carga ELU de plantas superiores", u: "kN" },
    { k: "wk", t: "num", n: "Presión de viento", u: "kN/m²" },
  ],
  pasos(d) {
    const NEd = (1.35 * d.gk * d.s + 1.5 * d.qk * d.s) * d.L / 2 + d.Q;
    const qw = d.wk * d.s, MEd = 1.5 * qw * d.H ** 2 / 8;
    const r = cf.montanteFlexocompresion(d, { H: d.H, NEd, MEd });
    const ok = (x) => (x <= 1 ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Axil de cálculo (muro exterior: forjado a un solo lado)", simbolo: "N<sub>Ed</sub>", unidad: "kN", valor: NEd, dec: 2,
        formula: "N<sub>Ed</sub> = (1,35q<sub>G</sub> + 1,5q<sub>Q</sub>)·L/2 + Q", sustitucion: `(1,35·${fmt(d.gk * d.s, 2)} + 1,5·${fmt(d.qk * d.s, 2)})·${d.L}/2 + ${d.Q} = ${fmt(NEd, 2)} kN`, ref: "EN 1990" }),
      num({ titulo: "Momento por viento", simbolo: "M<sub>y,Ed</sub>", unidad: "kNm", valor: MEd, dec: 3, tol: 0.02,
        formula: "M<sub>y,Ed</sub> = 1,5·q<sub>w</sub>·H²/8 ; q<sub>w</sub> = w·s", sustitucion: `1,5·${fmt(qw, 4)}·${d.H}²/8 = ${fmt(MEd, 3)} kNm`,
        nota: "El SX027 combina el viento sin la sobrecarga reducida: es una simplificación del ejemplo." }),
      num({ titulo: "Resistencia de la sección", simbolo: "η<sub>sec</sub>", unidad: "", valor: r.seccion, dec: 3,
        formula: "N<sub>Ed</sub>/(A<sub>eff</sub>f<sub>yb</sub>) + M<sub>y,Ed</sub>/(W<sub>eff</sub>f<sub>yb</sub>) ≤ 1 (doble simetría: e<sub>N</sub> = 0)", sustitucion: `${ratio(NEd, r.NRk)} + ${ratio(MEd, r.MRk)} = ${fmt(r.seccion, 3)} → ${ok(r.seccion)}`, ref: "EN 1993-1-3 §6.1.9" }),
      num({ titulo: "Pandeo por flexión, eje y", simbolo: "χ<sub>y</sub>", unidad: "", valor: r.by.chi, dec: 3,
        formula: "λ̄ = (L<sub>cr</sub>/i)·√(A<sub>eff</sub>/A)/λ₁ ; curva a (α = 0,21)", sustitucion: `λ₁ = ${fmt(r.l1, 2)} ; λ̄<sub>y</sub> = (${d.H * 1000}/${fmt(r.iy, 1)})·√(${d.Aeff}/${d.A})/${fmt(r.l1, 2)} = ${fmt(r.ly, 3)} → χ<sub>y</sub> = ${fmt(r.by.chi, 3)}`, ref: "EN 1993-1-3 §6.2.2 y Tabla 6.3" }),
      num({ titulo: "Pandeo por flexión, eje z", simbolo: "χ<sub>z</sub>", unidad: "", valor: r.bz.chi, dec: 3,
        formula: "Igual con i<sub>z</sub> ; curva b (α = 0,34)", sustitucion: `λ̄<sub>z</sub> = ${fmt(r.lz, 3)} ; φ = ${fmt(r.bz.phi, 3)} → χ<sub>z</sub> = ${fmt(r.bz.chi, 3)}` }),
      num({ titulo: "Axil crítico de pandeo por torsión", simbolo: "N<sub>cr,T</sub>", unidad: "kN", valor: r.NcrT, dec: 2,
        formula: "N<sub>cr,T</sub> = (GI<sub>t</sub> + π²EI<sub>w</sub>/l<sub>T</sub>²)/i₀² ; i₀² = i<sub>y</sub>² + i<sub>z</sub>² (centro de esfuerzos cortantes = c.d.g.)", sustitucion: `i₀² = ${fmt(r.i02, 0)} mm² → ${fmt(r.NcrT, 2)} kN`, ref: "EN 1993-1-3 §6.2.3",
        nota: "Sección doblemente simétrica: el pandeo por flexión-torsión coincide con el de torsión." }),
      num({ titulo: "Pandeo por torsión", simbolo: "χ<sub>T</sub>", unidad: "", valor: r.bT.chi, dec: 3,
        formula: "λ̄<sub>T</sub> = √(A<sub>eff</sub>f<sub>yb</sub>/N<sub>cr,T</sub>) ; curva b", sustitucion: `λ̄<sub>T</sub> = ${fmt(r.lT, 3)} → χ<sub>T</sub> = ${fmt(r.bT.chi, 3)}` }),
      num({ titulo: "Momento crítico de pandeo lateral", simbolo: "M<sub>cr</sub>", unidad: "kNm", valor: r.Mcr, dec: 2,
        formula: "M<sub>cr</sub> = C₁·π²EI<sub>z</sub>/L²·√(I<sub>w</sub>/I<sub>z</sub> + L²GI<sub>t</sub>/(π²EI<sub>z</sub>)) ; C₁ = 1,127 (carga uniforme)", sustitucion: `= ${fmt(r.Mcr, 2)} kNm`, ref: "SN003" }),
      num({ titulo: "Pandeo lateral", simbolo: "χ<sub>LT</sub>", unidad: "", valor: r.bLT.chi, dec: 3,
        formula: "λ̄<sub>LT</sub> = √(W<sub>eff</sub>f<sub>yb</sub>/M<sub>cr</sub>) ; curva b", sustitucion: `λ̄<sub>LT</sub> = √(${fmt(r.MRk, 3)}/${fmt(r.Mcr, 2)}) = ${fmt(r.lLT, 3)} → χ<sub>LT</sub> = ${fmt(r.bLT.chi, 3)}` }),
      num({ titulo: "Coeficiente de momento equivalente por pandeo lateral", simbolo: "C<sub>mLT</sub>", unidad: "", valor: r.CmLT, dec: 3,
        formula: "C<sub>mLT</sub> = C<sub>my</sub>²·a<sub>LT</sub>/√[(1 − N<sub>Ed</sub>/N<sub>cr,z</sub>)(1 − N<sub>Ed</sub>/N<sub>cr,T</sub>)] ≥ 1 ; a<sub>LT</sub> = 1 − I<sub>t</sub>/I<sub>y</sub>",
        sustitucion: `N<sub>cr,y</sub> = ${fmt(r.Ncry, 0)} ; N<sub>cr,z</sub> = ${fmt(r.Ncrz, 1)} kN ; ε<sub>y</sub> = ${fmt(r.ey, 3)} ; C<sub>my</sub> = ${fmt(r.Cmy, 3)} → C<sub>mLT</sub> = ${fmt(r.CmLT, 3)}`, ref: "EN 1993-1-1 Anejo A" }),
      num({ titulo: "Factor de interacción", simbolo: "k<sub>yy</sub>", unidad: "", valor: r.kyy, dec: 3,
        formula: "k<sub>yy</sub> = C<sub>my</sub>C<sub>mLT</sub>·μ<sub>y</sub>/(1 − N<sub>Ed</sub>/N<sub>cr,y</sub>) ; μ = (1 − N/N<sub>cr</sub>)/(1 − χN/N<sub>cr</sub>)", sustitucion: `μ<sub>y</sub> = ${fmt(r.muy, 3)} → k<sub>yy</sub> = ${fmt(r.kyy, 3)} ; μ<sub>z</sub> = ${fmt(r.muz, 3)} → k<sub>zy</sub> = ${fmt(r.kzy, 3)}`,
        nota: "Como el SX027, k<sub>zy</sub> se toma sin el factor 0,6√(w<sub>y</sub>/w<sub>z</sub>) del Anejo A, del lado de la seguridad." }),
      num({ titulo: "Interacción en el plano (eje y)", simbolo: "η₁", unidad: "", valor: r.eta1, dec: 3,
        formula: "N<sub>Ed</sub>/(χ<sub>y</sub>N<sub>Rk</sub>) + k<sub>yy</sub>M<sub>y,Ed</sub>/(χ<sub>LT</sub>M<sub>y,Rk</sub>) ≤ 1", sustitucion: `${fmt(NEd / (r.by.chi * r.NRk), 3)} + ${fmt(r.kyy * MEd / (r.bLT.chi * r.MRk), 3)} = ${fmt(r.eta1, 3)} → ${ok(r.eta1)}`, ref: "EN 1993-1-1 §6.3.3" }),
      num({ titulo: "Interacción fuera del plano (eje z)", simbolo: "η₂", unidad: "", valor: r.eta2, dec: 3,
        formula: "N<sub>Ed</sub>/(χ<sub>z</sub>N<sub>Rk</sub>) + k<sub>zy</sub>M<sub>y,Ed</sub>/(χ<sub>LT</sub>M<sub>y,Rk</sub>) ≤ 1", sustitucion: `${fmt(NEd / (r.bz.chi * r.NRk), 3)} + ${fmt(r.kzy * MEd / (r.bLT.chi * r.MRk), 3)} = ${fmt(r.eta2, 3)} → ${ok(r.eta2)}`,
        nota: `El SX027 usa χ<sub>z</sub>. Con mín(χ<sub>z</sub>, χ<sub>T</sub>) = ${fmt(Math.min(r.bz.chi, r.bT.chi), 3)}, como pide EN 1993-1-3 §6.2.3, sale ${fmt(r.eta2T, 3)}: sigue cumpliendo.` }),
    ];
  },
};

TIPOS.nieve_cte = {
  nombre: "Sobrecarga de nieve en la cubierta de una nave (CTE DB SE-AE)",
  norma: "CTE DB SE-AE §3.5 y Anejo E",
  campos: [
    { k: "lugar", t: "lista", n: "Emplazamiento", op: ["Otro (tabla E.2)", ...Object.keys(cte.NIEVE_CAPITALES)] },
    { k: "zona", t: "lista", n: "Zona de clima invernal (si no es capital)", op: ["1", "2", "3", "4", "5", "6", "7"] },
    { k: "altitud", t: "num", n: "Altitud (si no es capital)", u: "m" },
    { k: "pendiente", t: "num", n: "Pendiente de la cubierta", u: "%" },
    { k: "s", t: "num", n: "Separación entre correas (medida en el faldón)", u: "m" },
    { k: "impedimento", t: "bool", n: "Hay impedimento al deslizamiento (petos, canalones altos)" },
  ],
  pasos(d) {
    const cap = cte.NIEVE_CAPITALES[d.lugar];
    const alt = cap ? cap[0] : d.altitud;
    let skPaso, sk;
    if (cap) {
      sk = cap[1];
      skPaso = num({ titulo: `Nieve en terreno horizontal en ${d.lugar}`, simbolo: "s<sub>k</sub>", unidad: "kN/m²", valor: sk, dec: 2,
        formula: "Capitales de provincia: Tabla 3.8", sustitucion: `${d.lugar} (${alt} m) → s<sub>k</sub> = ${fmt(sk, 1)} kN/m²`, ref: "DB SE-AE Tabla 3.8",
        nota: "Si la nave está fuera del casco urbano, a otra altitud, hay que ir a la tabla E.2 con su zona climática." });
    } else {
      const r = cte.nieveTerreno(Number(d.zona), alt);
      sk = r.sk;
      skPaso = num({ titulo: "Nieve en terreno horizontal (zona y altitud)", simbolo: "s<sub>k</sub>", unidad: "kN/m²", valor: sk, dec: 2,
        formula: "Tabla E.2, interpolando linealmente en altitud", sustitucion: isFinite(sk) ? `Zona ${d.zona}: ${r.a0} m → ${fmt(r.s0, 1)} ; ${r.a1} m → ${fmt(r.s1, 1)} ; a ${alt} m → s<sub>k</sub> = ${fmt(sk, 2)} kN/m²` : "Fuera de la tabla: hace falta un estudio específico",
        ref: "DB SE-AE Anejo E", nota: "La zona sale del mapa de la figura E.2." });
    }
    const alfa = Math.atan(d.pendiente / 100) * 180 / Math.PI;
    const mu = cte.muNieve(alfa, d.impedimento);
    const qn = mu * sk, ca = Math.cos(alfa * Math.PI / 180), sa = Math.sin(alfa * Math.PI / 180);
    const q = qn * d.s * ca, psi = cte.psiNieve(alt);
    return [
      skPaso,
      num({ titulo: "Inclinación de la cubierta", simbolo: "α", unidad: "°", valor: alfa, dec: 2,
        formula: "α = arctg(pendiente)", sustitucion: `arctg(${d.pendiente}/100) = ${fmt(alfa, 2)}°` }),
      num({ titulo: "Coeficiente de forma", simbolo: "μ", unidad: "", valor: mu, dec: 2,
        formula: "Sin impedimento: μ = 1 si α ≤ 30°, 0 si α ≥ 60°, lineal entre medias. Con impedimento: μ = 1", sustitucion: d.impedimento ? "Hay impedimento al deslizamiento → μ = 1" : `α = ${fmt(alfa, 1)}° → μ = ${fmt(mu, 2)}`, ref: "DB SE-AE §3.5.3",
        nota: "En cubiertas a dos aguas hay que considerar también la nieve repartida de forma asimétrica (redistribución por viento); en correas no suele ser la pésima." }),
      num({ titulo: "Sobrecarga de nieve en cubierta", simbolo: "q<sub>n</sub>", unidad: "kN/m²", valor: qn, dec: 2,
        formula: "q<sub>n</sub> = μ·s<sub>k</sub> (por m² de proyección horizontal)", sustitucion: `${fmt(mu, 2)}·${fmt(sk, 2)} = ${fmt(qn, 2)} kN/m²`, ref: "DB SE-AE §3.5.1" }),
      num({ titulo: "Carga de nieve sobre una correa", simbolo: "q<sub>N</sub>", unidad: "kN/m", valor: q, dec: 2,
        formula: "q<sub>N</sub> = q<sub>n</sub>·s·cos α (s medida en el faldón; la nieve va por proyección horizontal)", sustitucion: `${fmt(qn, 2)}·${d.s}·${fmt(ca, 4)} = ${fmt(q, 3)} kN/m`,
        nota: "Así lo hace EA_Correas_2008 para Albacete: 0,6·1,53·cos α = 0,90 kN/m." }),
      num({ titulo: "Componente perpendicular al faldón", simbolo: "q<sub>N,z</sub>", unidad: "kN/m", valor: q * ca, dec: 3,
        formula: "q<sub>z</sub> = q<sub>N</sub>·cos α (flexión alrededor del eje fuerte de la correa)", sustitucion: `${fmt(q, 3)}·${fmt(ca, 4)} = ${fmt(q * ca, 3)} kN/m ; q<sub>y</sub> = q<sub>N</sub>·sen α = ${fmt(q * sa, 3)} kN/m` }),
      num({ titulo: "Coeficiente de simultaneidad de la nieve", simbolo: "ψ<sub>0</sub>", unidad: "", valor: psi.psi0, dec: 1,
        formula: "Altitud ≤ 1000 m: ψ₀ = 0,5 ; ψ₁ = 0,2 ; ψ₂ = 0. Altitud > 1000 m: ψ₀ = 0,7 ; ψ₁ = 0,5 ; ψ₂ = 0,2", sustitucion: `${alt} m → ψ₀ = ${psi.psi0} ; ψ₁ = ${psi.psi1} ; ψ₂ = ${psi.psi2}`, ref: "DB SE Tabla 4.2",
        nota: "La nieve como acción acompañante del viento entra con ψ₀; en succión, la combinación pésima suele ser sin nieve." }),
    ];
  },
};

TIPOS.pilar_esquina_sea = {
  nombre: "Pilar de esquina o de hastial con viento: flexocompresión esviada (DB SE-A)",
  norma: "CTE DB SE-A §6.3.4.2 · f<sub>yd</sub> = f<sub>y</sub>/1,05",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil del pilar" },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "H", t: "num", n: "Altura del pilar (empotrado en base, articulado en cabeza)", u: "m" },
    { k: "Llt", t: "num", n: "Longitud entre apoyos laterales del ala (pandeo lateral)", u: "m" },
    { k: "wy", t: "num", n: "Presión neta de viento que flecta según y (valor absoluto)", u: "kN/m²" },
    { k: "by", t: "num", n: "Ancho tributario para wy", u: "m" },
    { k: "wz", t: "num", n: "Presión neta de viento que flecta según z (0 si no hay)", u: "kN/m²" },
    { k: "bz", t: "num", n: "Ancho tributario para wz", u: "m" },
    { k: "NEd", t: "num", n: "Axil de cálculo NEd", u: "kN" },
    { k: "C1", t: "num", n: "Coeficiente de momento C1", u: "" },
  ],
  pasos(d) {
    const p = perfil(d.perfil);
    const qy = 1.5 * d.wy * d.by, qz = 1.5 * d.wz * d.bz;
    const r = cte.pilarEsquinaSEA(p, { grado: d.acero, H: d.H, Llt: d.Llt, qy, qz, NEd: d.NEd, C1: d.C1 });
    const ok = (x) => (x <= 1 ? "CUMPLE" : "NO CUMPLE");
    const pasos = [
      num({ titulo: "Carga de viento de cálculo en el plano del alma", simbolo: "q<sub>y,d</sub>", unidad: "kN/m", valor: qy, dec: 2,
        formula: "q = γ<sub>Q</sub>·w·b = 1,5·w·b", sustitucion: `1,5·${d.wy}·${d.by} = ${fmt(qy, 2)} kN/m${qz ? ` ; q<sub>z,d</sub> = 1,5·${d.wz}·${d.bz} = ${fmt(qz, 2)} kN/m` : ""}`, ref: "DB SE Tabla 4.1",
        nota: "Las presiones netas (exterior menos interior) por zona y altura están tabuladas en VientoPilares (UCLM). En la esquina se suman las dos caras, que es lo que hace la hoja CTE_Pilares_de_esquina2009: es del lado de la seguridad." }),
      num({ titulo: "Momento en el empotramiento", simbolo: "M<sub>y,Ed</sub>", unidad: "kNm", valor: r.My, dec: 2,
        formula: "Empotrado-articulado con carga uniforme: M<sub>base</sub> = qH²/8 ; M<sup>+</sup> = 9qH²/128 ; V = 5qH/8", sustitucion: `${fmt(qy, 2)}·${d.H}²/8 = ${fmt(r.My, 2)} kNm ; M<sup>+</sup> = ${fmt(r.MyS, 2)} ; V = ${fmt(r.Vy, 2)} kN${qz ? ` ; M<sub>z,Ed</sub> = ${fmt(r.Mz, 2)} kNm` : ""}` }),
      num({ titulo: "Resistencia de cálculo del acero", simbolo: "f<sub>yd</sub>", unidad: "N/mm²", valor: r.fyd, dec: 1,
        formula: "f<sub>yd</sub> = f<sub>y</sub>/γ<sub>M</sub> ; f<sub>y</sub> según espesor (Tabla 4.1)", sustitucion: `t<sub>f</sub> = ${p.tf} mm → f<sub>y</sub> = ${r.fy} → ${r.fy}/1,05 = ${fmt(r.fyd, 1)} N/mm²`, ref: "DB SE-A Tabla 4.1 y §2.3.3" }),
      num({ titulo: "Pandeo en el plano del alma", simbolo: "χ<sub>y</sub>", unidad: "", valor: r.by.chi, dec: 3,
        formula: `L<sub>k</sub> = 0,7·H ; λ̄ = √(A f<sub>y</sub>/N<sub>cr</sub>) ; curva ${r.ay === 0.21 ? "a" : "b"}`, sustitucion: `L<sub>k</sub> = ${fmt(r.Lk / 1000, 2)} m ; N<sub>cr,y</sub> = ${fmt(r.Ncry, 0)} kN ; λ̄<sub>y</sub> = ${fmt(r.ly, 3)} → χ<sub>y</sub> = ${fmt(r.by.chi, 3)}`, ref: "DB SE-A §6.3.2" }),
      num({ titulo: "Pandeo fuera del plano", simbolo: "χ<sub>z</sub>", unidad: "", valor: r.bz.chi, dec: 3,
        formula: `Curva ${r.az === 0.34 ? "b" : "c"}`, sustitucion: `N<sub>cr,z</sub> = ${fmt(r.Ncrz, 0)} kN ; λ̄<sub>z</sub> = ${fmt(r.lz, 3)} → χ<sub>z</sub> = ${fmt(r.bz.chi, 3)}`,
        nota: "Si las correas de fachada arriostran el pilar, la longitud de pandeo en z es menor." }),
      num({ titulo: "Momento crítico de pandeo lateral", simbolo: "M<sub>cr</sub>", unidad: "kNm", valor: r.Mcr, dec: 1, tol: 0.02,
        formula: "M<sub>cr</sub> = √(M<sub>LTv</sub>² + M<sub>LTw</sub>²) ; M<sub>LTv</sub> = C₁(π/L)√(GI<sub>t</sub>EI<sub>z</sub>) ; M<sub>LTw</sub> = W<sub>el,y</sub>·C₁·π²E·i<sub>f,z</sub>²/L²",
        sustitucion: `i<sub>f,z</sub> = ${fmt(r.ifz, 1)} mm (ala comprimida + ⅓ del alma) ; M<sub>LTv</sub> = ${fmt(r.MLTv, 1)} ; M<sub>LTw</sub> = ${fmt(r.MLTw, 1)} → ${fmt(r.Mcr, 1)} kNm`, ref: "DB SE-A §6.3.3.2" }),
      num({ titulo: "Pandeo lateral", simbolo: "χ<sub>LT</sub>", unidad: "", valor: r.bLT.chi, dec: 3,
        formula: `λ̄<sub>LT</sub> = √(W<sub>pl,y</sub>f<sub>y</sub>/M<sub>cr</sub>) ; curva ${r.alt === 0.21 ? "a" : "b"}`, sustitucion: `λ̄<sub>LT</sub> = ${fmt(r.lLT, 3)} → χ<sub>LT</sub> = ${fmt(r.bLT.chi, 3)}` }),
      num({ titulo: "Coeficiente de momento equivalente", simbolo: "c<sub>m,y</sub>", unidad: "", valor: r.cmy, dec: 2,
        formula: "c<sub>m</sub> = 0,1 − 0,8·M<sub>s</sub>/M<sub>h</sub> ≥ 0,4 (M<sub>h</sub> en el empotramiento, signo contrario)", sustitucion: `0,1 − 0,8·${fmt(r.MyS, 2)}/(−${fmt(r.My, 2)}) = ${fmt(r.cmy, 2)}`, ref: "DB SE-A Tabla 6.14" }),
      num({ titulo: "Factores de interacción", simbolo: "k<sub>y</sub>", unidad: "", valor: r.ky, dec: 3,
        formula: "k<sub>y</sub> = 1 + (λ̄<sub>y</sub> − 0,2)·N/(χ<sub>y</sub>N<sub>pl,d</sub>) ; k<sub>z</sub> = 1 + (2λ̄<sub>z</sub> − 0,6)·N/(χ<sub>z</sub>N<sub>pl,d</sub>) ; k<sub>y,LT</sub> = 1 − 0,1λ̄<sub>z</sub>/(c<sub>m,LT</sub> − 0,25)·N/(χ<sub>z</sub>N<sub>pl,d</sub>)",
        sustitucion: `k<sub>y</sub> = ${fmt(r.ky, 3)} ; k<sub>z</sub> = ${fmt(r.kz, 3)} ; k<sub>y,LT</sub> = ${fmt(r.kyLT, 3)}`, ref: "DB SE-A Tabla 6.13 (clases 1 y 2)" }),
      num({ titulo: "Interacción con pandeo en el plano", simbolo: "η₁", unidad: "", valor: r.eta1, dec: 3,
        formula: "N/(χ<sub>y</sub>A f<sub>yd</sub>) + k<sub>y</sub>c<sub>m,y</sub>M<sub>y</sub>/(χ<sub>LT</sub>W<sub>pl,y</sub>f<sub>yd</sub>) + 0,6·k<sub>z</sub>c<sub>m,z</sub>M<sub>z</sub>/(W<sub>pl,z</sub>f<sub>yd</sub>) ≤ 1",
        sustitucion: `${r.t1.map((x) => fmt(x, 3)).join(" + ")} = ${fmt(r.eta1, 3)} → ${ok(r.eta1)}`, ref: "DB SE-A (6.51)" }),
      num({ titulo: "Interacción con pandeo fuera del plano", simbolo: "η₂", unidad: "", valor: r.eta2, dec: 3,
        formula: "N/(χ<sub>z</sub>A f<sub>yd</sub>) + k<sub>y,LT</sub>M<sub>y</sub>/(χ<sub>LT</sub>W<sub>pl,y</sub>f<sub>yd</sub>) + k<sub>z</sub>c<sub>m,z</sub>M<sub>z</sub>/(W<sub>pl,z</sub>f<sub>yd</sub>) ≤ 1",
        sustitucion: `${r.t2.map((x) => fmt(x, 3)).join(" + ")} = ${fmt(r.eta2, 3)} → ${ok(r.eta2)}`, ref: "DB SE-A (6.52)",
        nota: "Suele gobernar esta, por el pandeo fuera del plano y el pandeo lateral." }),
    ];
    return pasos;
  },
};

// ---------- Vigas mixtas (EN 1994-1-1) ----------
import * as mx from "./mixta.js";
const HORMIGONES = { "C20/25": [20, 30000], "C25/30": [25, 31000], "C30/37": [30, 33000], "C35/45": [35, 34000] };

TIPOS.viga_mixta = {
  nombre: "Viga mixta biapoyada con chapa grecada y conectores (EN 1994-1-1)",
  norma: "EN 1994-1-1 · γ<sub>M0</sub> = 1,0 · γ<sub>V</sub> = 1,25 · γ<sub>C</sub> = 1,5",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil de acero" },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "hormigon", t: "lista", n: "Hormigón", op: Object.keys(HORMIGONES) },
    { k: "L", t: "num", n: "Luz (apuntalada al hormigonar)", u: "m" },
    { k: "s", t: "num", n: "Separación entre vigas", u: "m" },
    { k: "h", t: "num", n: "Canto total de la losa h", u: "mm" },
    { k: "hp", t: "num", n: "Canto de la chapa grecada hp", u: "mm" },
    { k: "b1", t: "num", n: "Ancho del nervio abajo b1", u: "mm" },
    { k: "b2", t: "num", n: "Ancho del nervio arriba b2", u: "mm" },
    { k: "e", t: "num", n: "Separación entre nervios e", u: "mm" },
    { k: "gk", t: "num", n: "Tabiquería y acabados", u: "kN/m²" },
    { k: "qk", t: "num", n: "Sobrecarga de uso", u: "kN/m²" },
    { k: "dc", t: "num", n: "Diámetro del conector d", u: "mm" },
    { k: "hsc", t: "num", n: "Altura del conector hsc", u: "mm" },
    { k: "fusc", t: "num", n: "fu del conector", u: "N/mm²" },
    { k: "ktmax", t: "lista", n: "kt,máx (1 conector por nervio)", op: ["0.75", "0.85"] },
    { k: "sf", t: "num", n: "Separación de la armadura transversal", u: "mm" },
  ],
  pasos(d) {
    const p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), [fck, Ecm] = HORMIGONES[d.hormigon];
    const r = mx.vigaMixta(p, { ...d, fy: m.fy, fck, Ecm, ktmax: Number(d.ktmax) });
    const c = r.c, ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const cl = pasosClasificacion(p, m);
    return [
      num({ titulo: "Peso de la losa sobre chapa grecada", simbolo: "g<sub>losa</sub>", unidad: "kN/m", valor: r.losa, dec: 2,
        formula: "g = ρ·s·[h − (b₁ + b₂)/2 · h<sub>p</sub>/e]", sustitucion: `25·${d.s}·[${d.h} − ${fmt((d.b1 + d.b2) / 2, 1)}·${d.hp}/${d.e}]/1000 = ${fmt(r.losa, 2)} kN/m`,
        nota: "El SX014 redondea a 5 nervios por metro y obtiene 7,2 kN/m." }),
      num({ titulo: "Momento de cálculo", simbolo: "M<sub>Ed</sub>", unidad: "kNm", valor: r.MEd, dec: 1,
        formula: "G = peso propio + losa + tabiquería ; q<sub>d</sub> = 1,35G + 1,5Q ; M = q<sub>d</sub>L²/8", sustitucion: `G = ${fmt(r.G, 2)} ; Q = ${fmt(r.Q, 2)} kN/m → q<sub>d</sub> = ${fmt(r.qd, 2)} → M<sub>Ed</sub> = ${fmt(r.MEd, 1)} kNm ; V<sub>Ed</sub> = ${fmt(r.VEd, 1)} kN`, ref: "EN 1990" }),
      ...cl.pasos.slice(-1),
      num({ titulo: "Ancho eficaz de la losa en el centro", simbolo: "b<sub>eff</sub>", unidad: "m", valor: r.beff, dec: 3,
        formula: "b<sub>eff</sub> = b₀ + Σb<sub>ei</sub> ; b<sub>ei</sub> = L<sub>e</sub>/8 ≤ s/2", sustitucion: `2·mín(${d.L}/8 ; ${d.s}/2) = ${fmt(r.beff, 3)} m ; en apoyos β = ${fmt(r.beta, 2)} → ${fmt(r.beff0, 3)} m`, ref: "EN 1994-1-1 §5.4.1.2" }),
      num({ titulo: "Reducción del conector por la chapa", simbolo: "k<sub>t</sub>", unidad: "", valor: c.kt, dec: 3,
        formula: "k<sub>t</sub> = (0,7/√n<sub>r</sub>)·(b₀/h<sub>p</sub>)·(h<sub>sc</sub>/h<sub>p</sub> − 1) ≤ k<sub>t,máx</sub>", sustitucion: `0,7·(${fmt((d.b1 + d.b2) / 2, 1)}/${d.hp})·(${d.hsc}/${d.hp} − 1) = ${fmt(c.kt0, 3)} → k<sub>t</sub> = ${fmt(c.kt, 3)}`, ref: "EN 1994-1-1 §6.6.4.2" }),
      num({ titulo: "Resistencia de un conector", simbolo: "P<sub>Rd</sub>", unidad: "kN", valor: c.PRd, dec: 2,
        formula: "P<sub>Rd</sub> = k<sub>t</sub>·mín(0,8f<sub>u</sub>πd²/4 ; 0,29αd²√(f<sub>ck</sub>E<sub>cm</sub>))/γ<sub>V</sub>", sustitucion: `${fmt(c.kt, 3)}·mín(${fmt(c.Pacero, 2)} ; ${fmt(c.Phorm, 2)}) = ${fmt(c.PRd, 2)} kN`, ref: "EN 1994-1-1 §6.6.3.1" }),
      num({ titulo: "Compresión en la losa con conexión total", simbolo: "N<sub>c,f</sub>", unidad: "kN", valor: r.Ncf, dec: 0,
        formula: "N<sub>c,f</sub> = 0,85·b<sub>eff</sub>·h<sub>c</sub>·f<sub>cd</sub> (h<sub>c</sub> = h − h<sub>p</sub>)", sustitucion: `0,85·${fmt(r.beff * 1000, 0)}·${r.hc}·${fmt(fck / 1.5, 2)} = ${fmt(r.Ncf, 0)} kN ; N<sub>pl,a</sub> = ${fmt(r.Npla, 0)} kN` }),
      num({ titulo: "Grado de conexión", simbolo: "η", unidad: "", valor: r.eta, dec: 3,
        formula: "N<sub>c</sub> = 0,5·n·P<sub>Rd</sub> (la mitad de los conectores a cada lado del centro) ; η = N<sub>c</sub>/mín(N<sub>c,f</sub> ; N<sub>pl,a</sub>)", sustitucion: `n = ${r.n} → N<sub>c</sub> = ${fmt(r.Nc, 0)} kN → η = ${fmt(r.eta, 3)}`, ref: "EN 1994-1-1 §6.2.1.3" }),
      num({ titulo: "Grado de conexión mínimo", simbolo: "η<sub>mín</sub>", unidad: "", valor: r.etaMin, dec: 3,
        formula: "η<sub>mín</sub> = 1 − (355/f<sub>y</sub>)(0,75 − 0,03L<sub>e</sub>) ≥ 0,4", sustitucion: `1 − (355/${m.fy})(0,75 − 0,03·${d.L}) = ${fmt(r.etaMin, 3)} ; η = ${fmt(r.eta, 3)} → ${ok(r.eta >= r.etaMin)}`, ref: "EN 1994-1-1 §6.6.1.2" }),
      num({ titulo: "Momento resistente plástico (conexión parcial)", simbolo: "M<sub>pl,Rd</sub>", unidad: "kNm", valor: r.MRd, dec: 1, tol: 0.015,
        formula: "Losa: N<sub>c</sub> ; acero: tracción (N<sub>pl,a</sub> + N<sub>c</sub>)/2 y compresión (N<sub>pl,a</sub> − N<sub>c</sub>)/2 en el ala superior", sustitucion: `Compresión en el acero = ${fmt(r.Fca, 0)} kN ; eje neutro a ${fmt(r.hn, 0)} mm de la base → M<sub>Rd</sub> = ${fmt(r.MRd, 1)} kNm ; M<sub>Ed</sub>/M<sub>Rd</sub> = ${fmt(r.MEd / r.MRd, 3)} → ${ok(r.MEd <= r.MRd)}`,
        ref: "EN 1994-1-1 §6.2.1.3", nota: "Como el SX014, la fuerza de la losa se sitúa en mitad de la capa sobre los nervios (del lado de la seguridad)." }),
      num({ titulo: "Resistencia a cortante del perfil", simbolo: "V<sub>pl,Rd</sub>", unidad: "kN", valor: r.VplRd, dec: 1,
        formula: "A<sub>v</sub> = A − 2bt<sub>f</sub> + (t<sub>w</sub> + 2r)t<sub>f</sub> ; V = A<sub>v</sub>f<sub>y</sub>/√3", sustitucion: `A<sub>v</sub> = ${fmt(r.Av, 0)} mm² → ${fmt(r.VplRd, 1)} kN ; V<sub>Ed</sub> = ${fmt(r.VEd, 1)} → ${ok(r.VEd <= r.VplRd)}`, ref: "EN 1993-1-1 §6.2.6",
        nota: `Abolladura del alma: h<sub>w</sub>/t<sub>w</sub> = ${fmt(r.hwtw, 1)} ≤ 72ε = ${fmt(r.limAlma, 1)} → no hace falta comprobarla.` }),
      num({ titulo: "Tensión rasante en la losa", simbolo: "v<sub>Ed</sub>", unidad: "N/mm²", valor: r.vEd, dec: 2,
        formula: "v<sub>Ed</sub> = ΔF<sub>d</sub>/(h<sub>f</sub>Δx) ; ΔF<sub>d</sub> = N<sub>c</sub>/2 (dos planos) ; Δx = L/2", sustitucion: `${fmt(r.dF, 1)}·10³/(${r.hc}·${fmt(r.dx, 0)}) = ${fmt(r.vEd, 2)} ; límite νf<sub>cd</sub>·sen θ cos θ = ${fmt(r.vMax, 2)} → ${ok(r.vEd <= r.vMax)}`, ref: "EN 1992-1-1 §6.2.4" }),
      num({ titulo: "Armadura transversal necesaria", simbolo: "A<sub>sf</sub>", unidad: "mm²", valor: r.Asf, dec: 1,
        formula: "A<sub>sf</sub> ≥ v<sub>Ed</sub>·h<sub>f</sub>·s<sub>f</sub>/(f<sub>yd</sub>·cot θ) ; θ = 45° ; B500S", sustitucion: `${fmt(r.vEd, 2)}·${r.hc}·${d.sf}/${fmt(r.fyd, 0)} = ${fmt(r.Asf, 1)} mm² cada ${d.sf} mm`,
        nota: "Una barra Ø10 (78,5 mm²) basta en el ejemplo. No se cuenta la chapa." }),
      num({ titulo: "Inercia mixta a corto plazo", simbolo: "I<sub>0</sub>", unidad: "cm⁴", valor: r.I0.I / 1e4, dec: 0, tol: 0.02,
        formula: "Sección homogeneizada con n₀ = E<sub>a</sub>/E<sub>cm</sub> (hormigón sobre los nervios)", sustitucion: `n₀ = ${fmt(r.n0, 2)} → I₀ = ${fmt(r.I0.I / 1e4, 0)} cm⁴ ; con n = 3n₀ = ${fmt(r.nL, 2)} (permanentes): ${fmt(r.IL.I / 1e4, 0)} cm⁴` }),
      num({ titulo: "Flecha G + Q (viga apuntalada)", simbolo: "w", unidad: "mm", valor: r.w, dec: 1, tol: 0.02,
        formula: "w = 5L⁴/(384E<sub>a</sub>)·(G/I<sub>L</sub> + Q/I<sub>0</sub>)", sustitucion: `= ${fmt(r.w, 1)} mm = L/${fmt(r.relacion, 0)}`,
        nota: "El SX014 usa E<sub>cm</sub> = 33000 para la flecha y 31000 para el conector; aquí se usa el valor del hormigón elegido en los dos." }),
    ];
  },
};

TIPOS.viga_mixta_principal = {
  nombre: "Viga mixta principal con dos cargas puntuales, sin apuntalar (EN 1994-1-1)",
  norma: "EN 1994-1-1 · EN 1993-1-1 · γ<sub>M0</sub> = γ<sub>M1</sub> = 1,0 · γ<sub>V</sub> = 1,25 · γ<sub>C</sub> = 1,5",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil de acero" },
    { k: "acero", t: "acero", n: "Acero" },
    { k: "hormigon", t: "lista", n: "Hormigón", op: Object.keys(HORMIGONES) },
    { k: "L", t: "num", n: "Luz de la viga principal", u: "m" },
    { k: "a", t: "num", n: "Distancia apoyo–viga secundaria (dos cargas simétricas)", u: "m" },
    { k: "Ls", t: "num", n: "Luz de las vigas secundarias (reacción = q·Ls)", u: "m" },
    { k: "glosa", t: "num", n: "Peso de la losa", u: "kN/m²" },
    { k: "gsec", t: "num", n: "Peso propio de la viga secundaria", u: "kN/m" },
    { k: "gk", t: "num", n: "Tabiquería", u: "kN/m²" },
    { k: "qk", t: "num", n: "Sobrecarga de uso", u: "kN/m²" },
    { k: "qc", t: "num", n: "Carga de construcción", u: "kN/m²" },
    { k: "h", t: "num", n: "Canto total de la losa h", u: "mm" },
    { k: "hp", t: "num", n: "Canto de la chapa hp (nervios paralelos a la viga)", u: "mm" },
    { k: "b1", t: "num", n: "Ancho del nervio abajo b1", u: "mm" },
    { k: "b2", t: "num", n: "Ancho del nervio arriba b2", u: "mm" },
    { k: "nCon", t: "num", n: "Conectores entre apoyo y carga", u: "" },
    { k: "dc", t: "num", n: "Diámetro del conector d", u: "mm" },
    { k: "hsc", t: "num", n: "Altura del conector hsc", u: "mm" },
    { k: "fusc", t: "num", n: "fu del conector", u: "N/mm²" },
    { k: "sf", t: "num", n: "Separación de la armadura transversal", u: "mm" },
  ],
  pasos(d) {
    const p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), [fck, Ecm] = HORMIGONES[d.hormigon];
    const r = mx.vigaMixtaPrincipal(p, { ...d, fy: m.fy, fck, Ecm });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const cl = pasosClasificacion(p, m);
    const kP = `a(3L² − 4a²)/(24E<sub>a</sub>I)`;
    return [
      num({ titulo: "Carga de cada vigueta en la fase de construcción", simbolo: "F<sub>d,c</sub>", unidad: "kN", valor: r.Fdc, dec: 2,
        formula: "F<sub>G</sub> = (g<sub>sec</sub> + g<sub>losa</sub>·a)·L<sub>s</sub> ; F<sub>Q</sub> = q<sub>c</sub>·a·L<sub>s</sub> ; F<sub>d</sub> = 1,35F<sub>G</sub> + 1,5F<sub>Q</sub>", sustitucion: `F<sub>G</sub> = ${fmt(r.FGc, 2)} ; F<sub>Q</sub> = ${fmt(r.FQc, 2)} → F<sub>d</sub> = ${fmt(r.Fdc, 2)} kN`,
        nota: "Sin apuntalar: hasta que el hormigón endurece, el perfil de acero solo soporta el hormigón fresco y la carga de construcción." }),
      num({ titulo: "Momento en la fase de construcción", simbolo: "M<sub>Ed,c</sub>", unidad: "kNm", valor: r.MEdc, dec: 1,
        formula: "M = F<sub>d</sub>·a + 1,35·g<sub>pp</sub>·L²/8", sustitucion: `${fmt(r.Fdc, 2)}·${d.a} + ${fmt(r.qd, 3)}·${d.L}²/8 = ${fmt(r.MEdc, 1)} kNm` }),
      ...cl.pasos.slice(-1),
      num({ titulo: "Esbeltez a pandeo lateral (método simplificado)", simbolo: "λ̄<sub>LT</sub>", unidad: "", valor: r.lLT, dec: 3,
        formula: "λ̄<sub>LT</sub> = (L<sub>c</sub>/i<sub>z</sub>)/K ; L<sub>c</sub> = a (las secundarias arriostran el ala)", sustitucion: `(${d.a * 1000}/${fmt(r.iz, 1)})/${fmt(r.divisor, 0)} = ${fmt(r.lLT, 3)}`, ref: "SN002 Tabla 1.1",
        nota: "El SX015 usa K = 89 para S355 (λ̄ = 0,853, χ = 0,730, M<sub>b,Rd</sub> = 338,7 kNm). La versión actual de SN002 da K = 85, algo más conservador." }),
      num({ titulo: "Coeficiente de pandeo lateral (perfiles laminados)", simbolo: "χ<sub>LT</sub>", unidad: "", valor: r.chiLT, dec: 3,
        formula: "φ = 0,5[1 + α<sub>LT</sub>(λ̄ − 0,4) + 0,75λ̄²] ; χ = 1/(φ + √(φ² − 0,75λ̄²))", sustitucion: `α<sub>LT</sub> = ${r.aLT} (h/b ${p.h / p.b > 2 ? ">" : "≤"} 2) ; φ = ${fmt(r.phi, 3)} → χ<sub>LT</sub> = ${fmt(r.chiLT, 3)}`, ref: "EN 1993-1-1 §6.3.2.3" }),
      num({ titulo: "Resistencia a pandeo lateral en construcción", simbolo: "M<sub>b,Rd</sub>", unidad: "kNm", valor: r.MbRd, dec: 1,
        formula: "M<sub>b,Rd</sub> = χ<sub>LT</sub>·W<sub>pl,y</sub>·f<sub>y</sub>/γ<sub>M1</sub>", sustitucion: `${fmt(r.chiLT, 3)}·${fmt(r.Mpl, 1)} = ${fmt(r.MbRd, 1)} kNm ; M<sub>Ed,c</sub>/M<sub>b,Rd</sub> = ${fmt(r.MEdc / r.MbRd, 3)} → ${ok(r.MEdc <= r.MbRd)}`, ref: "EN 1993-1-1 §6.3.2.1" }),
      num({ titulo: "Momento en la fase final", simbolo: "M<sub>Ed</sub>", unidad: "kNm", valor: r.MEd, dec: 1,
        formula: "F<sub>G</sub> = (g<sub>sec</sub> + (g<sub>losa</sub> + g<sub>tab</sub>)·a)·L<sub>s</sub> ; F<sub>Q</sub> = q·a·L<sub>s</sub> ; M = F<sub>d</sub>·a + 1,35g<sub>pp</sub>L²/8", sustitucion: `F<sub>G</sub> = ${fmt(r.FG, 2)} ; F<sub>Q</sub> = ${fmt(r.FQ, 2)} → F<sub>d</sub> = ${fmt(r.Fd, 2)} → M<sub>Ed</sub> = ${fmt(r.MEd, 1)} kNm ; V<sub>Ed</sub> = ${fmt(r.VEd, 1)} kN` }),
      num({ titulo: "Ancho eficaz de la losa", simbolo: "b<sub>eff</sub>", unidad: "m", valor: r.beff, dec: 3,
        formula: "b<sub>eff</sub> = 2·mín(L/8 ; L<sub>s</sub>/2) (b₀ = 0, una fila de conectores)", sustitucion: `2·mín(${d.L}/8 ; ${d.Ls}/2) = ${fmt(r.beff, 3)} m`, ref: "EN 1994-1-1 §5.4.1.2" }),
      num({ titulo: "Reducción del conector (nervios paralelos)", simbolo: "k<sub>l</sub>", unidad: "", valor: r.kl, dec: 3,
        formula: "k<sub>l</sub> = 0,6·(b₀/h<sub>p</sub>)·(h<sub>sc</sub>/h<sub>p</sub> − 1) ≤ 1", sustitucion: `0,6·(${fmt(r.b0, 1)}/${d.hp})·(${d.hsc}/${d.hp} − 1) = ${fmt(r.kl, 3)}`, ref: "EN 1994-1-1 §6.6.4.1" }),
      num({ titulo: "Resistencia de un conector", simbolo: "P<sub>Rd</sub>", unidad: "kN", valor: r.PRd, dec: 2,
        formula: "P<sub>Rd</sub> = k<sub>l</sub>·mín(0,8f<sub>u</sub>πd²/4 ; 0,29αd²√(f<sub>ck</sub>E<sub>cm</sub>))/γ<sub>V</sub>", sustitucion: `${fmt(r.kl, 3)}·mín(${fmt(r.Pacero, 2)} ; ${fmt(r.Phorm, 2)}) = ${fmt(r.PRd, 2)} kN`, ref: "EN 1994-1-1 §6.6.3.1" }),
      num({ titulo: "Grado de conexión", simbolo: "η", unidad: "", valor: r.eta, dec: 3,
        formula: "N<sub>c,f</sub> = 0,85·b<sub>eff</sub>·h<sub>c</sub>·f<sub>cd</sub> ; N<sub>c</sub> = n·P<sub>Rd</sub> (conectores entre apoyo y carga) ; η = N<sub>c</sub>/N<sub>c,f</sub>", sustitucion: `N<sub>c,f</sub> = ${fmt(r.Ncf, 0)} ; N<sub>c</sub> = ${d.nCon}·${fmt(r.PRd, 2)} = ${fmt(r.Nc, 0)} kN → η = ${fmt(r.eta, 3)}`, ref: "EN 1994-1-1 §6.2.1.3" }),
      num({ titulo: "Grado de conexión mínimo", simbolo: "η<sub>mín</sub>", unidad: "", valor: r.etaMin, dec: 3,
        formula: "η<sub>mín</sub> = 1 − (355/f<sub>y</sub>)(0,75 − 0,03L<sub>e</sub>) ≥ 0,4", sustitucion: `1 − (355/${m.fy})(0,75 − 0,03·${d.L}) = ${fmt(r.etaMin, 3)} ; η = ${fmt(r.eta, 3)} → ${ok(r.eta >= r.etaMin)}`, ref: "EN 1994-1-1 §6.6.1.2" }),
      num({ titulo: "Momento resistente plástico (conexión parcial)", simbolo: "M<sub>pl,Rd</sub>", unidad: "kNm", valor: r.MRd, dec: 1, tol: 0.02,
        formula: "Losa: N<sub>c</sub> ; acero: (N<sub>pl,a</sub> − N<sub>c</sub>)/2 comprimido en el ala superior", sustitucion: `N<sub>pl,a</sub> = ${fmt(r.Npla, 0)} ; compresión en el acero = ${fmt(r.Fca, 0)} kN ; eje neutro a ${fmt(r.hn, 0)} mm → M<sub>Rd</sub> = ${fmt(r.MRd, 1)} ; M<sub>Ed</sub>/M<sub>Rd</sub> = ${fmt(r.MEd / r.MRd, 3)} → ${ok(r.MEd <= r.MRd)}`,
        ref: "EN 1994-1-1 §6.2.1.3", nota: "La fuerza de la losa se sitúa en mitad de la capa sobre la chapa. El SX015 da 738 kNm con el mismo eje neutro (388 mm)." }),
      num({ titulo: "Cortante", simbolo: "V<sub>pl,Rd</sub>", unidad: "kN", valor: r.VplRd, dec: 1,
        formula: "V<sub>pl,Rd</sub> = A<sub>v</sub>f<sub>y</sub>/√3 (solo el perfil)", sustitucion: `A<sub>v</sub> = ${fmt(r.Av, 0)} mm² → ${fmt(r.VplRd, 1)} kN ; V<sub>Ed</sub> = ${fmt(r.VEd, 1)} → ${ok(r.VEd <= r.VplRd)}`, ref: "EN 1994-1-1 §6.2.2.2",
        nota: `Abolladura: h<sub>w</sub>/t<sub>w</sub> = ${fmt(r.hwtw, 1)} ${r.hwtw <= r.limAlma ? "≤" : ">"} 72ε/η = ${fmt(r.limAlma, 1)}. V<sub>Ed</sub> < V<sub>pl,Rd</sub>/2: no hay interacción con el momento.` }),
      num({ titulo: "Tensión rasante en la losa", simbolo: "v<sub>Ed</sub>", unidad: "N/mm²", valor: r.vEd, dec: 2,
        formula: "v<sub>Ed</sub> = (N<sub>c</sub>/2)/(h<sub>f</sub>·Δx) ; Δx = L/2", sustitucion: `${fmt(r.dF, 1)}·10³/(${r.hc}·${fmt(r.dx, 0)}) = ${fmt(r.vEd, 2)} ; límite ${fmt(r.vMax, 2)} → ${ok(r.vEd <= r.vMax)}`, ref: "EN 1992-1-1 §6.2.4" }),
      num({ titulo: "Armadura transversal necesaria", simbolo: "A<sub>sf</sub>", unidad: "mm²", valor: r.Asf, dec: 1,
        formula: "A<sub>sf</sub> ≥ v<sub>Ed</sub>·h<sub>f</sub>·s<sub>f</sub>/(f<sub>yd</sub>·cot θ)", sustitucion: `${fmt(r.vEd, 2)}·${r.hc}·${d.sf}/${fmt(r.fyd, 0)} = ${fmt(r.Asf, 1)} mm² cada ${d.sf} mm` }),
      num({ titulo: "Flecha del peso propio (fase de construcción, solo acero)", simbolo: "w<sub>G</sub>", unidad: "mm", valor: r.wG, dec: 1, tol: 0.02,
        formula: `w = 5g<sub>pp</sub>L⁴/(384E<sub>a</sub>I<sub>a</sub>) + F<sub>G,c</sub>·${kP}`, sustitucion: `I<sub>a</sub> = ${fmt(p.Iy / 1e4, 0)} cm⁴ → w<sub>G</sub> = ${fmt(r.wG, 1)} mm` }),
      num({ titulo: "Flecha total G + Q (fase final)", simbolo: "w", unidad: "mm", valor: r.w, dec: 1, tol: 0.02,
        formula: `Tabiquería con I<sub>L</sub> (n = 3E<sub>a</sub>/E<sub>cm</sub>) y uso con I₀ (n₀ = E<sub>a</sub>/E<sub>cm</sub>), cada una F·${kP}`, sustitucion: `I<sub>L</sub> = ${fmt(r.IL / 1e4, 0)} ; I₀ = ${fmt(r.I0 / 1e4, 0)} cm⁴ → ${fmt(r.wG, 1)} + ${fmt(r.wT, 1)} + ${fmt(r.wQ, 1)} = ${fmt(r.w, 1)} mm = L/${fmt(r.relacion, 0)}`,
        nota: "Casi toda la flecha viene de la fase de construcción. Si fuera excesiva, se puede apuntalar o dar contraflecha." }),
    ];
  },
};

TIPOS.losa_mixta = {
  nombre: "Losa mixta con chapa colaborante, apuntalada (EN 1994-1-1 cap. 9)",
  norma: "EN 1994-1-1 · EN 1993-1-3 · EN 1992-1-1 · por metro de ancho · γ<sub>M0</sub> = 1,0 · γ<sub>C</sub> = 1,5 · γ<sub>Vs</sub> = 1,25",
  campos: [
    { k: "fyp", t: "num", n: "Chapa: límite elástico fyp,k", u: "N/mm²" },
    { k: "t", t: "num", n: "Chapa: espesor del núcleo", u: "mm" },
    { k: "Ap", t: "num", n: "Chapa: área eficaz Ap", u: "mm²/m" },
    { k: "Ip", t: "num", n: "Chapa: inercia Ip", u: "mm⁴/m" },
    { k: "eG", t: "num", n: "Chapa: altura del centro de gravedad", u: "mm" },
    { k: "bAla", t: "num", n: "Chapa: ancho plano del ala superior", u: "mm" },
    { k: "MpaRk", t: "num", n: "Chapa: momento plástico Mpa,Rk", u: "kNm/m" },
    { k: "MposRk", t: "num", n: "Chapa: momento positivo Ma+,Rk", u: "kNm/m" },
    { k: "MnegRk", t: "num", n: "Chapa: momento negativo Ma−,Rk", u: "kNm/m" },
    { k: "RwRk", t: "num", n: "Chapa: reacción en apoyo Rw,k", u: "kN/m" },
    { k: "tauRk", t: "num", n: "Chapa: rasante τu,Rk (ensayo)", u: "N/mm²" },
    { k: "ht", t: "num", n: "Canto total de la losa ht", u: "mm" },
    { k: "hp", t: "num", n: "Canto de la chapa hp", u: "mm" },
    { k: "dp", t: "num", n: "Canto útil dp (al c.d.g. de la chapa)", u: "mm" },
    { k: "b0", t: "num", n: "Ancho de los nervios de hormigón por metro b0", u: "mm/m" },
    { k: "bw", t: "num", n: "Ancho mínimo a cortante bw", u: "mm/m" },
    { k: "fck", t: "num", n: "Hormigón fck", u: "N/mm²" },
    { k: "Ecm", t: "num", n: "Hormigón Ecm", u: "N/mm²" },
    { k: "Lp", t: "num", n: "Distancia entre puntales", u: "m" },
    { k: "L", t: "num", n: "Luz de la losa entre vigas", u: "m" },
    { k: "gp", t: "num", n: "Peso de la chapa", u: "kN/m²" },
    { k: "gc", t: "num", n: "Peso del hormigón fresco", u: "kN/m²" },
    { k: "q2", t: "num", n: "Carga de construcción (zona de trabajo)", u: "kN/m²" },
    { k: "MgNeg", t: "num", n: "Construcción: M− por peso (viga continua)", u: "kNm/m" },
    { k: "MqNeg", t: "num", n: "Construcción: M− por carga de construcción", u: "kNm/m" },
    { k: "Fg", t: "num", n: "Construcción: reacción por peso", u: "kN/m" },
    { k: "Fq", t: "num", n: "Construcción: reacción por carga de construcción", u: "kN/m" },
    { k: "g1", t: "num", n: "Peso propio de la losa terminada", u: "kN/m²" },
    { k: "g2", t: "num", n: "Acabados", u: "kN/m²" },
    { k: "q", t: "num", n: "Sobrecarga de uso", u: "kN/m²" },
    { k: "psi1", t: "num", n: "ψ₁ de la sobrecarga", u: "" },
  ],
  pasos(d) {
    const r = mx.losaMixta(d), ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Construcción: momento positivo en la chapa", simbolo: "M<sup>+</sup><sub>Ed</sub>", unidad: "kNm/m", valor: r.MposEd, dec: 2,
        formula: "M<sub>g</sub> = 0,078g<sub>p</sub>L<sub>p</sub>² + 0,094g<sub>c</sub>L<sub>p</sub>² ; M<sub>q</sub> = 0,094q<sub>2</sub>L<sub>p</sub>² ; M = 1,35M<sub>g</sub> + 1,5M<sub>q</sub>", sustitucion: `M<sub>g</sub> = ${fmt(r.Mgpos, 2)} ; M<sub>q</sub> = ${fmt(r.Mqpos, 2)} → ${fmt(r.MposEd, 2)} ≤ M<sub>a,Rk</sub><sup>+</sup> = ${fmt(d.MposRk, 2)} → ${ok(r.MposEd <= d.MposRk)}`,
        ref: "EN 1993-1-3", nota: "Coeficientes de vano extremo de una chapa continua sobre puntales con la carga de construcción en vanos alternos. La chapa trabaja sola como encofrado." }),
      num({ titulo: "Construcción: momento negativo sobre el puntal", simbolo: "M<sup>−</sup><sub>Ed</sub>", unidad: "kNm/m", valor: r.MnegEd, dec: 2,
        formula: "M<sup>−</sup> = 1,35M<sub>g</sub><sup>−</sup> + 1,5M<sub>q</sub><sup>−</sup> (de un cálculo de viga continua)", sustitucion: `1,35·${d.MgNeg} + 1,5·${d.MqNeg} = ${fmt(r.MnegEd, 2)} ≤ ${fmt(d.MnegRk, 2)} → ${ok(r.MnegEd <= d.MnegRk)}` }),
      num({ titulo: "Construcción: reacción en el puntal", simbolo: "F<sub>Ed</sub>", unidad: "kN/m", valor: r.FEd, dec: 2,
        formula: "F = 1,35F<sub>g</sub> + 1,5F<sub>q</sub>", sustitucion: `1,35·${d.Fg} + 1,5·${d.Fq} = ${fmt(r.FEd, 2)} ≤ R<sub>w,Rd</sub> = ${fmt(d.RwRk, 1)} → ${ok(r.FEd <= d.RwRk)}`, ref: "EN 1993-1-3 §6.1.7" }),
      num({ titulo: "Interacción momento–reacción en el puntal", simbolo: "M/M<sub>Rd</sub> + F/R<sub>Rd</sub>", unidad: "", valor: r.inter, dec: 3,
        formula: "M<sub>Ed</sub>/M<sub>Rd</sub> + F<sub>Ed</sub>/R<sub>w,Rd</sub> ≤ 1,25", sustitucion: `${fmt(r.MnegEd, 2)}/${d.MnegRk} + ${fmt(r.FEd, 2)}/${d.RwRk} = ${fmt(r.inter, 3)} ≤ 1,25 → ${ok(r.inter <= 1.25)}`, ref: "EN 1993-1-3 §6.1.11 (6.28)" }),
      num({ titulo: "Esbeltez del ala comprimida en servicio", simbolo: "λ̄<sub>p</sub>", unidad: "", valor: r.lp, dec: 3,
        formula: "σ = M<sub>g</sub>·(h<sub>p</sub> − e)/I<sub>p</sub> ; ε = √(235/σ) ; λ̄<sub>p</sub> = (b/t)/(28,4ε√k<sub>σ</sub>), k<sub>σ</sub> = 4", sustitucion: `σ = ${fmt(r.sigma, 1)} N/mm² ; ε = ${fmt(r.epsS, 2)} → λ̄<sub>p</sub> = ${fmt(r.lp, 3)} → ρ = ${fmt(r.rho, 3)}`, ref: "EN 1993-1-5 §4.4",
        nota: "Si ρ = 1 el ala es totalmente eficaz y se puede usar I<sub>p</sub> para la flecha." }),
      num({ titulo: "Flecha de la chapa con el hormigón fresco", simbolo: "δ<sub>s</sub>", unidad: "mm", valor: r.ds, dec: 2,
        formula: "δ<sub>s</sub> = (2,65g<sub>p</sub> + 3,4g<sub>c</sub>)L<sub>p</sub>⁴/(384EI<sub>p</sub>) ≤ L<sub>p</sub>/180", sustitucion: `${fmt(r.ds, 2)} ≤ ${fmt(r.dsMax, 1)} mm → ${ok(r.ds <= r.dsMax)}`, ref: "EN 1994-1-1 §9.6(2)",
        nota: "Como δ<sub>s</sub> < h/10 no hace falta añadir el peso del hormigón acumulado por la flecha (efecto «ponding»)." }),
      num({ titulo: "Losa mixta: momento de cálculo", simbolo: "M<sub>Ed</sub>", unidad: "kNm/m", valor: r.MEd, dec: 2,
        formula: "M = [1,35(g₁ + g₂) + 1,5q]·L²/8 (vanos simplemente apoyados)", sustitucion: `${fmt(r.qd, 2)}·${d.L}²/8 = ${fmt(r.MEd, 2)} kNm/m ; V<sub>Ed</sub> = ${fmt(r.VEd, 2)} kN/m`, ref: "EN 1994-1-1 §9.4.2(5)" }),
      num({ titulo: "Profundidad del bloque comprimido", simbolo: "x<sub>pl</sub>", unidad: "mm", valor: r.xpl, dec: 1,
        formula: "x<sub>pl</sub> = A<sub>p</sub>f<sub>yp,d</sub>/(0,85·b·f<sub>cd</sub>)", sustitucion: `${d.Ap}·${d.fyp}/(0,85·1000·${fmt(r.fcd, 2)}) = ${fmt(r.xpl, 1)} mm ${r.xpl <= r.hc ? "≤" : ">"} h<sub>c</sub> = ${r.hc} (eje neutro ${r.xpl <= r.hc ? "por encima de la chapa" : "dentro de la chapa: este método no vale"})`, ref: "EN 1994-1-1 §9.7.2" }),
      num({ titulo: "Momento resistente con conexión total", simbolo: "M<sub>pl,Rd</sub>", unidad: "kNm/m", valor: r.Mpl, dec: 2,
        formula: "M<sub>pl,Rd</sub> = A<sub>p</sub>f<sub>yp,d</sub>(d<sub>p</sub> − x<sub>pl</sub>/2)", sustitucion: `${d.Ap}·${d.fyp}·(${d.dp} − ${fmt(r.xpl / 2, 1)})·10⁻⁶ = ${fmt(r.Mpl, 2)} ; M<sub>Ed</sub> = ${fmt(r.MEd, 2)} → ${ok(r.MEd <= r.Mpl)}` }),
      num({ titulo: "Longitud para alcanzar la conexión total", simbolo: "L<sub>x</sub>", unidad: "mm", valor: r.Lx, dec: 0,
        formula: "τ<sub>u,Rd</sub> = τ<sub>u,Rk</sub>/γ<sub>Vs</sub> ; L<sub>x</sub> = A<sub>p</sub>f<sub>yp,d</sub>/(b·τ<sub>u,Rd</sub>)", sustitucion: `τ<sub>u,Rd</sub> = ${fmt(r.tauRd, 3)} → L<sub>x</sub> = ${fmt(r.Lx, 0)} mm`, ref: "EN 1994-1-1 §9.7.3(8)" }),
      num({ titulo: "Rasante: diagrama de interacción parcial", simbolo: "máx M<sub>Ed</sub>(x)/M<sub>Rd</sub>(x)", unidad: "", valor: r.ratioMax, dec: 3,
        formula: "M<sub>Rd</sub>(x) = M<sub>pa</sub> + (M<sub>pl,Rd</sub> − M<sub>pa</sub>)·x/L<sub>x</sub> si x < L<sub>x</sub> ; M<sub>Ed</sub>(x) = q<sub>d</sub>x(L − x)/2", sustitucion: `Sección más cargada a x = ${fmt(r.xCrit, 2)} m → ${fmt(r.ratioMax, 3)} ≤ 1 → ${ok(r.ratioMax <= 1)}`,
        nota: "Se recorre la luz entera: cerca del apoyo la chapa aún no ha transmitido todo el rasante y la resistencia es menor." }),
      num({ titulo: "Cortante vertical resistente", simbolo: "V<sub>v,Rd</sub>", unidad: "kN/m", valor: r.VvRd, dec: 1,
        formula: "V = 0,12k(100ρ<sub>l</sub>f<sub>ck</sub>)<sup>1/3</sup>b<sub>w</sub>d<sub>p</sub> ≥ v<sub>mín</sub>b<sub>w</sub>d<sub>p</sub> ; k = 1 + √(200/d<sub>p</sub>) ≤ 2 ; ρ<sub>l</sub> = A<sub>p</sub>/(b<sub>w</sub>d<sub>p</sub>) ≤ 0,02", sustitucion: `k = ${fmt(r.k, 2)} ; ρ<sub>l</sub> = ${fmt(r.rhoL, 3)} → ${fmt(r.VRdc, 1)} (mín ${fmt(r.VRdmin, 1)}) ; V<sub>Ed</sub> = ${fmt(r.VEd, 2)} → ${ok(r.VEd <= r.VvRd)}`,
        ref: "EN 1992-1-1 §6.2.2", nota: "El SX009 usa k = 2,4 sin el límite de 2,0 y obtiene 42,8 kN/m. Con el límite de la norma salen 35,7 kN/m." }),
      num({ titulo: "Armadura mínima contra la fisuración", simbolo: "A<sub>s,mín</sub>", unidad: "mm²/m", valor: r.AsMin, dec: 0,
        formula: "A<sub>s</sub> ≥ 0,4 % · b · h<sub>c</sub> (sobre los nervios)", sustitucion: `0,004·1000·${r.hc} = ${fmt(r.AsMin, 0)} mm²/m (Ø8 cada 160 mm basta)`, ref: "EN 1994-1-1 §9.8.1(2)" }),
      num({ titulo: "Inercia media (fisurada y sin fisurar)", simbolo: "I<sub>b</sub>", unidad: "mm⁴/m", valor: r.Ib, dec: 0, tol: 0.02,
        formula: "n = E<sub>a</sub>/[(E<sub>cm</sub> + E<sub>cm</sub>/3)/2] ; I<sub>b</sub> = (I<sub>bc</sub> + I<sub>bu</sub>)/2", sustitucion: `n = ${fmt(r.n, 2)} ; x<sub>c</sub> = ${fmt(r.xc, 1)} → I<sub>bc</sub> = ${fmt(r.Ibc / 1e6, 2)}·10⁶ ; x<sub>u</sub> = ${fmt(r.xu, 1)} → I<sub>bu</sub> = ${fmt(r.Ibu / 1e6, 2)}·10⁶ → I<sub>b</sub> = ${fmt(r.Ib / 1e6, 2)}·10⁶ mm⁴/m`,
        ref: "EN 1994-1-1 §9.8.2(5)", nota: "El SX009 redondea n a 10 y usa b₀ = 650 en x<sub>u</sub> pero 610 en I<sub>bu</sub>; aquí se usa el mismo b₀ en las dos." }),
      num({ titulo: "Flecha de la losa mixta", simbolo: "δ<sub>c</sub>", unidad: "mm", valor: r.dc, dec: 2, tol: 0.02,
        formula: "Retirada del puntal: 0,01146G₁′L³/(EI<sub>b</sub>), G₁′ = g₁L/2 ; acabados 0,0068g₂L⁴/(EI<sub>b</sub>) ; uso 0,0099ψ₁qL⁴/(EI<sub>b</sub>)", sustitucion: `${fmt(r.dG, 2)} + ${fmt(r.dg, 2)} + ${fmt(r.dq, 2)} = ${fmt(r.dc, 2)} ≤ L/250 = ${fmt(r.dcMax, 1)} mm → ${ok(r.dc <= r.dcMax)}`,
        ref: "EN 1992-1-1 §7.4.1(4)", nota: "Coeficientes de viga continua (la losa se considera continua para la flecha)." }),
    ];
  },
};

// ---------- Fuego (EN 1993-1-2) ----------
import * as tb from "./tubos.js";
import * as fg from "./fuego.js";
const CAMPOS_FUEGO = [
  { k: "curva", t: "lista", n: "Curva de fuego", op: ["ISO 834", "parametrica"] },
  { k: "tiempo", t: "num", n: "Resistencia exigida (con la curva ISO 834)", u: "min" },
  { k: "Gamma", t: "num", n: "Curva paramétrica: Γ", u: "" },
  { k: "tmaxP", t: "num", n: "Curva paramétrica: tmax", u: "min" },
  { k: "xP", t: "num", n: "Curva paramétrica: x (1 si la controla la ventilación)", u: "" },
  { k: "caras", t: "lista", n: "Caras expuestas", op: ["4", "3"] },
  { k: "protegido", t: "bool", n: "Con protección contra el fuego" },
  { k: "tipoProt", t: "lista", n: "Tipo de protección (si la hay)", op: ["contorno", "cajon"] },
  { k: "dp", t: "num", n: "Protección: espesor dp", u: "mm" },
  { k: "lp", t: "num", n: "Protección: conductividad λp", u: "W/mK" },
  { k: "cp", t: "num", n: "Protección: calor específico cp", u: "J/kgK" },
  { k: "rhop", t: "num", n: "Protección: densidad ρp", u: "kg/m³" },
];
const NORMA_FUEGO = "EN 1991-1-2 · EN 1993-1-2 · γ<sub>M,fi</sub> = 1,0 · combinación accidental G + ψ<sub>2</sub>Q";
const datosFuego = (d) => ({ ...d, caras: Number(d.caras), curva: d.curva === "parametrica" ? "parametrica" : "iso" });

function pasosTemperatura(r, d) {
  const okp = r.prot;
  const AmVtxt = okp ? (d.tipoProt === "cajon" ? "A<sub>p</sub>/V (cajón: placas)" : "A<sub>p</sub>/V (contorno: proyectado)") : "A<sub>m</sub>/V (contorno)";
  const pasos = [
    num({ titulo: "Factor de sección", simbolo: okp ? "A<sub>p</sub>/V" : "A<sub>m</sub>/V", unidad: "m⁻¹", valor: r.AmV, dec: 0,
      formula: `${AmVtxt} = perímetro expuesto / área`, sustitucion: `${d.caras} caras → ${fmt(r.AmV, 0)} m⁻¹ ; en cajón (A<sub>m</sub>/V)<sub>b</sub> = ${fmt(r.AmVb, 0)} m⁻¹`, ref: "EN 1993-1-2 §4.2.5",
      nota: "Cuanto mayor es el factor de sección, más rápido se calienta el perfil (más superficie y menos masa)." }),
  ];
  if (!okp) pasos.push(num({ titulo: "Efecto sombra", simbolo: "k<sub>sh</sub>", unidad: "", valor: r.ksh, dec: 3,
    formula: "k<sub>sh</sub> = 0,9·(A<sub>m</sub>/V)<sub>b</sub>/(A<sub>m</sub>/V) (perfiles en I, fuego normalizado)", sustitucion: `0,9·${fmt(r.AmVb, 0)}/${fmt(r.AmV, 0)} = ${fmt(r.ksh, 3)} → factor efectivo ${fmt(r.ksh * r.AmV, 0)} m⁻¹`, ref: "EN 1993-1-2 §4.2.5.1 (4.26a)" }));
  const formulaT = okp ? "Δθ<sub>a</sub> = λ<sub>p</sub>(A<sub>p</sub>/V)/(d<sub>p</sub>c<sub>a</sub>ρ<sub>a</sub>)·(θ<sub>g</sub> − θ<sub>a</sub>)/(1 + φ/3)·Δt − (e<sup>φ/10</sup> − 1)Δθ<sub>g</sub> ; φ = c<sub>p</sub>ρ<sub>p</sub>d<sub>p</sub>(A<sub>p</sub>/V)/(c<sub>a</sub>ρ<sub>a</sub>)"
    : "Δθ<sub>a</sub> = k<sub>sh</sub>(A<sub>m</sub>/V)/(c<sub>a</sub>ρ<sub>a</sub>)·ḣ<sub>net</sub>·Δt ; ḣ<sub>net</sub> = 25(θ<sub>g</sub> − θ<sub>a</sub>) + 0,7σ[(θ<sub>g</sub>+273)⁴ − (θ<sub>a</sub>+273)⁴]";
  if (r.param) {
    const c = fg.curvaParametrica({ G: d.Gamma, tmax: d.tmaxP / 60, x: d.xP ?? 1 });
    pasos.push(num({ titulo: "Temperatura máxima del gas (curva paramétrica)", simbolo: "θ<sub>máx</sub>", unidad: "°C", valor: c.thMax, dec: 0,
      formula: "t* = Γ·t ; θ<sub>g</sub> = 20 + 1325(1 − 0,324e<sup>−0,2t*</sup> − 0,204e<sup>−1,7t*</sup> − 0,472e<sup>−19t*</sup>)", sustitucion: `t*<sub>máx</sub> = ${fmt(d.tmaxP / 60, 3)}·${d.Gamma} = ${fmt(c.tsMax, 3)} h → θ<sub>máx</sub> = ${fmt(c.thMax, 0)} °C ; enfriamiento a ${fmt(c.vel, 0)} °C por hora de t*`,
      ref: "EN 1991-1-2 Anexo A", nota: "Γ se calcula con el compartimento real (ficha «Curva paramétrica de un compartimento»). Si Γ > 1 el fuego es más rápido que el normalizado." }));
  }
  pasos.push(num({ titulo: r.param ? "Temperatura máxima del acero durante todo el incendio" : `Temperatura del acero a los ${d.tiempo} min`, simbolo: r.param ? "θ<sub>a,máx</sub>" : "θ<sub>a</sub>", unidad: "°C", valor: r.ta, dec: 0, tol: 0.01,
    formula: formulaT,
    sustitucion: r.param ? `Paso a paso con Δt = ${okp ? 30 : 5} s hasta que el acero empieza a enfriarse → máximo ${fmt(r.ta, 0)} °C a los ${fmt(r.tAtMax, 0)} min`
      : `Paso a paso con Δt = ${okp ? 30 : 5} s y θ<sub>g</sub> = 20 + 345·log(8t + 1) → gas ${fmt(r.tg, 0)} °C, acero ${fmt(r.ta, 0)} °C`,
    ref: okp ? "EN 1993-1-2 §4.2.5.2" : "EN 1993-1-2 §4.2.5.1", nota: r.param ? "Con un fuego real la pieza debe resistir el incendio completo, incluido el enfriamiento: se comprueba con la temperatura máxima. El acero llega a su máximo después que el gas." : "Este paso es un cálculo iterativo: en el modo Aprender se da como dato para seguir." }));
  pasos[pasos.length - 1].tipo = "info";
  return pasos;
}
function pasoClaseFuego(c, modo) {
  return opc({ titulo: "Clase de la sección en situación de incendio", simbolo: "Clase", valor: c.clase, opciones: [1, 2, 3, 4],
    formula: `ε<sub>fi</sub> = 0,85·√(235/f<sub>y</sub>) ; ala c/t ≤ 9ε<sub>fi</sub> ; alma c/t ≤ ${modo === "flexion" ? 72 : 33}ε<sub>fi</sub> (clase 1)`,
    sustitucion: `ε<sub>fi</sub> = ${fmt(c.eps, 3)} ; ala ${fmt(c.rAla, 2)} vs ${fmt(c.limAla, 2)} ; alma ${fmt(c.rAlma, 1)} vs ${fmt(c.limAlma, 1)}`, ref: "EN 1993-1-2 §4.2.2" });
}

TIPOS.viga_fuego = {
  nombre: "Viga de acero en situación de incendio (EN 1993-1-2)",
  norma: NORMA_FUEGO,
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil" }, { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Luz", u: "m" }, { k: "gk", t: "num", n: "Carga permanente gk", u: "kN/m" }, { k: "qk", t: "num", n: "Carga variable qk", u: "kN/m" },
    { k: "psi", t: "num", n: "ψ de la variable en incendio (ψ₂ oficinas 0,3)", u: "" },
    { k: "continua", t: "bool", n: "Viga continua (κ₂ = 0,85 en apoyos)" },
    ...CAMPOS_FUEGO,
  ],
  pasos(d0) {
    const d = datosFuego(d0), p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), r = fg.vigaFuego(p, { ...d, fy: m.fy });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Factor de reducción de cargas en incendio", simbolo: "η<sub>fi</sub>", unidad: "", valor: r.eta, dec: 3,
        formula: "η<sub>fi</sub> = (G<sub>k</sub> + ψQ<sub>k</sub>)/(1,35G<sub>k</sub> + 1,5Q<sub>k</sub>)", sustitucion: `(${d.gk} + ${d.psi}·${d.qk})/(1,35·${d.gk} + 1,5·${d.qk}) = ${fmt(r.eta, 3)}`, ref: "EN 1993-1-2 §2.4.2" }),
      num({ titulo: "Momento de cálculo en incendio", simbolo: "M<sub>fi,Ed</sub>", unidad: "kNm", valor: r.MfiEd, dec: 1,
        formula: "M<sub>fi,Ed</sub> = η<sub>fi</sub>·M<sub>Ed</sub> ; M<sub>Ed</sub> = q<sub>d</sub>L²/8", sustitucion: `${fmt(r.eta, 3)}·${fmt(r.MEd, 1)} = ${fmt(r.MfiEd, 1)} kNm ; V<sub>fi,Ed</sub> = ${fmt(r.VfiEd, 1)} kN` }),
      ...pasosTemperatura(r, d),
      num({ titulo: "Reducción del límite elástico", simbolo: "k<sub>y,θ</sub>", unidad: "", valor: r.ky, dec: 3,
        formula: "Tabla 3.1, interpolando", sustitucion: `θ<sub>a</sub> = ${fmt(r.ta, 0)} °C → k<sub>y,θ</sub> = ${fmt(r.ky, 3)}`, ref: "EN 1993-1-2 Tabla 3.1" }),
      pasoClaseFuego(r.cl, "flexion"),
      num({ titulo: "Momento resistente en incendio", simbolo: "M<sub>fi,t,Rd</sub>", unidad: "kNm", valor: r.MfiRd, dec: 1,
        formula: "M<sub>fi,Rd</sub> = k<sub>y,θ</sub>·W·f<sub>y</sub>/(γ<sub>M,fi</sub>κ₁κ₂)", sustitucion: `κ₁ = ${r.k1} ; κ₂ = ${r.k2} → ${fmt(r.ky, 3)}·${fmt(r.W / 1e3, 1)}·10³·${m.fy}/(${r.k1}·${r.k2}) = ${fmt(r.MfiRd, 1)} ; M<sub>fi,Ed</sub> = ${fmt(r.MfiEd, 1)} → ${ok(r.MfiEd <= r.MfiRd)}`,
        ref: "EN 1993-1-2 §4.2.3.3", nota: "κ₁ tiene en cuenta que la cara superior, bajo la losa, está más fría: 0,7 sin proteger y 0,85 protegida con 3 caras; 1,0 con 4 caras." }),
      num({ titulo: "Cortante resistente en incendio", simbolo: "V<sub>fi,t,Rd</sub>", unidad: "kN", valor: r.VfiRd, dec: 1,
        formula: "V = k<sub>y,θ</sub>·A<sub>v</sub>f<sub>y</sub>/√3", sustitucion: `${fmt(r.ky, 3)}·${fmt(r.Av, 0)}·${m.fy}/√3 = ${fmt(r.VfiRd, 1)} ; V<sub>fi,Ed</sub> = ${fmt(r.VfiEd, 1)} → ${ok(r.VfiEd <= r.VfiRd)}` }),
      num({ titulo: "Temperatura crítica (comparación)", simbolo: "θ<sub>a,cr</sub>", unidad: "°C", valor: r.tcr, dec: 0,
        formula: "μ₀ = M<sub>fi,Ed</sub>/M<sub>fi,Rd,0</sub> ; θ<sub>cr</sub> = 39,19·ln[1/(0,9674μ₀<sup>3,833</sup>) − 1] + 482", sustitucion: `μ₀ = ${fmt(r.mu0, 3)} → θ<sub>cr</sub> = ${fmt(r.tcr, 0)} °C frente a θ<sub>a</sub> = ${fmt(r.ta, 0)} °C`,
        ref: "EN 1993-1-2 §4.2.4", nota: "Es otra forma de ver lo mismo: el perfil aguanta mientras su temperatura no pase de la crítica." }),
    ];
  },
};

TIPOS.pilar_fuego = {
  nombre: "Pilar de acero a compresión en situación de incendio (EN 1993-1-2)",
  norma: NORMA_FUEGO,
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil" }, { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Altura de la planta", u: "m" },
    { k: "kL", t: "lista", n: "Lfi/L (0,5 planta intermedia, 0,7 última, 1 sin continuidad)", op: ["0.5", "0.7", "1"] },
    { k: "NGk", t: "num", n: "Axil permanente NGk", u: "kN" }, { k: "NQk", t: "num", n: "Axil variable NQk", u: "kN" },
    { k: "psi", t: "num", n: "ψ de la variable en incendio", u: "" },
    ...CAMPOS_FUEGO,
  ],
  pasos(d0) {
    const d = { ...datosFuego(d0), kL: Number(d0.kL) }, p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), r = fg.pilarFuego(p, { ...d, fy: m.fy });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Axil de cálculo en incendio", simbolo: "N<sub>fi,Ed</sub>", unidad: "kN", valor: r.NfiEd, dec: 1,
        formula: "η<sub>fi</sub> = (G + ψQ)/(1,35G + 1,5Q) ; N<sub>fi,Ed</sub> = η<sub>fi</sub>·N<sub>Ed</sub>", sustitucion: `η<sub>fi</sub> = ${fmt(r.eta, 3)} ; N<sub>Ed</sub> = ${fmt(r.NEd, 1)} → ${fmt(r.NfiEd, 1)} kN`, ref: "EN 1993-1-2 §2.4.2" }),
      ...pasosTemperatura(r, d),
      num({ titulo: "Reducción de f<sub>y</sub> y de E", simbolo: "k<sub>y,θ</sub>", unidad: "", valor: r.ky, dec: 3,
        formula: "Tabla 3.1", sustitucion: `θ<sub>a</sub> = ${fmt(r.ta, 0)} °C → k<sub>y,θ</sub> = ${fmt(r.ky, 3)} ; k<sub>E,θ</sub> = ${fmt(r.kE, 3)}`, ref: "EN 1993-1-2 Tabla 3.1" }),
      pasoClaseFuego(r.cl, "compresion"),
      num({ titulo: "Esbeltez reducida en incendio", simbolo: "λ̄<sub>θ</sub>", unidad: "", valor: r.lamT, dec: 3,
        formula: "L<sub>fi</sub> = k·L ; λ̄ = √(Af<sub>y</sub>/N<sub>cr,z</sub>) ; λ̄<sub>θ</sub> = λ̄·√(k<sub>y,θ</sub>/k<sub>E,θ</sub>)", sustitucion: `L<sub>fi</sub> = ${fmt(r.Lfi, 2)} m → N<sub>cr</sub> = ${fmt(r.Ncr, 0)} kN → λ̄ = ${fmt(r.lam, 3)} → λ̄<sub>θ</sub> = ${fmt(r.lamT, 3)}`,
        ref: "EN 1993-1-2 §4.2.3.2", nota: "La longitud se reduce en incendio porque los tramos de arriba y abajo, protegidos por los forjados, siguen fríos y rígidos." }),
      num({ titulo: "Coeficiente de pandeo en incendio", simbolo: "χ<sub>fi</sub>", unidad: "", valor: r.chi, dec: 3,
        formula: "α = 0,65√(235/f<sub>y</sub>) ; φ = 0,5(1 + αλ̄<sub>θ</sub> + λ̄<sub>θ</sub>²) ; χ = 1/(φ + √(φ² − λ̄<sub>θ</sub>²))", sustitucion: `α = ${fmt(r.alfa, 3)} ; φ = ${fmt(r.phi, 3)} → χ<sub>fi</sub> = ${fmt(r.chi, 3)}` }),
      num({ titulo: "Resistencia a pandeo en incendio", simbolo: "N<sub>b,fi,Rd</sub>", unidad: "kN", valor: r.NbfiRd, dec: 1,
        formula: "N<sub>b,fi,Rd</sub> = χ<sub>fi</sub>·A·k<sub>y,θ</sub>·f<sub>y</sub>/γ<sub>M,fi</sub>", sustitucion: `${fmt(r.chi, 3)}·${fmt(p.A, 0)}·${fmt(r.ky, 3)}·${m.fy} = ${fmt(r.NbfiRd, 1)} ; N<sub>fi,Ed</sub> = ${fmt(r.NfiEd, 1)} → ${ok(r.NfiEd <= r.NbfiRd)}`, ref: "EN 1993-1-2 §4.2.3.2" }),
    ];
  },
};

TIPOS.curva_parametrica = {
  nombre: "Curva paramétrica de incendio de un compartimento (EN 1991-1-2 Anexo A)",
  norma: "EN 1991-1-2 Anexos A y E",
  campos: [
    { k: "a", t: "num", n: "Ancho del compartimento", u: "m" }, { k: "b", t: "num", n: "Largo del compartimento", u: "m" }, { k: "h", t: "num", n: "Altura libre", u: "m" },
    { k: "nop", t: "num", n: "Número de ventanas", u: "" }, { k: "bop", t: "num", n: "Ancho de cada ventana", u: "m" }, { k: "hop", t: "num", n: "Alto de las ventanas", u: "m" },
    { k: "qfk", t: "num", n: "Carga de fuego característica qf,k (oficinas 511)", u: "MJ/m²" },
    { k: "dq2", t: "num", n: "δq2 por el uso (oficinas 1,0)", u: "" }, { k: "dn", t: "num", n: "δn por medidas activas (sin ellas 1,0)", u: "" },
    { k: "tlimMin", t: "lista", n: "Velocidad de desarrollo del fuego (tlim)", op: ["25", "20", "15"] },
    { k: "rhoS", t: "num", n: "Suelo y techo: densidad", u: "kg/m³" }, { k: "cS", t: "num", n: "Suelo y techo: calor específico", u: "J/kgK" }, { k: "lS", t: "num", n: "Suelo y techo: conductividad", u: "W/mK" },
    { k: "rhoW", t: "num", n: "Paredes: densidad", u: "kg/m³" }, { k: "cW", t: "num", n: "Paredes: calor específico", u: "J/kgK" }, { k: "lW", t: "num", n: "Paredes: conductividad", u: "W/mK" },
  ],
  pasos(d0) {
    const d = { ...d0, tlimMin: Number(d0.tlimMin) }, r = fg.compartimento(d);
    const dentro = (ok) => (ok ? "dentro del rango del método" : "FUERA del rango: el método no es aplicable");
    return [
      num({ titulo: "Carga de fuego de cálculo", simbolo: "q<sub>f,d</sub>", unidad: "MJ/m²", valor: r.qfd, dec: 0,
        formula: "q<sub>f,d</sub> = q<sub>f,k</sub>·δ<sub>q1</sub>·δ<sub>q2</sub>·δ<sub>n</sub> ; δ<sub>q1</sub> interpolado en la Tabla E.1 con A<sub>f</sub>", sustitucion: `A<sub>f</sub> = ${fmt(r.Af, 1)} m² → δ<sub>q1</sub> = ${fmt(r.dq1, 3)} → ${d.qfk}·${fmt(r.dq1, 3)}·${d.dq2}·${d.dn} = ${fmt(r.qfd, 0)} MJ/m²`, ref: "EN 1991-1-2 Anexo E" }),
      num({ titulo: "Absortividad térmica media de los cerramientos", simbolo: "b", unidad: "J/m²s<sup>½</sup>K", valor: r.bm, dec: 0,
        formula: "b<sub>i</sub> = √(ρcλ) ; b = Σb<sub>i</sub>A<sub>i</sub>/(A<sub>t</sub> − A<sub>v</sub>)", sustitucion: `suelo/techo ${fmt(r.bS, 0)} ; paredes ${fmt(r.bW, 0)} ; A<sub>t</sub> = ${fmt(r.At, 2)} ; A<sub>v</sub> = ${fmt(r.Av, 2)} m² → b = ${fmt(r.bm, 0)} (${dentro(r.okB)})`, ref: "EN 1991-1-2 Anexo A(1)" }),
      num({ titulo: "Factor de aberturas", simbolo: "O", unidad: "m<sup>½</sup>", valor: r.O, dec: 4,
        formula: "O = A<sub>v</sub>√h<sub>eq</sub>/A<sub>t</sub> (0,02 ≤ O ≤ 0,20)", sustitucion: `${fmt(r.Av, 2)}·√${d.hop}/${fmt(r.At, 2)} = ${fmt(r.O, 4)} (${dentro(r.okO)})`, ref: "EN 1991-1-2 Anexo A(3)" }),
      num({ titulo: "Factor de tiempo", simbolo: "Γ", unidad: "", valor: r.G, dec: 3,
        formula: "Γ = (O/b)²/(0,04/1160)²", sustitucion: `(${fmt(r.O, 4)}/${fmt(r.bm, 0)})²/(0,04/1160)² = ${fmt(r.G, 3)}`, nota: "Γ = 1 reproduce aproximadamente la curva ISO 834. Más ventanas o paredes más aislantes dan Γ mayor: fuego más rápido y más caliente." }),
      num({ titulo: "Instante del máximo", simbolo: "t<sub>máx</sub>", unidad: "h", valor: r.tmax, dec: 3,
        formula: "q<sub>t,d</sub> = q<sub>f,d</sub>A<sub>f</sub>/A<sub>t</sub> ; t<sub>máx</sub> = máx(0,2·10⁻³q<sub>t,d</sub>/O ; t<sub>lim</sub>)", sustitucion: `q<sub>t,d</sub> = ${fmt(r.qtd, 1)} MJ/m² → máx(${fmt(r.tvent, 3)} ; ${fmt(r.tlim, 3)}) = ${fmt(r.tmax, 3)} h (${fmt(r.tmax * 60, 1)} min) → incendio controlado por ${r.ventilacion ? "la ventilación" : "el combustible"}` }),
      num({ titulo: "Temperatura máxima del gas", simbolo: "θ<sub>máx</sub>", unidad: "°C", valor: r.thMax, dec: 0,
        formula: "t*<sub>máx</sub> = t<sub>máx</sub>·Γ ; θ = 20 + 1325(1 − 0,324e<sup>−0,2t*</sup> − 0,204e<sup>−1,7t*</sup> − 0,472e<sup>−19t*</sup>)", sustitucion: `t*<sub>máx</sub> = ${fmt(r.tsMax, 3)} h → θ<sub>máx</sub> = ${fmt(r.thMax, 0)} °C ; después se enfría a ${fmt(r.vel, 0)} °C por hora de t*`, ref: "EN 1991-1-2 Anexo A(10)" }),
    ];
  },
};

TIPOS.viga_fuego_vuelco = {
  nombre: "Viga con carga puntual y pandeo lateral en situación de incendio (EN 1993-1-2)",
  norma: NORMA_FUEGO,
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil" }, { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Luz", u: "m" }, { k: "c", t: "num", n: "Distancia del apoyo izquierdo a la carga", u: "m" },
    { k: "Gk", t: "num", n: "Carga puntual permanente Gk", u: "kN" }, { k: "Qk", t: "num", n: "Carga puntual variable Qk", u: "kN" },
    { k: "psi", t: "num", n: "ψ de la variable en incendio", u: "" },
    { k: "C1", t: "num", n: "C1 del tramo más largo entre arriostramientos", u: "" },
    ...CAMPOS_FUEGO,
  ],
  pasos(d0) {
    const d = datosFuego(d0), p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), r = fg.vigaFuegoVuelco(p, { ...d, fy: m.fy });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Momento de cálculo en incendio", simbolo: "M<sub>fi,Ed</sub>", unidad: "kNm", valor: r.MfiEd, dec: 1,
        formula: "M<sub>Ed</sub> = F<sub>d</sub>·c·(L − c)/L ; η<sub>fi</sub> = (G + ψQ)/(1,35G + 1,5Q) ; M<sub>fi,Ed</sub> = η<sub>fi</sub>M<sub>Ed</sub>", sustitucion: `F<sub>d</sub> = ${fmt(r.F, 1)} → M<sub>Ed</sub> = ${fmt(r.MEd, 1)} ; η<sub>fi</sub> = ${fmt(r.eta, 3)} → ${fmt(r.MfiEd, 1)} kNm ; V<sub>fi,Ed</sub> = ${fmt(r.VfiEd, 1)} kN`, ref: "EN 1993-1-2 §2.4.2" }),
      num({ titulo: "Momento crítico del tramo sin arriostrar", simbolo: "M<sub>cr</sub>", unidad: "kNm", valor: r.Mcr, dec: 1,
        formula: "M<sub>cr</sub> = C₁·π²EI<sub>z</sub>/L<sub>c</sub>²·√(I<sub>w</sub>/I<sub>z</sub> + L<sub>c</sub>²GI<sub>t</sub>/(π²EI<sub>z</sub>))", sustitucion: `L<sub>c</sub> = ${fmt(r.Lc, 2)} m ; C₁ = ${d.C1} → ${fmt(r.Mcr, 1)} kNm`, ref: "SN003",
        nota: "Arriostrada en los apoyos y bajo la carga: manda el tramo más largo. El momento crítico se calcula a temperatura normal y luego se corrige con k<sub>y,θ</sub>/k<sub>E,θ</sub>." }),
      ...pasosTemperatura(r, d),
      num({ titulo: "Reducción de f<sub>y</sub> y de E", simbolo: "k<sub>y,θ</sub>", unidad: "", valor: r.ky, dec: 3,
        formula: "Tabla 3.1", sustitucion: `θ<sub>a</sub> = ${fmt(r.ta, 0)} °C → k<sub>y,θ</sub> = ${fmt(r.ky, 3)} ; k<sub>E,θ</sub> = ${fmt(r.kE, 3)}`, ref: "EN 1993-1-2 Tabla 3.1",
        nota: "Hasta 400 °C el acero no pierde límite elástico, pero ya pierde rigidez: por eso el pandeo lateral empeora antes que la resistencia." }),
      pasoClaseFuego(r.cl, "flexion"),
      num({ titulo: "Esbeltez a pandeo lateral en incendio", simbolo: "λ̄<sub>LT,θ</sub>", unidad: "", valor: r.lLTt, dec: 3,
        formula: "λ̄<sub>LT</sub> = √(W<sub>y</sub>f<sub>y</sub>/M<sub>cr</sub>) ; λ̄<sub>LT,θ</sub> = λ̄<sub>LT</sub>·√(k<sub>y,θ</sub>/k<sub>E,θ</sub>)", sustitucion: `W = ${r.cl.clase <= 2 ? "W<sub>pl</sub>" : "W<sub>el</sub>"} = ${fmt(r.W / 1e3, 0)} cm³ → λ̄<sub>LT</sub> = ${fmt(r.lLT, 3)} → λ̄<sub>LT,θ</sub> = ${fmt(r.lLTt, 3)}`, ref: "EN 1993-1-2 §4.2.3.3(5)",
        nota: "El SX048 usa W<sub>pl</sub> en la esbeltez aunque la sección es de clase 3 en incendio (λ̄<sub>LT,θ</sub> = 0,522, M = 167,6 kNm). Aquí se usa el mismo módulo que en la resistencia." }),
      num({ titulo: "Coeficiente de pandeo lateral en incendio", simbolo: "χ<sub>LT,fi</sub>", unidad: "", valor: r.chi, dec: 3,
        formula: "α = 0,65√(235/f<sub>y</sub>) ; φ = 0,5(1 + αλ̄ + λ̄²) ; χ = 1/(φ + √(φ² − λ̄²))", sustitucion: `α = ${fmt(r.alfa, 3)} ; φ = ${fmt(r.phi, 3)} → χ<sub>LT,fi</sub> = ${fmt(r.chi, 3)}` }),
      num({ titulo: "Resistencia a pandeo lateral en incendio", simbolo: "M<sub>b,fi,t,Rd</sub>", unidad: "kNm", valor: r.MbfiRd, dec: 1,
        formula: "M<sub>b,fi,Rd</sub> = χ<sub>LT,fi</sub>·W·k<sub>y,θ</sub>·f<sub>y</sub>/γ<sub>M,fi</sub>", sustitucion: `${fmt(r.chi, 3)}·${fmt(r.W / 1e3, 0)}·10³·${fmt(r.ky, 3)}·${m.fy} = ${fmt(r.MbfiRd, 1)} ; M<sub>fi,Ed</sub> = ${fmt(r.MfiEd, 1)} → ${ok(r.MfiEd <= r.MbfiRd)}`, ref: "EN 1993-1-2 §4.2.3.3" }),
      num({ titulo: "Cortante resistente en incendio", simbolo: "V<sub>fi,t,Rd</sub>", unidad: "kN", valor: r.VfiRd, dec: 1,
        formula: "V = k<sub>y,θ</sub>·A<sub>v</sub>f<sub>y</sub>/√3", sustitucion: `${fmt(r.VfiRd, 1)} ; V<sub>fi,Ed</sub> = ${fmt(r.VfiEd, 1)} → ${ok(r.VfiEd <= r.VfiRd)}` }),
    ];
  },
};

TIPOS.viga_cajon_fuego = {
  nombre: "Viga cajón soldada sin proteger en situación de incendio (EN 1993-1-2)",
  norma: NORMA_FUEGO,
  campos: [
    { k: "acero", t: "acero", n: "Acero" },
    { k: "h", t: "num", n: "Canto total h", u: "mm" }, { k: "b", t: "num", n: "Ancho de las alas b", u: "mm" },
    { k: "tf", t: "num", n: "Espesor de las alas tf", u: "mm" }, { k: "tw", t: "num", n: "Espesor de las almas tw", u: "mm" },
    { k: "L", t: "num", n: "Luz", u: "m" }, { k: "gk", t: "num", n: "Carga permanente gk (incluido peso propio)", u: "kN/m" },
    { k: "qk", t: "num", n: "Carga variable qk", u: "kN/m" }, { k: "psi", t: "num", n: "ψ₂ de la variable (nieve bajo 1000 m: 0)", u: "" },
    { k: "tiempo", t: "num", n: "Resistencia exigida (curva ISO 834)", u: "min" },
  ],
  pasos(d) {
    const m = ec3.acero(d.acero, Math.max(d.tf, d.tw)), r = fg.vigaCajonFuego({ ...d, fy: m.fy });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      opc({ titulo: "Clase de la sección en incendio", simbolo: "Clase", valor: r.clase, opciones: [1, 2, 3, 4],
        formula: "ε<sub>fi</sub> = 0,85√(235/f<sub>y</sub>) ; ala interna comprimida c/t ≤ 33ε ; alma en flexión c/t ≤ 72ε (clase 1)", sustitucion: `ε<sub>fi</sub> = ${fmt(r.eps, 3)} ; ala (b − 2t<sub>w</sub>)/t<sub>f</sub> = ${fmt(r.rAla, 1)} vs ${fmt(33 * r.eps, 1)} ; alma ${fmt(r.rAlma, 1)} vs ${fmt(72 * r.eps, 1)}`, ref: "EN 1993-1-2 §4.2.2" }),
      num({ titulo: "Momento en situación de incendio", simbolo: "M<sub>fi,d</sub>", unidad: "kNm", valor: r.MfiEd, dec: 1,
        formula: "M<sub>fi,d</sub> = (g<sub>k</sub> + ψ₂q<sub>k</sub>)·L²/8 (combinación accidental)", sustitucion: `(${d.gk} + ${d.psi}·${d.qk})·${d.L}²/8 = ${fmt(r.MfiEd, 1)} kNm`, ref: "EN 1991-1-2 §4.3",
        nota: "Con ψ₂ = 0 la nieve no actúa durante el incendio: solo queda el peso." }),
      num({ titulo: "Factor de sección", simbolo: "A<sub>m</sub>/V", unidad: "m⁻¹", valor: r.AmV, dec: 1,
        formula: d.tf === d.tw ? "Cajón de espesor constante: A<sub>m</sub>/V = 1/t" : "A<sub>m</sub>/V = 2(b + h)/A", sustitucion: `${fmt(r.AmV, 1)} m⁻¹`, ref: "EN 1993-1-2 Tabla 4.2",
        nota: "Las chapas gruesas se calientan despacio: 40 m⁻¹ es un factor de sección muy bajo comparado con un IPE (unos 190)." }),
      info({ titulo: `Temperatura del acero a los ${d.tiempo} min`, simbolo: "θ<sub>a</sub>", unidad: "°C", valor: r.ta, dec: 0, tol: 0.02,
        formula: "Δθ<sub>a</sub> = (A<sub>m</sub>/V)/(c<sub>a</sub>ρ<sub>a</sub>)·ḣ<sub>net</sub>·Δt (k<sub>sh</sub> = 1 en secciones cerradas)", sustitucion: `Paso a paso con Δt = 5 s → gas ${fmt(r.tg, 0)} °C, acero ${fmt(r.ta, 0)} °C`, ref: "EN 1993-1-2 §4.2.5.1",
        nota: "El SX036 obtiene 646 °C; sus primeros incrementos de la tabla no cuadran con la fórmula (parecen usar otro c<sub>a</sub>). Aquí se aplica la fórmula tal cual, como en el resto de fichas." }),
      num({ titulo: "Grado de utilización", simbolo: "μ₀", unidad: "", valor: r.mu0, dec: 3,
        formula: "μ₀ = M<sub>fi,d</sub>/M<sub>fi,Rd,0</sub> ; M<sub>fi,Rd,0</sub> = W<sub>pl</sub>f<sub>y</sub> (a 20 °C)", sustitucion: `W<sub>pl</sub> = ${fmt(r.Wpl / 1e3, 0)} cm³ → M<sub>fi,Rd,0</sub> = ${fmt(r.Mfi0, 1)} → μ₀ = ${fmt(r.mu0, 3)}`, ref: "EN 1993-1-2 §4.2.4" }),
      num({ titulo: "Temperatura crítica", simbolo: "θ<sub>a,cr</sub>", unidad: "°C", valor: r.tcr, dec: 0,
        formula: "θ<sub>cr</sub> = 39,19·ln[1/(0,9674μ₀<sup>3,833</sup>) − 1] + 482", sustitucion: `${fmt(r.tcr, 0)} °C ; θ<sub>a</sub> = ${fmt(r.ta, 0)} °C → ${ok(r.ta <= r.tcr)}`, ref: "EN 1993-1-2 §4.2.4 (4.22)" }),
      num({ titulo: "Momento resistente en incendio", simbolo: "M<sub>fi,t,Rd</sub>", unidad: "kNm", valor: r.MfiRd, dec: 1, tol: 0.02,
        formula: "M<sub>fi,Rd</sub> = k<sub>y,θ</sub>·W<sub>pl</sub>f<sub>y</sub>/(κ₁κ₂), κ₁ = κ₂ = 1", sustitucion: `k<sub>y,θ</sub> = ${fmt(r.ky, 3)} → ${fmt(r.MfiRd, 1)} kNm ; M<sub>fi,d</sub> = ${fmt(r.MfiEd, 1)} → ${ok(r.MfiEd <= r.MfiRd)}`, ref: "EN 1993-1-2 §4.2.3.3",
        nota: "Las dos comprobaciones (temperatura y resistencia) son equivalentes y deben dar el mismo veredicto." }),
    ];
  },
};

TIPOS.losa_mixta_fuego = {
  nombre: "Losa mixta en situación de incendio (EN 1994-1-2 Anexo D)",
  norma: "EN 1994-1-2 Anexo D · hormigón de densidad normal · γ<sub>M,fi</sub> = 1,0",
  campos: [
    { k: "tiempo", t: "lista", n: "Resistencia exigida", op: ["60", "90", "120"] },
    { k: "L", t: "num", n: "Luz (biapoyada)", u: "m" }, { k: "g", t: "num", n: "Carga permanente total", u: "kN/m²" },
    { k: "q", t: "num", n: "Sobrecarga de uso", u: "kN/m²" }, { k: "psi", t: "num", n: "ψ de la sobrecarga en incendio", u: "" },
    { k: "ht", t: "num", n: "Canto total de la losa ht", u: "mm" }, { k: "h1", t: "num", n: "Canto de hormigón sobre la chapa h1", u: "mm" },
    { k: "h2", t: "num", n: "Canto de la chapa h2", u: "mm" },
    { k: "l1", t: "num", n: "Ancho del nervio arriba l1", u: "mm" }, { k: "l2", t: "num", n: "Ancho del nervio abajo l2", u: "mm" }, { k: "l3", t: "num", n: "Ancho del ala superior de la chapa l3", u: "mm" },
    { k: "fyp", t: "num", n: "Chapa: límite elástico", u: "N/mm²" },
    { k: "Ainf", t: "num", n: "Chapa por nervio: área del ala inferior", u: "mm²" }, { k: "Aalma", t: "num", n: "Chapa por nervio: área de las almas", u: "mm²" }, { k: "Asup", t: "num", n: "Chapa por nervio: área del ala superior", u: "mm²" },
    { k: "phiBar", t: "num", n: "Diámetro de la barra en cada nervio", u: "mm" }, { k: "fyBar", t: "num", n: "Límite elástico de la barra", u: "N/mm²" },
    { k: "u1", t: "num", n: "Barra: distancia u1 al alma", u: "mm" }, { k: "u2", t: "num", n: "Barra: distancia u2 al otro alma", u: "mm" }, { k: "u3", t: "num", n: "Barra: distancia u3 al ala inferior", u: "mm" },
    { k: "alfa", t: "num", n: "Ángulo del alma de la chapa", u: "°" }, { k: "fc", t: "num", n: "Hormigón fck", u: "N/mm²" },
  ],
  pasos(d0) {
    const d = { ...d0, tiempo: Number(d0.tiempo) }, r = fg.losaMixtaFuego(d), ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const pp = r.partes;
    return [
      num({ titulo: "Momento de cálculo en incendio", simbolo: "M<sub>fi,d</sub>", unidad: "kNm/m", valor: r.MfiEd, dec: 2,
        formula: "M<sub>Ed</sub> = (1,35g + 1,5q)L²/8 ; η<sub>fi</sub> = (g + ψq)/(1,35g + 1,5q)", sustitucion: `M<sub>Ed</sub> = ${fmt(r.MEd, 2)} ; η<sub>fi</sub> = ${fmt(r.eta, 3)} → M<sub>fi,d</sub> = ${fmt(r.MfiEd, 2)} kNm/m`, ref: "EN 1994-1-2 §2.4.2" }),
      num({ titulo: "Factor geométrico del nervio", simbolo: "A/L<sub>r</sub>", unidad: "mm", valor: r.ArL, dec: 1,
        formula: "A/L<sub>r</sub> = h₂(l₁ + l₂)/2 / [l₂ + 2√(h₂² + ((l₁ − l₂)/2)²)]", sustitucion: `${fmt(r.ArL, 1)} mm`, ref: "EN 1994-1-2 Anexo D",
        nota: "Es el equivalente al factor de sección de un perfil: área de hormigón del nervio entre superficie expuesta. Cuanto mayor, más lento se calienta." }),
      num({ titulo: "Factor de vista del ala superior", simbolo: "Φ", unidad: "", valor: r.phi, dec: 3,
        formula: "Φ = [√(h₂² + (l₃ + (l₁ − l₂)/2)²) − √(h₂² + ((l₁ − l₂)/2)²)]/l₃", sustitucion: `${fmt(r.phi, 3)}`, nota: "Mide cuánto «ve» el fuego el ala superior de la chapa, escondida en el fondo de la greca." }),
      num({ titulo: "Aislamiento térmico (criterio I)", simbolo: "t<sub>i</sub>", unidad: "min", valor: r.ti, dec: 1,
        formula: "t<sub>i</sub> = a₀ + a₁h₁ + a₂Φ + a₃A/L<sub>r</sub> + a₄/l₃ + a₅(A/L<sub>r</sub>)/l₃ (Tabla D.1)", sustitucion: `${fmt(r.ti, 1)} min ≥ ${d.tiempo} min → ${ok(r.ti >= d.tiempo)}`, ref: "EN 1994-1-2 D.1",
        nota: "La cara superior no debe calentarse más de 140 °C de media: depende sobre todo del espesor h₁ de hormigón." }),
      num({ titulo: "Temperaturas de la chapa", simbolo: "θ<sub>a</sub> ala sup.", unidad: "°C", valor: pp[2].t, dec: 0,
        formula: "θ = b₀ + b₁/l₃ + b₂A/L<sub>r</sub> + b₃Φ + b₄Φ² (Tabla D.2)", sustitucion: `ala inferior ${fmt(pp[0].t, 0)} °C ; alma ${fmt(pp[1].t, 0)} °C ; ala superior ${fmt(pp[2].t, 0)} °C`, ref: "EN 1994-1-2 D.2" }),
      num({ titulo: "Temperatura de la armadura del nervio", simbolo: "θ<sub>s</sub>", unidad: "°C", valor: r.tBar, dec: 0,
        formula: "1/√z = 1/√u₁ + 1/√u₂ + 1/√u₃ ; θ = c₀ + c₁u₃/h₂ + c₂√z... (Tabla D.3)", sustitucion: `√z = ${fmt(r.zz, 3)} → θ<sub>s</sub> = ${fmt(r.tBar, 0)} °C`, ref: "EN 1994-1-2 D.2",
        nota: "La barra, metida en el nervio, queda mucho más fría que la chapa: por eso en incendio es la que sostiene la losa." }),
      num({ titulo: "Fuerza de tracción resistente por nervio", simbolo: "ΣZ", unidad: "kN", valor: r.Ztot, dec: 2,
        formula: "Z<sub>i</sub> = A<sub>i</sub>·k<sub>θ,i</sub>·f<sub>y,i</sub> (chapa: k<sub>0,2p,θ</sub> Tabla E.1 EN 1993-1-2 ; barra estirada en frío: Tabla 3.4 EN 1994-1-2)",
        sustitucion: pp.map((p) => `${p.n.toLowerCase()} ${fmt(p.k, 3)}·${fmt(p.A, 1)}·${p.fy} = ${fmt(p.Z, 2)}`).join(" ; ") + ` → ΣZ = ${fmt(r.Ztot, 2)} kN` ,
        nota: "Para la barra, el SX037 toma k = 0,930 a 364 °C; con la Tabla 3.4 (0,94 a 400 °C, la misma que usa el SX040) sale 0,962 y M<sub>fi,Rd</sub> unos 0,6 kNm/m mayor." }),
      num({ titulo: "Momento resistente en incendio", simbolo: "M<sub>fi,Rd</sub>", unidad: "kNm/m", valor: r.MfiRd, dec: 2,
        formula: "z<sub>pl</sub> = ΣZ/(0,85·f<sub>c</sub>·(l₁ + l₃)) ; M = ΣZ<sub>i</sub>z<sub>i</sub> − ΣZ·z<sub>pl</sub>/2 (por nervio, desde la cara superior)", sustitucion: `z<sub>pl</sub> = ${fmt(r.zpl, 2)} mm → ${fmt(r.Mnerv, 3)} kNm por nervio / ${fmt(r.paso / 1000, 3)} m = ${fmt(r.MfiRd, 2)} ; M<sub>fi,d</sub> = ${fmt(r.MfiEd, 2)} → ${ok(r.MfiEd <= r.MfiRd)}`, ref: "EN 1994-1-2 §4.3.1" }),
    ];
  },
};

TIPOS.viga_embebida_fuego = {
  nombre: "Viga mixta con perfil parcialmente embebido en incendio (EN 1994-1-2 Anexo F)",
  norma: "EN 1994-1-2 §4.3.4.3 y Anexo F · γ<sub>M,fi</sub> = 1,0",
  campos: [
    { k: "tiempo", t: "lista", n: "Resistencia exigida", op: ["30", "60", "90", "120", "180"] },
    { k: "perfil", t: "perfil", n: "Perfil" }, { k: "acero", t: "acero", n: "Acero del perfil" },
    { k: "L", t: "num", n: "Luz (biapoyada)", u: "m" }, { k: "gk", t: "num", n: "Carga permanente gk", u: "kN/m" },
    { k: "qk", t: "num", n: "Carga variable qk", u: "kN/m" }, { k: "psi", t: "num", n: "ψ₂ (almacén 0,8)", u: "" },
    { k: "hc", t: "num", n: "Canto de la losa hc", u: "mm" }, { k: "beff", t: "num", n: "Ancho eficaz de la losa", u: "mm" },
    { k: "hpRe", t: "num", n: "Canto de la chapa si es de perfil reentrante (0 si no)", u: "mm" },
    { k: "fc", t: "num", n: "Hormigón fck", u: "N/mm²" }, { k: "bc", t: "num", n: "Ancho del hormigón entre alas bc", u: "mm" },
    { k: "As", t: "num", n: "Armadura del embebido: área total", u: "mm²" }, { k: "fys", t: "num", n: "Armadura: límite elástico", u: "N/mm²" },
    { k: "u1", t: "num", n: "Armadura: distancia u1 al ala inferior", u: "mm" }, { k: "us1", t: "num", n: "Armadura: distancia us1 al borde del hormigón", u: "mm" },
  ],
  pasos(d0) {
    const d = { ...d0, tiempo: Number(d0.tiempo) }, p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), r = fg.vigaEmbebidaFuego(p, { ...d, fy: m.fy });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE"), R = d.tiempo;
    return [
      num({ titulo: "Momento de cálculo en incendio", simbolo: "M<sub>fi,d</sub>", unidad: "kNm", valor: r.MfiEd, dec: 1,
        formula: "M<sub>fi,d</sub> = (g<sub>k</sub> + ψ₂q<sub>k</sub>)·L²/8", sustitucion: `(${d.gk} + ${d.psi}·${d.qk})·${d.L}²/8 = ${fmt(r.MfiEd, 1)} kNm`, ref: "EN 1991-1-2 §4.3" }),
      info({ titulo: "Dimensiones mínimas para usar el método", simbolo: "h·b<sub>c</sub>", unidad: "mm²", valor: p.h * Math.min(p.b, d.bc), dec: 0,
        formula: `R${R}: h<sub>c</sub> ≥ ${r.hcMin} ; h y b<sub>c</sub> ≥ ${r.hMin} ; h·b<sub>c</sub> ≥ ${r.AMin} mm² (Tablas 4.8 y F.8)`, sustitucion: `h<sub>c</sub> = ${d.hc} ; h = ${p.h} ; b<sub>c</sub> = ${Math.min(p.b, d.bc)} ; h·b<sub>c</sub> = ${fmt(p.h * Math.min(p.b, d.bc), 0)} → ${r.okMin ? "se puede aplicar" : "NO se puede aplicar este método"}` }),
      num({ titulo: "Canto útil de la losa en incendio", simbolo: "h<sub>c,h</sub>", unidad: "mm", valor: r.hch, dec: 0,
        formula: "h<sub>c,h</sub> = h<sub>c</sub> − máx(h<sub>c,fi</sub> ; h<sub>p</sub> si la chapa es reentrante) (Tabla F.1)", sustitucion: `${d.hc} − máx(${({ 30: 10, 60: 20, 90: 30, 120: 40, 180: 55 })[R]} ; ${d.hpRe}) = ${fmt(r.hch, 0)} mm`, ref: "EN 1994-1-2 F.1" }),
      num({ titulo: "Ancho útil del ala superior", simbolo: "b<sub>fi,u</sub>", unidad: "mm", valor: r.bfiu, dec: 1,
        formula: "b<sub>fi</sub> = e<sub>f</sub>/2 + Δ(R) + (b − b<sub>c</sub>)/2 ; b<sub>fi,u</sub> = b − 2b<sub>fi</sub> (Tabla F.2)", sustitucion: `b<sub>fi</sub> = ${fmt(r.bfi, 1)} → ${fmt(r.bfiu, 1)} mm` }),
      num({ titulo: "Altura de la parte inferior del alma", simbolo: "h<sub>l</sub>", unidad: "mm", valor: r.hl, dec: 1,
        formula: "h<sub>l</sub> = a₁/b<sub>c</sub> + a₂e<sub>w</sub>/(b<sub>c</sub>h) ≥ h<sub>l,mín</sub> (Tabla F.3)", sustitucion: `${fmt(r.hl, 1)} mm ; por encima de ella el alma conserva f<sub>y</sub>`,
        nota: "En esa franja el límite elástico baja linealmente desde f<sub>y</sub> hasta k<sub>a</sub>f<sub>y</sub> en el ala inferior." }),
      num({ titulo: "Reducción del ala inferior", simbolo: "k<sub>a</sub>", unidad: "", valor: r.ka, dec: 3,
        formula: "a₀ = 0,018e<sub>f</sub> + 0,7 ; k<sub>a</sub> = (c₁ − c₂/b<sub>c</sub> + h/(c₃b<sub>c</sub>))·a₀ entre límites (Tabla F.4)", sustitucion: `a₀ = ${fmt(r.a0, 3)} → ${fmt(r.ka0, 3)} → k<sub>a</sub> = ${fmt(r.ka, 3)}`,
        nota: "El ala inferior, expuesta directamente, conserva solo una pequeña fracción de su resistencia." }),
      num({ titulo: "Reducción de las barras del embebido", simbolo: "k<sub>r</sub>", unidad: "", valor: r.kr, dec: 3,
        formula: "u = 1/(1/u₁ + 1/u<sub>s1</sub> + 1/(b<sub>c</sub> − e<sub>w</sub> − u<sub>s1</sub>)) ; k<sub>r</sub> = (u·a₃ + a₄)a₅/√(A<sub>m</sub>/V) (Tabla F.5)", sustitucion: `u = ${fmt(r.u, 2)} mm ; A<sub>m</sub>/V = ${fmt(r.Am / r.V * 1000, 1)} m⁻¹ → k<sub>r</sub> = ${fmt(r.kr, 3)}` }),
      num({ titulo: "Suma de tracciones del acero", simbolo: "ΣT", unidad: "kN", valor: r.sumT, dec: 1,
        formula: "T = ala sup. + alma sup. + alma inf. (media (1 + k<sub>a</sub>)/2) + ala inf. (k<sub>a</sub>) + barras (k<sub>r</sub>)", sustitucion: `${fmt(r.T.fu, 1)} + ${fmt(r.T.wu, 1)} + ${fmt(r.T.wl, 1)} + ${fmt(r.T.fl, 1)} + ${fmt(r.T.r, 1)} = ${fmt(r.sumT, 1)} kN ; losa C<sub>c</sub> = ${fmt(r.Cc, 0)} kN → eje neutro ${r.enLosa ? "en la losa" : "en el perfil (la ficha lo simplifica)"}` }),
      num({ titulo: "Momento resistente en incendio", simbolo: "M<sub>fi,Rd</sub>", unidad: "kNm", valor: r.MfiRd, dec: 1,
        formula: "z<sub>pl</sub> = ΣT/(0,85f<sub>c</sub>b<sub>eff</sub>) ; M = ΣT<sub>i</sub>·z<sub>i</sub> (brazos desde el centro del bloque comprimido)", sustitucion: `z<sub>pl</sub> = ${fmt(r.zpl, 1)} mm → M<sub>fi,Rd</sub> = ${fmt(r.MfiRd, 1)} ; M<sub>fi,d</sub> = ${fmt(r.MfiEd, 1)} → ${ok(r.okMin && r.MfiEd <= r.MfiRd)}`, ref: "EN 1994-1-2 F.1" }),
    ];
  },
};

TIPOS.pilar_embebido_fuego = {
  nombre: "Pilar mixto con perfil parcialmente embebido en incendio (EN 1994-1-2 Anexo G)",
  norma: "EN 1994-1-2 §4.3.5 y Anexo G · pandeo respecto al eje débil · curva c",
  campos: [
    { k: "tiempo", t: "lista", n: "Resistencia exigida", op: ["30", "60", "90", "120"] },
    { k: "perfil", t: "perfil", n: "Perfil (HEB, HEM…)" }, { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Altura de la planta", u: "m" }, { k: "kL", t: "lista", n: "Lθ/L (0,5 planta intermedia, 0,7 última)", op: ["0.5", "0.7"] },
    { k: "Gk", t: "num", n: "Axil permanente Gk", u: "kN" }, { k: "Qk", t: "num", n: "Axil variable Qk", u: "kN" }, { k: "psi", t: "num", n: "ψ₂ (oficinas 0,3)", u: "" },
    { k: "fc", t: "num", n: "Hormigón fck", u: "N/mm²" },
    { k: "nBar", t: "num", n: "Número de barras", u: "" }, { k: "phiBar", t: "num", n: "Diámetro de las barras", u: "mm" }, { k: "fs", t: "num", n: "Límite elástico de las barras", u: "N/mm²" },
    { k: "u1", t: "num", n: "Barra: distancia u1 al ala", u: "mm" }, { k: "u2", t: "num", n: "Barra: distancia u2 al borde del hormigón", u: "mm" },
  ],
  pasos(d0) {
    const d = { ...d0, tiempo: Number(d0.tiempo), kL: Number(d0.kL) }, p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), r = fg.pilarEmbebidoFuego(p, { ...d, fy: m.fy });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE"), R = d.tiempo;
    return [
      num({ titulo: "Axil en situación de incendio", simbolo: "N<sub>fi,d</sub>", unidad: "kN", valor: r.NfiEd, dec: 1,
        formula: "N<sub>fi,d</sub> = G<sub>k</sub> + ψ₂Q<sub>k</sub>", sustitucion: `${d.Gk} + ${d.psi}·${d.Qk} = ${fmt(r.NfiEd, 1)} kN`, ref: "EN 1991-1-2 §4.3" }),
      info({ titulo: "Campo de aplicación del método", simbolo: "A<sub>s</sub>/(A<sub>c</sub> + A<sub>s</sub>)", unidad: "%", valor: r.rho * 100, dec: 2,
        formula: "l<sub>θ</sub> ≤ 13,5b ; 230 ≤ h, b ≤ 1100 mm ; 1 % ≤ cuantía ≤ 6 % ; R ≤ 120", sustitucion: `l<sub>θ</sub> = ${fmt(r.lth, 0)} mm ; cuantía ${fmt(r.rho * 100, 2)} % → ${r.okApl ? "se puede aplicar" : "NO se puede aplicar"}`, ref: "EN 1994-1-2 G.6(5)" }),
      num({ titulo: "Alas: temperatura media", simbolo: "θ<sub>f,t</sub>", unidad: "°C", valor: r.tf, dec: 0,
        formula: "A<sub>m</sub>/V = 2(h + b)/(hb) ; θ<sub>f</sub> = θ<sub>o,t</sub> + k<sub>t</sub>·A<sub>m</sub>/V (Tabla G.1)", sustitucion: `A<sub>m</sub>/V = ${fmt(r.AmV, 1)} m⁻¹ → θ<sub>f</sub> = ${fmt(r.tf, 0)} °C → k<sub>y</sub> = ${fmt(r.kyf, 3)} ; k<sub>E</sub> = ${fmt(r.kEf, 3)}`, ref: "EN 1994-1-2 G.2",
        nota: "Las alas son lo único del pilar que ve el fuego directamente: llegan a unos 800 °C y apenas aportan." }),
      num({ titulo: "Aporte de las alas", simbolo: "N<sub>fi,pl,f</sub>", unidad: "kN", valor: r.Nf, dec: 1,
        formula: "N = 2b·e<sub>f</sub>·k<sub>y,θ</sub>f<sub>y</sub> ; (EI)<sub>f</sub> = k<sub>E,θ</sub>E<sub>a</sub>e<sub>f</sub>b³/6", sustitucion: `${fmt(r.Nf, 1)} kN ; (EI)<sub>f</sub> = ${fmt(r.EIf / 1e9, 3)}·10⁹ kNmm²` }),
      num({ titulo: "Aporte del alma", simbolo: "N<sub>fi,pl,w</sub>", unidad: "kN", valor: r.Nw, dec: 1,
        formula: "h<sub>w,fi</sub> = 0,5(h − 2e<sub>f</sub>)(1 − √(1 − 0,16H<sub>t</sub>/h)) ; f<sub>y,w,t</sub> = f<sub>y</sub>√(1 − 0,16H<sub>t</sub>/h) (Tabla G.2)", sustitucion: `H<sub>t</sub> = ${r.Ht} → h<sub>w,fi</sub> = ${fmt(r.hwfi, 1)} mm ; f<sub>y,w,t</sub> = ${fmt(r.fyw, 1)} → ${fmt(r.Nw, 1)} kN`, ref: "EN 1994-1-2 G.3" }),
      num({ titulo: "Aporte del hormigón", simbolo: "N<sub>fi,pl,c</sub>", unidad: "kN", valor: r.Nc, dec: 1,
        formula: "Se descarta un borde b<sub>c,fi</sub> (Tabla G.3) ; θ<sub>c</sub> de la Tabla G.4 → k<sub>c,θ</sub> ; N = 0,86[(h − 2e<sub>f</sub> − 2b<sub>c,fi</sub>)(b − e<sub>w</sub> − 2b<sub>c,fi</sub>) − A<sub>s</sub>]k<sub>c,θ</sub>f<sub>c</sub>", sustitucion: `b<sub>c,fi</sub> = ${fmt(r.bcfi, 1)} mm ; θ<sub>c</sub> = ${fmt(r.tc, 0)} °C ; k<sub>c</sub> = ${fmt(r.kc, 3)} → ${fmt(r.Nc, 1)} kN ; E<sub>c,sec</sub> = ${fmt(r.Ecsec, 0)} N/mm²`, ref: "EN 1994-1-2 G.4" }),
      num({ titulo: "Aporte de las barras", simbolo: "N<sub>fi,pl,s</sub>", unidad: "kN", valor: r.Ns, dec: 1,
        formula: "u = √(u₁u₂) ; k<sub>y,t</sub> y k<sub>E,t</sub> de las Tablas G.5 y G.6 ; N = A<sub>s</sub>k<sub>y,t</sub>f<sub>s</sub>", sustitucion: `u = ${fmt(r.u, 1)} mm → k<sub>y,t</sub> = ${fmt(r.kys, 3)} ; k<sub>E,t</sub> = ${fmt(r.kEs, 3)} → ${fmt(r.Ns, 1)} kN`, ref: "EN 1994-1-2 G.5" }),
      num({ titulo: "Rigidez eficaz en incendio", simbolo: "(EI)<sub>fi,eff,z</sub>", unidad: "10⁹ kNmm²", valor: r.EIeff / 1e9, dec: 3,
        formula: "(EI)<sub>eff</sub> = φ<sub>f</sub>(EI)<sub>f</sub> + φ<sub>w</sub>(EI)<sub>w</sub> + φ<sub>c</sub>(EI)<sub>c</sub> + φ<sub>s</sub>(EI)<sub>s</sub> (Tabla G.7)", sustitucion: `φ = ${r.phis.join(" / ")} ; (EI)<sub>c</sub> = ${fmt(r.EIc / 1e9, 3)} ; (EI)<sub>s</sub> = ${fmt(r.EIs / 1e9, 3)} → ${fmt(r.EIeff / 1e9, 3)}·10⁹ kNmm²` }),
      num({ titulo: "Esbeltez en incendio", simbolo: "λ̄<sub>θ</sub>", unidad: "", valor: r.lam, dec: 3,
        formula: "N<sub>fi,pl</sub> = ΣN ; N<sub>cr</sub> = π²(EI)<sub>eff</sub>/l<sub>θ</sub>² ; λ̄<sub>θ</sub> = √(N<sub>fi,pl</sub>/N<sub>cr</sub>)", sustitucion: `N<sub>fi,pl</sub> = ${fmt(r.Npl, 1)} ; N<sub>cr</sub> = ${fmt(r.Ncr, 0)} kN → λ̄<sub>θ</sub> = ${fmt(r.lam, 3)}`, ref: "EN 1994-1-2 G.6" }),
      num({ titulo: "Resistencia a pandeo en incendio", simbolo: "N<sub>fi,Rd,z</sub>", unidad: "kN", valor: r.NfiRd, dec: 1, tol: 0.015,
        formula: "χ<sub>z</sub> con la curva c (α = 0,49) ; N<sub>fi,Rd</sub> = χ<sub>z</sub>N<sub>fi,pl,Rd</sub>", sustitucion: `χ<sub>z</sub> = ${fmt(r.chi, 3)} → ${fmt(r.NfiRd, 1)} ; N<sub>fi,d</sub> = ${fmt(r.NfiEd, 1)} → ${ok(r.okApl && r.NfiEd <= r.NfiRd)}`,
        nota: "Con las tablas de la §4.2.3.3 este pilar no pasaría (pide un 4 % de armadura): el método de cálculo simple es menos conservador." }),
    ];
  },
};

const capasTubo = (d) => { const n = 8, di = d.b - 2 * d.t, e = di / 2 / n; return Array.from({ length: n }, (_, i) => [2 * e * (i + 1), 2 * e * i, Number(d["th" + (i + 1)])]); };
TIPOS.tubo_relleno_fuego = {
  nombre: "Pilar de tubo cuadrado relleno de hormigón en incendio (EN 1994-1-2 Anexo H)",
  norma: "EN 1994-1-2 Anexo H · γ<sub>M,fi</sub> = 1,0 · temperaturas por capas de un cálculo térmico",
  campos: [
    { k: "tiempo", t: "lista", n: "Resistencia exigida", op: ["30", "60", "90", "120"] },
    { k: "b", t: "num", n: "Lado del tubo", u: "mm" }, { k: "t", t: "num", n: "Espesor del tubo", u: "mm" },
    { k: "Aa", t: "num", n: "Área del tubo (catálogo)", u: "mm²" }, { k: "Ia", t: "num", n: "Inercia del tubo (catálogo)", u: "cm⁴" },
    { k: "acero", t: "acero", n: "Acero del tubo" }, { k: "fc", t: "num", n: "Hormigón fc", u: "N/mm²" },
    { k: "nBar", t: "num", n: "Número de barras (estiradas en frío)", u: "" }, { k: "phiBar", t: "num", n: "Diámetro de las barras", u: "mm" }, { k: "fsy", t: "num", n: "Límite elástico de las barras", u: "N/mm²" },
    { k: "capaBar", t: "lista", n: "Capa en la que están las barras (1 centro … 8 borde)", op: ["5", "6", "7"] },
    { k: "Lth", t: "num", n: "Longitud de pandeo en incendio", u: "m" }, { k: "NfiEd", t: "num", n: "Axil de cálculo en incendio", u: "kN" },
    { k: "tAcero", t: "num", n: "Temperatura del tubo", u: "°C" },
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ k: "th" + i, t: "num", n: `Temperatura de la capa ${i}${i === 1 ? " (centro)" : i === 8 ? " (junto al tubo)" : ""}`, u: "°C" })),
  ],
  pasos(d0) {
    const m = ec3.acero(d0.acero, d0.t), d = { ...d0, capaBar: Number(d0.capaBar), fay: m.fy, capas: capasTubo(d0) };
    const r = fg.tuboRellenoFuego(d), ok = (x) => (x ? "CUMPLE" : "NO CUMPLE"), c8 = r.capas[7], cb = r.capas[d.capaBar - 1];
    return [
      info({ titulo: "Campo de aplicación del Anexo H", simbolo: "A<sub>s</sub>/A<sub>c</sub>", unidad: "%", valor: r.rho * 100, dec: 2,
        formula: "l<sub>θ</sub> ≤ 4,5 m ; 140 ≤ b ≤ 400 mm ; C20/25 a C40/50 ; cuantía ≤ 5 % ; R ≤ 120", sustitucion: `l<sub>θ</sub> = ${d.Lth} m ; b = ${d.b} ; cuantía ${fmt(r.rho * 100, 2)} % → ${r.okApl ? "se puede aplicar" : "NO se puede aplicar"}`, ref: "EN 1994-1-2 H.5" }),
      num({ titulo: "Tubo de acero a su temperatura", simbolo: "f<sub>ay,θ</sub>", unidad: "N/mm²", valor: r.tubo.fay, dec: 1,
        formula: "f<sub>ap,θ</sub> = k<sub>p,θ</sub>f<sub>y</sub> ; f<sub>ay,θ</sub> = k<sub>y,θ</sub>f<sub>y</sub> ; E<sub>a,θ</sub> = k<sub>E,θ</sub>E<sub>a</sub>", sustitucion: `θ = ${d.tAcero} °C → f<sub>ap</sub> = ${fmt(r.tubo.fap, 1)} ; f<sub>ay</sub> = ${fmt(r.tubo.fay, 1)} ; E = ${fmt(r.tubo.E, 0)} N/mm²`, ref: "EN 1993-1-2 Tabla 3.1",
        nota: "El tubo, a más de 900 °C, apenas aporta: casi todo lo resiste el hormigón del interior." }),
      num({ titulo: "Barras a su temperatura", simbolo: "f<sub>sy,θ</sub>", unidad: "N/mm²", valor: r.barra.fay, dec: 1,
        formula: "Barras estiradas en frío: k<sub>y</sub>, k<sub>p</sub>, k<sub>E</sub> de la Tabla 3.4", sustitucion: `capa ${d.capaBar} a ${fmt(r.tBar, 0)} °C → f<sub>sp</sub> = ${fmt(r.barra.fap, 1)} ; f<sub>sy</sub> = ${fmt(r.barra.fay, 1)} ; E = ${fmt(r.barra.E, 0)} N/mm²`, ref: "EN 1994-1-2 Tabla 3.4" }),
      num({ titulo: "Hormigón de la capa exterior", simbolo: "f<sub>c,θ</sub>", unidad: "N/mm²", valor: c8.fc, dec: 2,
        formula: "f<sub>c,θ</sub> = k<sub>c,θ</sub>f<sub>c</sub> ; ε<sub>cu,θ</sub> de la Tabla 3.3", sustitucion: r.capas.map((c, i) => `${i + 1}: ${fmt(c.fc, 1)}`).join(" · ") + ` N/mm² (de dentro a fuera)`, ref: "EN 1994-1-2 Tabla 3.3" }),
      num({ titulo: "Arranque con ε = 0,0005", simbolo: "N<sub>fi,cr</sub>", unidad: "kN", valor: r.ini.Ncr, dec: 0, tol: 0.01,
        formula: "N<sub>fi,cr</sub> = π²(E<sub>a,θ,σ</sub>I<sub>a</sub> + ΣE<sub>c,θ,σ</sub>I<sub>c</sub> + E<sub>s,θ,σ</sub>I<sub>s</sub>)/l<sub>θ</sub>² con los módulos tangentes ; N<sub>fi,pl</sub> = ΣAσ", sustitucion: `N<sub>fi,cr</sub> = ${fmt(r.ini.Ncr, 0)} kN ; N<sub>fi,pl</sub> = ${fmt(r.ini.Npl, 0)} kN`, ref: "EN 1994-1-2 H.3",
        nota: "Con poca deformación la rigidez es alta pero las tensiones son bajas. Al aumentar ε, N<sub>fi,cr</sub> baja y N<sub>fi,pl</sub> sube." }),
      num({ titulo: "Resistencia a pandeo en incendio", simbolo: "N<sub>fi,Rd</sub>", unidad: "kN", valor: r.NfiRd, dec: 0, tol: 0.03,
        formula: "Se aumenta ε hasta que N<sub>fi,cr</sub> = N<sub>fi,pl,Rd</sub> ; ese valor es N<sub>fi,Rd</sub>", sustitucion: `ε = ${fmt(r.sol.eps * 1000, 3)}‰ → N<sub>fi,Rd</sub> = ${fmt(r.NfiRd, 0)} kN ; N<sub>fi,Ed</sub> = ${fmt(d.NfiEd, 0)} → ${ok(r.okApl && d.NfiEd <= r.NfiRd)}`, ref: "EN 1994-1-2 H.3",
        nota: "El SX040 tabula a mano y da 1675 kN. Aquí se busca el cruce exacto; la ficha admite un 3 % de diferencia." }),
    ];
  },
};

// ---------- Perfiles tubulares SHS/RHS ----------
const CAMPO_TUBO = [
  { k: "perfil", t: "lista", n: "Tubo (h×b×t en mm)", op: tb.listaTubos() },
  { k: "conformado", t: "bool", n: "Conformado en frío (EN 10219) en lugar de acabado en caliente (EN 10210)" },
];
const pasoClaseTubo = (c, p, modo, fi = false) => opc({ titulo: `Clase del tubo${fi ? " en incendio" : ""}`, simbolo: "Clase", valor: c.clase, opciones: [1, 2, 3, 4],
  formula: `c = lado − 3t ; ${fi ? "ε<sub>fi</sub> = 0,85√(235/f<sub>y</sub>)" : "ε = √(235/f<sub>y</sub>)"} ; compresión c/t ≤ 33ε / 38ε / 42ε${modo === "flexion" ? " ; lados que flectan c/t ≤ 72ε / 83ε / 124ε" : ""}`,
  sustitucion: `${fi ? "ε<sub>fi</sub>" : "ε"} = ${fmt(c.eps, 3)} ; c/t = ${fmt(c.rb, 1)}${p.h !== p.b ? ` y ${fmt(c.rh, 1)}` : ""} frente a 33ε = ${fmt(c.limC[0], 1)}${modo === "flexion" ? ` (72ε = ${fmt(c.limF[0], 1)})` : ""}`,
  ref: "EN 1993-1-1 Tabla 5.2", nota: c.clase === 4 ? "Clase 4: haría falta la sección eficaz (EN 1993-1-5), fuera del alcance de esta ficha." : "En tubos la parte plana se toma como lado menos 3t (descuenta los acuerdos)." });
const pasoPropTubo = (p) => info({ titulo: "Propiedades del tubo", simbolo: "A", unidad: "cm²", valor: p.A / 100, dec: 2,
  formula: `Esquinas redondeadas: r<sub>o</sub> = ${p.conformado ? "2 a 3t, r<sub>i</sub> = 1 a 2t (EN 10219)" : "1,5t, r<sub>i</sub> = t (EN 10210)"}`,
  sustitucion: `A = ${fmt(p.A / 100, 2)} cm² ; I<sub>y</sub> = ${fmt(p.Iy / 1e4, 0)} ; I<sub>z</sub> = ${fmt(p.Iz / 1e4, 0)} cm⁴ ; W<sub>pl,y</sub> = ${fmt(p.Wply / 1e3, 1)} cm³ ; i<sub>y</sub> = ${fmt(p.iy / 10, 2)} ; i<sub>z</sub> = ${fmt(p.iz / 10, 2)} cm ; ${fmt(p.masa, 1)} kg/m`,
  ref: p.conformado ? "EN 10219-2" : "EN 10210-2" });

TIPOS.pilar_tubo = {
  nombre: "Pilar de tubo SHS/RHS a compresión y flexión",
  norma: "EN 1993-1-1 §6.3.1 y §6.3.3 (Anexo B) · γ<sub>M1</sub> = 1,0",
  campos: [
    ...CAMPO_TUBO, { k: "acero", t: "acero", n: "Acero" },
    { k: "Lcr_y", t: "num", n: "Longitud de pandeo eje y", u: "m" }, { k: "Lcr_z", t: "num", n: "Longitud de pandeo eje z", u: "m" },
    { k: "NEd", t: "num", n: "Axil de cálculo NEd", u: "kN" }, { k: "MyEd", t: "num", n: "Momento máximo My,Ed (0 si solo hay axil)", u: "kNm" },
    { k: "psi", t: "num", n: "ψ = M en un extremo / M en el otro (de −1 a 1)", u: "" },
  ],
  pasos(d) {
    const p = tb.perfilTubo(d.perfil, { conformado: !!d.conformado }), m = ec3.acero(d.acero, p.t);
    const r = tb.pilarTubo(p, m, { Lcr_y: d.Lcr_y * 1000, Lcr_z: d.Lcr_z * 1000, NEd: d.NEd, MyEd: d.MyEd || 0, psi: d.psi ?? 1 });
    const flex = (d.MyEd || 0) > 0, ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const ejes = [["y", r.y, p.Iy, d.Lcr_y], ["z", r.z, p.Iz, d.Lcr_z]].filter(([e], i) => i === 0 || p.h !== p.b || d.Lcr_z !== d.Lcr_y);
    const pasos = [
      pasoPropTubo(p),
      pasoClaseTubo(r.cl, p, flex ? "flexion" : "compresion"),
      num({ titulo: "Resistencia de la sección a compresión", simbolo: "N<sub>c,Rd</sub>", unidad: "kN", valor: r.NRk, dec: 0,
        formula: "N<sub>c,Rd</sub> = A·f<sub>y</sub>/γ<sub>M0</sub>", sustitucion: `${fmt(p.A, 0)}·${m.fy} = ${fmt(r.NRk, 0)} kN`, ref: "EN 1993-1-1 §6.2.4" }),
      opc({ titulo: "Curva de pandeo", simbolo: "curva", valor: r.curva, opciones: ["a0", "a", "b", "c"],
        formula: "Tubos acabados en caliente: a (a0 en S460) ; conformados en frío: c", sustitucion: `${p.conformado ? "conformado en frío" : "acabado en caliente"}, ${m.grado} → curva ${r.curva}, α = ${r.alfa}`, ref: "EN 1993-1-1 Tabla 6.2",
        nota: "La misma geometría pandea peor si es conformada en frío: las tensiones residuales del plegado bajan la curva de a a c." }),
      ...ejes.map(([e, x, I, L]) => num({ titulo: `Esbeltez reducida, eje ${e}`, simbolo: `λ̄<sub>${e}</sub>`, unidad: "", valor: x.lam, dec: 3,
        formula: `N<sub>cr,${e}</sub> = π²EI<sub>${e}</sub>/L<sub>cr,${e}</sub>² ; λ̄ = √(Af<sub>y</sub>/N<sub>cr</sub>)`, sustitucion: `N<sub>cr,${e}</sub> = π²·210000·${fmt(I / 1e4, 0)}·10⁴/${fmt(L * 1000, 0)}² = ${fmt(x.Ncr, 0)} kN → λ̄<sub>${e}</sub> = ${fmt(x.lam, 3)}`, ref: "EN 1993-1-1 §6.3.1.2" })),
      ...ejes.map(([e, x]) => num({ titulo: `Coeficiente de reducción, eje ${e}`, simbolo: `χ<sub>${e}</sub>`, unidad: "", valor: x.chi, dec: 3,
        formula: "φ = 0,5[1 + α(λ̄ − 0,2) + λ̄²] ; χ = 1/(φ + √(φ² − λ̄²))", sustitucion: `φ = ${fmt(x.phi, 3)} → χ<sub>${e}</sub> = ${fmt(x.chi, 3)}`, ref: "EN 1993-1-1 §6.3.1.2" })),
      num({ titulo: "Resistencia a pandeo", simbolo: "N<sub>b,Rd</sub>", unidad: "kN", valor: r.NbRd, dec: 0,
        formula: "N<sub>b,Rd</sub> = χ<sub>mín</sub>·A·f<sub>y</sub>/γ<sub>M1</sub>", sustitucion: `${fmt(r.chi, 3)}·${fmt(r.NRk, 0)} = ${fmt(r.NbRd, 0)} kN ; N<sub>Ed</sub> = ${fmt(d.NEd, 0)} → ${flex ? `aprovechamiento ${fmt(d.NEd / r.NbRd * 100, 0)} % (falta el momento)` : ok(d.NEd <= r.NbRd)}`, ref: "EN 1993-1-1 §6.3.1.1" }),
    ];
    if (flex) pasos.push(
      num({ titulo: "Momento resistente", simbolo: "M<sub>y,Rk</sub>", unidad: "kNm", valor: r.MyRk, dec: 1,
        formula: `M<sub>y,Rk</sub> = W<sub>${r.cl.clase <= 2 ? "pl" : "el"},y</sub>·f<sub>y</sub> ; χ<sub>LT</sub> = 1 (un tubo cerrado no vuelca)`, sustitucion: `${fmt(r.W / 1e3, 1)}·10³·${m.fy} = ${fmt(r.MyRk, 1)} kNm`, ref: "EN 1993-1-1 §6.2.5 y §6.3.2" }),
      num({ titulo: "Coeficiente de interacción", simbolo: "k<sub>yy</sub>", unidad: "", valor: r.kyy, dec: 3,
        formula: r.cl.clase <= 2 ? "C<sub>my</sub> = 0,6 + 0,4ψ ≥ 0,4 ; k<sub>yy</sub> = C<sub>my</sub>[1 + (λ̄<sub>y</sub> − 0,2)n<sub>y</sub>] ≤ C<sub>my</sub>(1 + 0,8n<sub>y</sub>) ; n<sub>y</sub> = N<sub>Ed</sub>/(χ<sub>y</sub>N<sub>Rk</sub>)" : "C<sub>my</sub> = 0,6 + 0,4ψ ≥ 0,4 ; k<sub>yy</sub> = C<sub>my</sub>(1 + 0,6λ̄<sub>y</sub>n<sub>y</sub>) ≤ C<sub>my</sub>(1 + 0,6n<sub>y</sub>)",
        sustitucion: `C<sub>my</sub> = ${fmt(r.Cmy, 2)} ; n<sub>y</sub> = ${fmt(d.NEd, 0)}/(${fmt(r.y.chi, 3)}·${fmt(r.NRk, 0)}) = ${fmt(d.NEd / (r.y.chi * r.NRk), 3)} → k<sub>yy</sub> = ${fmt(r.kyy, 3)} ; k<sub>zy</sub> = ${r.cl.clase <= 2 ? "0,6" : "0,8"}k<sub>yy</sub> = ${fmt(r.kzy, 3)}`, ref: "EN 1993-1-1 Anexo B, Tablas B.1 y B.3" }),
      num({ titulo: "Interacción, ecuación 6.61", simbolo: "η<sub>y</sub>", unidad: "", valor: r.ec661, dec: 3,
        formula: "N<sub>Ed</sub>/(χ<sub>y</sub>N<sub>Rk</sub>) + k<sub>yy</sub>M<sub>y,Ed</sub>/M<sub>y,Rk</sub> ≤ 1", sustitucion: `${fmt(d.NEd / (r.y.chi * r.NRk), 3)} + ${fmt(r.kyy, 3)}·${fmt(d.MyEd, 1)}/${fmt(r.MyRk, 1)} = ${fmt(r.ec661, 3)} → ${ok(r.ec661 <= 1)}`, ref: "EN 1993-1-1 §6.3.3 (6.61)" }),
      num({ titulo: "Interacción, ecuación 6.62", simbolo: "η<sub>z</sub>", unidad: "", valor: r.ec662, dec: 3,
        formula: "N<sub>Ed</sub>/(χ<sub>z</sub>N<sub>Rk</sub>) + k<sub>zy</sub>M<sub>y,Ed</sub>/M<sub>y,Rk</sub> ≤ 1", sustitucion: `${fmt(d.NEd / (r.z.chi * r.NRk), 3)} + ${fmt(r.kzy, 3)}·${fmt(d.MyEd, 1)}/${fmt(r.MyRk, 1)} = ${fmt(r.ec662, 3)} → ${ok(r.ec662 <= 1)}`, ref: "EN 1993-1-1 §6.3.3 (6.62)" }),
    );
    return pasos;
  },
};

TIPOS.pilar_tubo_fuego = {
  nombre: "Pilar de tubo SHS/RHS en situación de incendio (EN 1993-1-2)",
  norma: "EN 1993-1-2 · curva ISO 834 · γ<sub>M,fi</sub> = 1,0",
  campos: [
    ...CAMPO_TUBO, { k: "acero", t: "acero", n: "Acero" },
    { k: "L", t: "num", n: "Altura de la planta", u: "m" },
    { k: "kL", t: "lista", n: "Lfi/L (0,5 planta intermedia, 0,7 última, 1 sin continuidad)", op: ["0.5", "0.7", "1"] },
    { k: "NGk", t: "num", n: "Axil permanente NGk", u: "kN" }, { k: "NQk", t: "num", n: "Axil variable NQk", u: "kN" },
    { k: "psi", t: "num", n: "ψ de la variable en incendio", u: "" },
    { k: "tiempo", t: "lista", n: "Resistencia exigida", op: ["15", "30", "60", "90", "120"] },
    { k: "protegido", t: "bool", n: "Con protección (placas o mortero)" },
    { k: "dp", t: "num", n: "Espesor de la protección", u: "mm" }, { k: "lp", t: "num", n: "Conductividad λp", u: "W/mK" },
    { k: "cp", t: "num", n: "Calor específico cp", u: "J/kgK" }, { k: "rhop", t: "num", n: "Densidad ρp", u: "kg/m³" },
  ],
  pasos(d0) {
    const d = { ...d0, kL: Number(d0.kL), tiempo: Number(d0.tiempo) }, p = tb.perfilTubo(d.perfil, { conformado: !!d.conformado }), m = ec3.acero(d.acero, p.t);
    const r = tb.pilarTuboFuego(p, { ...d, fy: m.fy }), ok = (x) => (x ? "CUMPLE" : "NO CUMPLE"), prot = !!d.protegido;
    const pT = num({ titulo: `Temperatura del acero a los ${d.tiempo} min`, simbolo: "θ<sub>a</sub>", unidad: "°C", valor: r.ta, dec: 0, tol: 0.01,
      formula: prot ? "Δθ<sub>a</sub> = λ<sub>p</sub>(A<sub>p</sub>/V)/(d<sub>p</sub>c<sub>a</sub>ρ<sub>a</sub>)·(θ<sub>g</sub> − θ<sub>a</sub>)/(1 + φ/3)·Δt − (e<sup>φ/10</sup> − 1)Δθ<sub>g</sub>" : "Δθ<sub>a</sub> = k<sub>sh</sub>(A<sub>m</sub>/V)/(c<sub>a</sub>ρ<sub>a</sub>)·ḣ<sub>net</sub>·Δt",
      sustitucion: `Paso a paso con Δt = ${prot ? 30 : 5} s → gas ${fmt(r.tg, 0)} °C, acero ${fmt(r.ta, 0)} °C`, ref: prot ? "EN 1993-1-2 §4.2.5.2" : "EN 1993-1-2 §4.2.5.1",
      nota: "Este paso es un cálculo iterativo: en el modo Aprender se da como dato para seguir." });
    pT.tipo = "info";
    return [
      pasoPropTubo(p),
      num({ titulo: "Axil de cálculo en incendio", simbolo: "N<sub>fi,Ed</sub>", unidad: "kN", valor: r.NfiEd, dec: 1,
        formula: "η<sub>fi</sub> = (G + ψQ)/(1,35G + 1,5Q) ; N<sub>fi,Ed</sub> = η<sub>fi</sub>·N<sub>Ed</sub>", sustitucion: `η<sub>fi</sub> = ${fmt(r.eta, 3)} ; N<sub>Ed</sub> = ${fmt(r.NEd, 1)} → ${fmt(r.NfiEd, 1)} kN`, ref: "EN 1993-1-2 §2.4.2" }),
      num({ titulo: "Factor de sección", simbolo: prot ? "A<sub>p</sub>/V" : "A<sub>m</sub>/V", unidad: "m⁻¹", valor: r.AmV, dec: 0,
        formula: "perímetro exterior / área ≈ 1/t ; en un tubo k<sub>sh</sub> = 1 (no hay efecto sombra)", sustitucion: `${fmt(p.Pext, 0)} mm / ${fmt(p.A, 0)} mm² = ${fmt(r.AmV, 0)} m⁻¹ (1/t = ${fmt(1000 / p.t, 0)})`, ref: "EN 1993-1-2 §4.2.5.1",
        nota: "El factor de un tubo depende casi solo del espesor: un SHS 400×10 se calienta igual de rápido que un SHS 100×10." }),
      pT,
      num({ titulo: "Reducción de f<sub>y</sub> y de E", simbolo: "k<sub>y,θ</sub>", unidad: "", valor: r.ky, dec: 3,
        formula: "Tabla 3.1", sustitucion: `θ<sub>a</sub> = ${fmt(r.ta, 0)} °C → k<sub>y,θ</sub> = ${fmt(r.ky, 3)} ; k<sub>E,θ</sub> = ${fmt(r.kE, 3)}`, ref: "EN 1993-1-2 Tabla 3.1" }),
      pasoClaseTubo(r.cl, p, "compresion", true),
      num({ titulo: "Esbeltez reducida en incendio", simbolo: "λ̄<sub>θ</sub>", unidad: "", valor: r.lamT, dec: 3,
        formula: "L<sub>fi</sub> = k·L ; λ̄ = √(Af<sub>y</sub>/N<sub>cr</sub>) ; λ̄<sub>θ</sub> = λ̄·√(k<sub>y,θ</sub>/k<sub>E,θ</sub>)", sustitucion: `L<sub>fi</sub> = ${fmt(r.Lfi, 2)} m → N<sub>cr</sub> = ${fmt(r.Ncr, 0)} kN → λ̄ = ${fmt(r.lam, 3)} → λ̄<sub>θ</sub> = ${fmt(r.lamT, 3)}`, ref: "EN 1993-1-2 §4.2.3.2" }),
      num({ titulo: "Coeficiente de pandeo en incendio", simbolo: "χ<sub>fi</sub>", unidad: "", valor: r.chi, dec: 3,
        formula: "α = 0,65√(235/f<sub>y</sub>) ; φ = 0,5(1 + αλ̄<sub>θ</sub> + λ̄<sub>θ</sub>²) ; χ = 1/(φ + √(φ² − λ̄<sub>θ</sub>²))", sustitucion: `α = ${fmt(r.alfa, 3)} ; φ = ${fmt(r.phi, 3)} → χ<sub>fi</sub> = ${fmt(r.chi, 3)}`, ref: "EN 1993-1-2 §4.2.3.2", nota: "En incendio todas las secciones usan la misma curva, sea el tubo en caliente o en frío." }),
      num({ titulo: "Resistencia a pandeo en incendio", simbolo: "N<sub>b,fi,Rd</sub>", unidad: "kN", valor: r.NbfiRd, dec: 1,
        formula: "N<sub>b,fi,Rd</sub> = χ<sub>fi</sub>·A·k<sub>y,θ</sub>·f<sub>y</sub>/γ<sub>M,fi</sub>", sustitucion: `${fmt(r.chi, 3)}·${fmt(p.A, 0)}·${fmt(r.ky, 3)}·${m.fy} = ${fmt(r.NbfiRd, 1)} ; N<sub>fi,Ed</sub> = ${fmt(r.NfiEd, 1)} → ${ok(r.NfiEd <= r.NbfiRd)}`, ref: "EN 1993-1-2 §4.2.3.2" }),
    ];
  },
};

// ---------- Tenacidad: elección del subgrado (EN 1993-1-10) ----------
import * as tn from "./tenacidad.js";
TIPOS.subgrado_acero = {
  nombre: "Elección del subgrado del acero por tenacidad (EN 1993-1-10)",
  norma: "EN 1993-1-10 §2.2 y Tabla 2.1 · combinación de cálculo con T<sub>Ed</sub> como acción principal",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil de la viga" },
    { k: "grado", t: "lista", n: "Grado del acero", op: ["S235", "S275", "S355", "S420", "S460"] },
    { k: "sub", t: "lista", n: "Subgrado previsto en el proyecto", op: ["JR", "J0", "J2", "K2,M,N", "M,N", "ML,NL", "Q", "QL", "QL1"] },
    { k: "L", t: "num", n: "Luz (biapoyada)", u: "m" },
    { k: "G", t: "num", n: "Carga permanente G (con el peso propio)", u: "kN/m" }, { k: "Q", t: "num", n: "Sobrecarga Q", u: "kN/m" },
    { k: "psi1", t: "num", n: "ψ1 de la sobrecarga", u: "" },
    { k: "Tmd", t: "num", n: "Temperatura mínima del aire Tmd", u: "°C" }, { k: "dTr", t: "num", n: "Pérdida por radiación ΔTr", u: "°C" },
    { k: "dTotros", t: "num", n: "Otros ajustes ΔTσ + ΔTR + ΔTε + ΔTεcf", u: "°C" },
  ],
  pasos(d) {
    const p = perfil(d.perfil), fyNom = Number(d.grado.slice(1)), t = p.tf;
    const q = d.G + d.psi1 * d.Q, M = q * d.L ** 2 / 8, sigma = M * 1e6 / p.Wely, TEd = d.Tmd + d.dTr + (d.dTotros || 0);
    const r = tn.subgrado({ grado: d.grado, t, TEd, sigmaEd: sigma, fyNom });
    const subs = r.filas.map((f) => f.sub);
    return [
      num({ titulo: "Momento en la combinación con la temperatura", simbolo: "M<sub>Ed</sub>", unidad: "kNm", valor: M, dec: 1,
        formula: "E<sub>d</sub> = A[T<sub>Ed</sub>] + ΣG<sub>k</sub> + ψ<sub>1</sub>Q<sub>k1</sub> + Σψ<sub>2,i</sub>Q<sub>ki</sub> ; M = qL²/8", sustitucion: `q = ${fmt(d.G, 2)} + ${fmt(d.psi1, 2)}·${fmt(d.Q, 2)} = ${fmt(q, 2)} kN/m → M = ${fmt(q, 2)}·${fmt(d.L, 2)}²/8 = ${fmt(M, 1)} kNm`, ref: "EN 1993-1-10 §2.2(4) ec. 2.1",
        nota: "La rotura frágil se comprueba con una combinación accidental: sin coeficientes de mayoración y con la sobrecarga en su valor frecuente." }),
      num({ titulo: "Tensión máxima de tracción", simbolo: "σ<sub>Ed</sub>", unidad: "N/mm²", valor: sigma, dec: 1,
        formula: "σ<sub>Ed</sub> = M<sub>Ed</sub>/W<sub>el,y</sub>", sustitucion: `${fmt(M, 1)}·10⁶/${fmt(p.Wely / 1e3, 0)}·10³ = ${fmt(sigma, 1)} N/mm²`, ref: "EN 1993-1-10 §2.3.2" }),
      num({ titulo: "Límite elástico según el espesor", simbolo: "f<sub>y</sub>(t)", unidad: "N/mm²", valor: r.fyt, dec: 1,
        formula: "f<sub>y</sub>(t) = f<sub>y,nom</sub> − 0,25·t/t<sub>0</sub> ; t = espesor del ala traccionada, t<sub>0</sub> = 1 mm", sustitucion: `${fyNom} − 0,25·${fmt(t, 1)} = ${fmt(r.fyt, 1)} N/mm²`, ref: "EN 1993-1-10 §2.3.2" }),
      num({ titulo: "Nivel de tensión", simbolo: "σ<sub>Ed</sub>/f<sub>y</sub>(t)", unidad: "", valor: r.sig, dec: 3,
        formula: "Se entra en la Tabla 2.1 con σ<sub>Ed</sub> = 0,75, 0,50 o 0,25 f<sub>y</sub>(t)", sustitucion: `${fmt(sigma, 1)}/${fmt(r.fyt, 1)} = ${fmt(r.sig, 3)}`, ref: "EN 1993-1-10 Tabla 2.1" }),
      num({ titulo: "Temperatura de referencia", simbolo: "T<sub>Ed</sub>", unidad: "°C", valor: TEd, dec: 0,
        formula: "T<sub>Ed</sub> = T<sub>md</sub> + ΔT<sub>r</sub> + ΔT<sub>σ</sub> + ΔT<sub>R</sub> + ΔT<sub>ε̇</sub> + ΔT<sub>εcf</sub>", sustitucion: `${fmt(d.Tmd, 0)} + (${fmt(d.dTr, 0)}) + ${fmt(d.dTotros || 0, 0)} = ${fmt(TEd, 0)} °C`, ref: "EN 1993-1-10 §2.2(5) ec. 2.2",
        nota: "T<sub>md</sub> es la temperatura mínima del aire con periodo de retorno de 50 años del lugar (EN 1991-1-5 y su Anejo Nacional)." }),
      num({ titulo: `Espesor máximo con ${d.grado} JR`, simbolo: "t<sub>máx</sub>", unidad: "mm", valor: r.filas[0].tmax, dec: 1, tol: 0.03,
        formula: "Interpolación lineal en la Tabla 2.1 entre las filas de σ y las columnas de T<sub>Ed</sub>", sustitucion: r.filas.map((f) => `${d.grado}${f.sub}: ${fmt(f.tmax, 1)} mm`).join(" ; "), ref: "EN 1993-1-10 Tabla 2.1",
        nota: `Sin interpolar (fila de σ superior y columna más fría) saldría: ${r.filas.map((f) => `${f.sub} ${f.cons}`).join(", ")} mm.` }),
      opc({ titulo: "Subgrado necesario", simbolo: "subgrado", valor: r.elegido ? r.elegido.sub : "ninguno", opciones: [...subs, "ninguno"],
        formula: "El primer subgrado con t<sub>máx</sub> ≥ t", sustitucion: r.elegido ? `t = ${fmt(t, 1)} mm ≤ ${fmt(r.elegido.tmax, 1)} mm → ${d.grado}${r.elegido.sub} (con el método conservador, ${r.elegidoCons ? d.grado + r.elegidoCons.sub : "otro grado"})` : `ningún subgrado de ${d.grado} admite ${fmt(t, 1)} mm`, ref: "EN 1993-1-10 §2.3" }),
      info({ titulo: "Subgrado previsto", simbolo: "t<sub>máx</sub>", unidad: "mm", valor: (r.filas.find((f) => f.sub === d.sub) || { tmax: 0 }).tmax, dec: 1,
        formula: "t ≤ t<sub>máx</sub> del subgrado previsto", sustitucion: (() => { const f = r.filas.find((x) => x.sub === d.sub); return f ? `${d.grado}${d.sub}: t = ${fmt(t, 1)} mm frente a ${fmt(f.tmax, 1)} mm → ${t <= f.tmax ? "CUMPLE" : "NO CUMPLE"}` : `${d.grado} no se fabrica en subgrado ${d.sub} → NO CUMPLE`; })(), ref: "EN 1993-1-10 Tabla 2.1" }),
    ];
  },
};

// ---------- Estabilidad de pórticos: αcr (EN 1993-1-1 §5.2 y §5.3) ----------
import * as pt from "./portico.js";
export function datosPortico(d) {
  const sec = (n) => { const p = perfil(n); return { A: p.A, I: p.Iy }; };
  const nP = Math.max(1, Math.round(d.nPlantas)), nV = Math.max(1, Math.round(d.nVanos));
  const pil = d.pilarInt && d.pilarInt !== d.pilarExt ? { ext: sec(d.pilarExt), int: sec(d.pilarInt) } : sec(d.pilarExt);
  return {
    vanos: Array(nV).fill(d.L), alturas: Array(nP).fill(d.h), pilar: pil,
    viga: Array.from({ length: nP }, (_, f) => sec(f === nP - 1 && d.vigaCub ? d.vigaCub : d.viga)),
    q: Array.from({ length: nP }, (_, f) => (f === nP - 1 ? d.qCub : d.qPlanta)),
    base: d.base, m: d.m || nV + 1, enNudos: !!d.enNudos,
  };
}
TIPOS.estabilidad_portico = {
  nombre: "Estabilidad lateral de un pórtico: imperfecciones y αcr",
  norma: "EN 1993-1-1 §5.2.1 y §5.3.2 · cálculo matricial del pórtico (rigidez y pandeo global)",
  campos: [
    { k: "nVanos", t: "num", n: "Número de vanos", u: "" }, { k: "L", t: "num", n: "Luz de cada vano", u: "m" },
    { k: "nPlantas", t: "num", n: "Número de plantas", u: "" }, { k: "h", t: "num", n: "Altura de cada planta", u: "m" },
    { k: "pilarExt", t: "perfil", n: "Pilares exteriores" }, { k: "pilarInt", t: "perfil", n: "Pilares interiores" },
    { k: "viga", t: "perfil", n: "Vigas de planta" }, { k: "vigaCub", t: "perfil", n: "Vigas de cubierta" },
    { k: "qPlanta", t: "num", n: "Carga ELU en vigas de planta", u: "kN/m" }, { k: "qCub", t: "num", n: "Carga ELU en vigas de cubierta", u: "kN/m" },
    { k: "base", t: "lista", n: "Bases de los pilares", op: ["empotrada", "articulada"] },
    { k: "m", t: "num", n: "Pilares que cuentan para αm (con N ≥ 50 % de la media)", u: "" },
    { k: "enNudos", t: "bool", n: "Para el pandeo global, cargas concentradas en los nudos" },
  ],
  pasos(d) {
    const md = datosPortico(d), r = pt.estabilidadPortico(md), ok = (x) => (x ? "CUMPLE" : "NO CUMPLE"), nP = md.alturas.length;
    const pasos = [
      num({ titulo: "Imperfección global inicial", simbolo: "φ", unidad: "‰", valor: r.imp.phi * 1000, dec: 3,
        formula: "φ = φ<sub>0</sub>·α<sub>h</sub>·α<sub>m</sub> ; φ<sub>0</sub> = 1/200 ; α<sub>h</sub> = 2/√h (entre 2/3 y 1) ; α<sub>m</sub> = √[0,5(1 + 1/m)]", sustitucion: `h = ${fmt(r.htot, 2)} m → α<sub>h</sub> = ${fmt(r.imp.ah, 3)} ; m = ${md.m} → α<sub>m</sub> = ${fmt(r.imp.am, 3)} → φ = ${fmt(r.imp.phi * 1000, 3)}‰ = 1/${fmt(1 / r.imp.phi, 0)}`, ref: "EN 1993-1-1 §5.3.2(3)",
        nota: "El desplome inicial se sustituye por fuerzas horizontales equivalentes φ·V en cada planta." }),
      num({ titulo: `Fuerza horizontal equivalente en ${nP > 1 ? "cubierta" : "la planta"}`, simbolo: "H<sub>" + nP + "</sub>", unidad: "kN", valor: r.Himp[nP - 1] / 1e3, dec: 2,
        formula: "H<sub>i</sub> = φ·q<sub>i</sub>·ΣL", sustitucion: r.Himp.map((h, f) => `H<sub>${f + 1}</sub> = ${fmt(r.imp.phi * 1000, 3)}‰·${fmt(md.q[f], 1)}·${fmt(r.Lt / 1000, 2)} = ${fmt(h / 1e3, 2)} kN`).join(" ; "), ref: "EN 1993-1-1 §5.3.2(7)" }),
    ];
    r.plantas.forEach((p) => {
      const d0 = info({ titulo: `Desplazamiento entre plantas, planta ${p.planta}`, simbolo: "δ<sub>H,Ed</sub>", unidad: "mm", valor: p.delta, dec: 3,
        formula: "Cálculo matricial del pórtico con las fuerzas horizontales (desplome relativo de la planta)", sustitucion: `δ<sub>H,Ed,${p.planta}</sub> = ${fmt(p.delta, 3)} mm`, ref: "cálculo elástico de primer orden",
        nota: "Este valor sale de un cálculo del pórtico por ordenador; en el modo Aprender se da como dato." });
      pasos.push(d0, num({ titulo: `αcr aproximado, planta ${p.planta}`, simbolo: `α<sub>cr,${p.planta}</sub>`, unidad: "", valor: p.alfa, dec: 2, tol: 0.02,
        formula: "α<sub>cr</sub> = (H<sub>Ed</sub>/V<sub>Ed</sub>)·(h/δ<sub>H,Ed</sub>)", sustitucion: `(${fmt(p.HEd / 1e3, 2)}/${fmt(p.VEd / 1e3, 1)})·(${fmt(p.h, 0)}/${fmt(p.delta, 3)}) = ${fmt(p.alfa, 2)} ${p.alfa >= 10 ? "≥" : "<"} 10`, ref: "EN 1993-1-1 §5.2.1(4)B ec. 5.2",
        nota: "H<sub>Ed</sub> y V<sub>Ed</sub> son las sumas de las fuerzas de esa planta y de las de encima." }));
    });
    pasos.push(num({ titulo: "αcr por pandeo global del pórtico", simbolo: "α<sub>cr</sub>", unidad: "", valor: r.alfaCr, dec: 2, tol: 0.02,
      formula: "Menor factor por el que hay que multiplicar las cargas para que el pórtico pandee (análisis de autovalores, K + α<sub>cr</sub>K<sub>G</sub> = 0)", sustitucion: `α<sub>cr</sub> = ${fmt(r.alfaCr, 2)} ; con el método por plantas, ${fmt(r.alfaMin, 2)} → primer orden ${r.alfaCr >= 10 ? "suficiente" : "insuficiente"} → ${ok(r.alfaCr >= 10)}`, ref: "EN 1993-1-1 §5.2.1(3)",
      nota: "El criterio pide α<sub>cr</sub> ≥ 10 para un cálculo elástico (≥ 15 en plástico). El valor por plantas suele ser conservador." }));
    if (r.alfaCr < 10 && r.alfaCr > 3) pasos.push(num({ titulo: "Mayoración de las fuerzas horizontales", simbolo: "1/(1 − 1/α<sub>cr</sub>)", unidad: "", valor: r.amplif, dec: 3,
      formula: "Si 3 ≤ α<sub>cr</sub> < 10, se puede hacer un cálculo de primer orden multiplicando las fuerzas horizontales por 1/(1 − 1/α<sub>cr</sub>)", sustitucion: `1/(1 − 1/${fmt(r.alfaCr, 2)}) = ${fmt(r.amplif, 3)}`, ref: "EN 1993-1-1 §5.2.2(5)B" }));
    return pasos;
  },
};

// ---------- Vigas con pandeo lateral: carga puntual con arriostramiento (SX007) y momentos en apoyos (SX011) ----------
function pasosLT(p, m, clase, lt, MEd, { kcTxt, Mcrtxt }) {
  return [
    num({ titulo: "Esbeltez a pandeo lateral", simbolo: "λ̄<sub>LT</sub>", unidad: "", valor: lt.lambda, dec: 3, tol: 0.01,
      formula: Mcrtxt ? "λ̄<sub>LT</sub> = √(W<sub>y</sub>f<sub>y</sub>/M<sub>cr</sub>)" : "Método simplificado (SN002): λ̄<sub>LT</sub> ≈ 0,9·λ̄<sub>z</sub> = (L/i<sub>z</sub>)/(93,9ε/0,9)",
      sustitucion: Mcrtxt || "", ref: Mcrtxt ? "EN 1993-1-1 §6.3.2.2" : "SN002", nota: Mcrtxt ? undefined : "Sin el factor 1/√C₁ queda del lado de la seguridad; la forma de la ley de momentos se recoge luego con el factor f." }),
    opc({ titulo: "Curva de pandeo lateral (perfiles laminados)", simbolo: "Curva LT", valor: lt.curva, opciones: ["a", "b", "c", "d"],
      formula: `h/b = ${fmt(p.h / p.b, 2)} ${p.h / p.b <= 2 ? "≤" : ">"} 2`, sustitucion: `Curva ${lt.curva} → α<sub>LT</sub> = ${lt.alfa}`, ref: "EN 1993-1-1 Tablas 6.3 y 6.5" }),
    num({ titulo: "Coeficiente de reducción χLT", simbolo: "χ<sub>LT</sub>", unidad: "", valor: lt.chi, dec: 3, tol: 0.01,
      formula: "φ<sub>LT</sub> = 0,5[1 + α<sub>LT</sub>(λ̄<sub>LT</sub> − 0,4) + 0,75λ̄<sub>LT</sub>²] ; χ<sub>LT</sub> = 1/[φ<sub>LT</sub> + √(φ<sub>LT</sub>² − 0,75λ̄<sub>LT</sub>²)] ≤ mín(1 ; 1/λ̄<sub>LT</sub>²)",
      sustitucion: `φ<sub>LT</sub> = ${fmt(lt.phi, 3)} → χ<sub>LT</sub> = ${fmt(lt.chi, 3)}${lt.chi >= 1 / lt.lambda ** 2 - 1e-9 && lt.lambda > 1 ? ` (limitado por 1/λ̄² = ${fmt(1 / lt.lambda ** 2, 3)})` : ""}`, ref: "EN 1993-1-1 §6.3.2.3(1)" }),
    num({ titulo: "Factor f de distribución de momentos", simbolo: "f", unidad: "", valor: lt.f, dec: 3, tol: 0.005,
      formula: "k<sub>c</sub> de la Tabla 6.6 ; f = 1 − 0,5(1 − k<sub>c</sub>)[1 − 2(λ̄<sub>LT</sub> − 0,8)²] ≤ 1", sustitucion: `${kcTxt} → f = ${fmt(lt.f, 3)} ; χ<sub>LT,mod</sub> = ${fmt(lt.chiMod, 3)}`, ref: "EN 1993-1-1 §6.3.2.3(2)" }),
    num({ titulo: "Resistencia a pandeo lateral", simbolo: "M<sub>b,Rd</sub>", unidad: "kNm", valor: lt.MbRd, dec: 1, tol: 0.015,
      formula: "M<sub>b,Rd</sub> = χ<sub>LT,mod</sub>·W<sub>y</sub>·f<sub>y</sub>/γ<sub>M1</sub>", sustitucion: `${fmt(lt.chiMod, 3)}·${fmt(lt.W / 1e3, 0)}·10³·${m.fy} = ${fmt(lt.MbRd, 1)} kNm ; M<sub>Ed</sub> = ${fmt(MEd, 1)} → ${MEd <= lt.MbRd ? "CUMPLE" : "NO CUMPLE"}`, ref: "EN 1993-1-1 §6.3.2.1" }),
  ];
}

TIPOS.viga_puntual = {
  nombre: "Viga biapoyada con carga puntual en el centro y arriostramiento lateral",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil" }, { k: "acero", t: "acero", n: "Acero" }, { k: "L", t: "num", n: "Luz", u: "m" },
    { k: "FG", t: "num", n: "Carga puntual permanente en el centro", u: "kN" }, { k: "FQ", t: "num", n: "Carga puntual variable en el centro", u: "kN" },
    { k: "arriostradaCentro", t: "bool", n: "Arriostrada lateralmente en el centro (además de en los apoyos)" },
  ],
  pasos(d) {
    const p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf), L = d.L, gpp = p.masa * 9.81 / 1000;
    const qEd = 1.35 * gpp, FEd = 1.35 * d.FG + 1.5 * d.FQ, MEd = qEd * L * L / 8 + FEd * L / 4, VEd = qEd * L / 2 + FEd / 2;
    const cl = pasosClasificacion(p, m), fc = pasosFlexionCortante(p, m, cl.cl.clase, MEd, VEd);
    const arr = !!d.arriostradaCentro, Lc = arr ? L / 2 : L, C1 = arr ? ec3.C1Lineal(0) : ec3.C_CARGA.puntual_centro.C1, kc = arr ? 1 / 1.33 : ec3.C_CARGA.puntual_centro.kc;
    const zg = 0, mcr = ec3.Mcr(p, Lc * 1000, { C1, C2: arr ? 0 : ec3.C_CARGA.puntual_centro.C2, zg });
    const lt = ec3.pandeoLateral(p, m, cl.cl.clase, mcr.Mcr, { metodo: "laminados", kc });
    const E = 210000, I = p.Iy, w = (F, q) => (F * 1e3 * (L * 1000) ** 3) / (48 * E * I) + (5 * q * (L * 1000) ** 4) / (384 * E * I);
    const wGQ = w(d.FG + d.FQ, gpp), wQ = w(d.FQ, 0);
    const [flexion, aprov, ...cortante] = fc.pasos;
    return [
      ...pasosMaterial(p, m),
      num({ titulo: "Momento máximo de cálculo", simbolo: "M<sub>y,Ed</sub>", unidad: "kNm", valor: MEd, dec: 1,
        formula: "M = 1,35g<sub>pp</sub>L²/8 + (1,35F<sub>G</sub> + 1,5F<sub>Q</sub>)L/4", sustitucion: `g<sub>pp</sub> = ${fmt(gpp, 2)} kN/m ; F<sub>Ed</sub> = ${fmt(FEd, 1)} kN → ${fmt(qEd, 2)}·${fmt(L, 2)}²/8 + ${fmt(FEd, 1)}·${fmt(L, 2)}/4 = ${fmt(MEd, 1)} kNm`, ref: "EN 1990 ec. 6.10" }),
      num({ titulo: "Cortante máximo (apoyos)", simbolo: "V<sub>z,Ed</sub>", unidad: "kN", valor: VEd, dec: 1, formula: "V = q<sub>Ed</sub>L/2 + F<sub>Ed</sub>/2", sustitucion: `${fmt(qEd, 2)}·${fmt(L, 2)}/2 + ${fmt(FEd, 1)}/2 = ${fmt(VEd, 1)} kN` }),
      ...cl.pasos, flexion, aprov,
      num({ titulo: "Momento crítico de pandeo lateral", simbolo: "M<sub>cr</sub>", unidad: "kNm", valor: mcr.Mcr, dec: 0, tol: 0.015,
        formula: "M<sub>cr</sub> = C₁(π²EI<sub>z</sub>/L<sub>c</sub>²)√[I<sub>w</sub>/I<sub>z</sub> + L<sub>c</sub>²GI<sub>t</sub>/(π²EI<sub>z</sub>)]",
        sustitucion: `L<sub>c</sub> = ${fmt(Lc, 2)} m ; ${arr ? "ley lineal en cada tramo (ψ = 0)" : "carga puntual en el centro"} → C₁ = ${fmt(C1, 3)} ; π²EI<sub>z</sub>/L<sub>c</sub>² = ${fmt(mcr.Pz, 0)} kN → M<sub>cr</sub> = ${fmt(mcr.Mcr, 0)} kNm`, ref: "SN003",
        nota: arr ? "El arriostramiento del centro divide la viga en dos tramos de ley triangular: cada uno pandea por separado." : "La carga se supone en el centro de gravedad (z<sub>g</sub> = 0)." }),
      ...pasosLT(p, m, cl.cl.clase, lt, MEd, { kcTxt: arr ? "ψ = 0 → k<sub>c</sub> = 1/1,33 = 0,752" : `carga puntual → k<sub>c</sub> = ${kc}`, Mcrtxt: `√(${fmt(lt.W / 1e3, 0)}·10³·${m.fy}/${fmt(mcr.Mcr, 0)}·10⁶) = ${fmt(lt.lambda, 3)}` }),
      ...cortante,
      num({ titulo: "Flecha con G + Q", simbolo: "w", unidad: "mm", valor: wGQ, dec: 2, formula: "w = FL³/(48EI) + 5g<sub>pp</sub>L⁴/(384EI)",
        sustitucion: `F = ${fmt(d.FG + d.FQ, 1)} kN → w = ${fmt(wGQ, 2)} mm = L/${fmt(L * 1000 / wGQ, 0)}`, nota: "Límite orientativo L/250 con la carga total y L/300 a L/500 con la variable.", ref: "EN 1990 §A1.4.3" }),
      num({ titulo: "Flecha con Q", simbolo: "w<sub>Q</sub>", unidad: "mm", valor: wQ, dec: 2, formula: "w = F<sub>Q</sub>L³/(48EI)", sustitucion: `${fmt(d.FQ, 1)}·10³·${fmt(L * 1000, 0)}³/(48·210000·${fmt(I / 1e4, 0)}·10⁴) = ${fmt(wQ, 2)} mm = L/${fmt(L * 1000 / wQ, 0)}` }),
    ];
  },
};

TIPOS.viga_momentos_apoyo = {
  nombre: "Viga sin arriostrar con momentos en los apoyos (método simplificado de pandeo lateral)",
  campos: [
    { k: "perfil", t: "perfil", n: "Perfil" }, { k: "acero", t: "acero", n: "Acero" }, { k: "L", t: "num", n: "Luz", u: "m" },
    { k: "MGA", t: "num", n: "Momento permanente en A (valor absoluto)", u: "kNm" }, { k: "MQA", t: "num", n: "Momento variable en A (valor absoluto)", u: "kNm" },
    { k: "MGB", t: "num", n: "Momento permanente en B (mismo sentido de giro que A: ψ > 0)", u: "kNm" }, { k: "MQB", t: "num", n: "Momento variable en B", u: "kNm" },
  ],
  pasos(d) {
    const p = perfil(d.perfil), m = ec3.acero(d.acero, p.tf);
    const MA = 1.35 * d.MGA + 1.5 * d.MQA, MB = 1.35 * d.MGB + 1.5 * d.MQB, MEd = Math.max(Math.abs(MA), Math.abs(MB)), psi = Math.min(Math.abs(MA), Math.abs(MB)) / MEd * Math.sign(MA * MB || 1);
    const VEd = Math.abs(MA - MB) / d.L;
    const cl = pasosClasificacion(p, m), fc = pasosFlexionCortante(p, m, cl.cl.clase, MEd, VEd);
    const K = 93.9 * m.eps / 0.9, lamS = d.L * 1000 / p.iz / K, W = cl.cl.clase <= 2 ? p.Wply : p.Wely;
    const McrEq = W * m.fy / 1e6 / lamS ** 2; // Mcr equivalente que da esa esbeltez
    const kc = 1 / (1.33 - 0.33 * psi), lt = ec3.pandeoLateral(p, m, cl.cl.clase, McrEq, { metodo: "laminados", kc });
    const [flexion, aprov, ...cortante] = fc.pasos;
    return [
      ...pasosMaterial(p, m),
      num({ titulo: "Momento de cálculo en A", simbolo: "M<sub>A,Ed</sub>", unidad: "kNm", valor: MA, dec: 1, formula: "1,35M<sub>G</sub> + 1,5M<sub>Q</sub>", sustitucion: `1,35·${fmt(d.MGA, 1)} + 1,5·${fmt(d.MQA, 1)} = ${fmt(MA, 1)} kNm ; en B: ${fmt(MB, 1)} kNm`, ref: "EN 1990 ec. 6.10" }),
      num({ titulo: "Relación de momentos", simbolo: "ψ", unidad: "", valor: psi, dec: 3, formula: "ψ = M<sub>menor</sub>/M<sub>mayor</sub>", sustitucion: `${fmt(Math.min(Math.abs(MA), Math.abs(MB)), 1)}/${fmt(MEd, 1)} = ${fmt(psi, 3)} ; V<sub>Ed</sub> = (${fmt(MA, 1)} − ${fmt(MB, 1)})/${fmt(d.L, 2)} = ${fmt(VEd, 2)} kN` }),
      ...cl.pasos, flexion, aprov,
      ...pasosLT(p, m, cl.cl.clase, lt, MEd, { kcTxt: `k<sub>c</sub> = 1/(1,33 − 0,33·${fmt(psi, 3)}) = ${fmt(kc, 3)}`, Mcrtxt: null }).map((s, i) => (i === 0 ? { ...s, sustitucion: `i<sub>z</sub> = ${fmt(p.iz / 10, 2)} cm ; 93,9ε/0,9 = ${fmt(K, 1)} → λ̄<sub>LT</sub> = ${fmt(d.L * 100, 0)}/${fmt(p.iz / 10, 2)}/${fmt(K, 1)} = ${fmt(lamS, 3)}` } : s)),
      ...cortante,
    ];
  },
};

TIPOS.analisis_nave = {
  nombre: "Análisis elástico de un pórtico de nave a dos aguas",
  norma: "EN 1993-1-1 §5.2 y §5.3 · cálculo matricial con nudos de alero rígidos",
  campos: [
    { k: "L", t: "num", n: "Luz", u: "m" }, { k: "hAlero", t: "num", n: "Altura de los pilares (alero)", u: "m" }, { k: "alfa", t: "num", n: "Pendiente de la cubierta", u: "°" },
    { k: "base", t: "lista", n: "Bases de los pilares", op: ["articulada", "empotrada"] },
    { k: "pHw", t: "num", n: "Pilar: canto del alma", u: "mm" }, { k: "pB", t: "num", n: "Pilar: ancho de alas", u: "mm" }, { k: "pTw", t: "num", n: "Pilar: espesor del alma", u: "mm" }, { k: "pTf", t: "num", n: "Pilar: espesor de alas", u: "mm" },
    { k: "dHw", t: "num", n: "Dintel: canto del alma", u: "mm" }, { k: "dB", t: "num", n: "Dintel: ancho de alas", u: "mm" }, { k: "dTw", t: "num", n: "Dintel: espesor del alma", u: "mm" }, { k: "dTf", t: "num", n: "Dintel: espesor de alas", u: "mm" },
    { k: "g", t: "num", n: "Cubierta y correas por metro de faldón", u: "kN/m" }, { k: "s", t: "num", n: "Nieve (en proyección horizontal)", u: "kN/m" },
  ],
  pasos(d) {
    const pil = pt.seccionPRS(d.pHw, d.pB, d.pTw, d.pTf), din = pt.seccionPRS(d.dHw, d.dB, d.dTw, d.dTf);
    const r = pt.analisisNave({ ...d, pilar: pil, dintel: din }), a = d.alfa * Math.PI / 180, ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const lim = (txt, x) => { const p = num(x); p.tipo = "info"; return p; };
    return [
      num({ titulo: "Inercia de los perfiles armados", simbolo: "I<sub>y</sub>", unidad: "cm⁴", valor: pil.I / 1e4, dec: 0,
        formula: "PRS: A = 2bt<sub>f</sub> + h<sub>w</sub>t<sub>w</sub> ; I<sub>y</sub> = [bh³ − (b − t<sub>w</sub>)h<sub>w</sub>³]/12", sustitucion: `pilar: A = ${fmt(pil.A / 100, 1)} cm², I<sub>y</sub> = ${fmt(pil.I / 1e4, 0)} cm⁴, ${fmt(pil.masa, 1)} kg/m ; dintel: A = ${fmt(din.A / 100, 1)} cm², I<sub>y</sub> = ${fmt(din.I / 1e4, 0)} cm⁴, ${fmt(din.masa, 1)} kg/m`, ref: "propiedades de la sección" }),
      num({ titulo: "Carga ELU sobre el dintel (combinación 101)", simbolo: "q<sub>Ed</sub>", unidad: "kN/m", valor: r.elu.qD, dec: 2,
        formula: "1,35(g + peso del dintel) + 1,5·s·cos α (por metro de faldón)", sustitucion: `1,35·(${fmt(d.g, 2)} + ${fmt(r.elu.ppD, 3)}) + 1,5·${fmt(d.s, 2)}·cos ${fmt(d.alfa, 1)}° = ${fmt(r.elu.qD, 2)} kN/m`, ref: "EN 1990 ec. 6.10",
        nota: "La nieve se da en proyección horizontal: por metro de faldón vale s·cos α." }),
      num({ titulo: "Reacción vertical en cada pie", simbolo: "V<sub>Ed</sub>", unidad: "kN", valor: Math.abs(r.V1), dec: 1,
        formula: "Por simetría, la mitad de toda la carga vertical", sustitucion: `ΣV = ${fmt(r.VEd, 1)} kN → V = ${fmt(Math.abs(r.V1), 1)} kN por pilar`, ref: "equilibrio" }),
      lim("", { titulo: "Empuje horizontal en cada pie", simbolo: "H<sub>Ed</sub>", unidad: "kN", valor: Math.abs(r.H1), dec: 1, tol: 0.01,
        formula: "Pórtico hiperestático: cálculo matricial (o fórmulas de pórticos a dos aguas)", sustitucion: `H = ${fmt(Math.abs(r.H1), 1)} kN hacia dentro en los dos pies`, ref: "cálculo elástico de primer orden",
        nota: "Las cargas verticales abren el pórtico: los pies empujan hacia fuera y la cimentación tiene que retenerlos." }),
      lim("", { titulo: "Factor de carga crítica", simbolo: "α<sub>cr</sub>", unidad: "", valor: r.alfaCr, dec: 2, tol: 0.02,
        formula: "Análisis de pandeo global (autovalores) con la combinación de mayor carga vertical", sustitucion: `α<sub>cr</sub> = ${fmt(r.alfaCr, 2)} ${r.alfaCr >= 10 ? "≥ 10 → basta el cálculo de primer orden" : "< 10 → hay que considerar el segundo orden"}`, ref: "EN 1993-1-1 §5.2.1(3)" }),
      num({ titulo: "Imperfección global", simbolo: "φ", unidad: "‰", valor: r.imp.phi * 1000, dec: 3,
        formula: "φ = (1/200)·α<sub>h</sub>·α<sub>m</sub> ; α<sub>h</sub> = 2/√h ; α<sub>m</sub> = √[0,5(1 + 1/m)] con m = 2", sustitucion: `h = ${fmt(r.htot, 2)} m → α<sub>h</sub> = ${fmt(r.imp.ah, 3)} ; α<sub>m</sub> = ${fmt(r.imp.am, 3)} → φ = 1/${fmt(1 / r.imp.phi, 0)}`, ref: "EN 1993-1-1 §5.3.2(3)",
        nota: "Con solo cargas gravitatorias H<sub>Ed</sub> = 0 < 0,15V<sub>Ed</sub>, así que la imperfección no se puede despreciar." }),
      num({ titulo: "Fuerza horizontal equivalente", simbolo: "H<sub>eq</sub>", unidad: "kN", valor: r.Heq, dec: 3,
        formula: "H<sub>eq</sub> = φ·V<sub>Ed</sub> (en cabeza del pilar)", sustitucion: `${fmt(r.imp.phi * 1000, 3)}‰·${fmt(Math.abs(r.V1), 1)} = ${fmt(r.Heq, 3)} kN`, ref: "EN 1993-1-1 §5.3.2(7)" }),
      lim("", { titulo: "Momento en el alero (cabeza del pilar)", simbolo: "M<sub>y,Ed</sub>", unidad: "kNm", valor: Math.max(r.Mrodilla, r.Mrodilla2), dec: 1, tol: 0.015,
        formula: "Pie articulado: M<sub>alero</sub> = H·h<sub>pilar</sub> (más el efecto de H<sub>eq</sub>)", sustitucion: `${fmt(r.Mrodilla, 1)} y ${fmt(r.Mrodilla2, 1)} kNm en los dos aleros ; en cumbrera ${fmt(r.Mcumbrera, 1)} kNm ; pilar N = ${fmt(r.Npilar, 1)} kN, V = ${fmt(r.Vpilar, 1)} kN`, ref: "cálculo elástico de primer orden",
        nota: "Con el pie articulado, el momento en cabeza sale directamente del empuje: H × altura del pilar." }),
      num({ titulo: "Flecha en cumbrera con G + S", simbolo: "w", unidad: "mm", valor: r.wGS, dec: 1, tol: 0.03,
        formula: "Cálculo ELS (sin coeficientes) ; límite orientativo L/200 en cubiertas", sustitucion: `w = ${fmt(r.wGS, 1)} mm = L/${fmt(d.L * 1000 / r.wGS, 0)} ; con la nieve sola ${fmt(r.wS, 1)} mm = L/${fmt(d.L * 1000 / r.wS, 0)} → ${ok(r.wGS <= d.L * 1000 / 200)}`, ref: "EN 1990 §A1.4" }),
    ];
  },
};

TIPOS.union_alero = {
  nombre: "Unión de alero de pórtico con chapa frontal y cartabón (método de componentes, SN041)",
  norma: "EN 1993-1-8 §6.2 · SN041 (filas de tornillos por separado) · γ<sub>M0</sub> = γ<sub>M1</sub> = 1,0 ; γ<sub>M2</sub> = 1,25",
  campos: [
    { k: "pilar", t: "perfil", n: "Pilar" }, { k: "dintel", t: "perfil", n: "Dintel (y cartabón cortado del mismo perfil)" }, { k: "acero", t: "acero", n: "Acero" },
    { k: "tornillo", t: "lista", n: "Tornillos", op: ["M20", "M22", "M24", "M27", "M30"] }, { k: "grado", t: "lista", n: "Clase", op: ["8.8", "10.9"] },
    { k: "hp", t: "num", n: "Chapa: altura", u: "mm" }, { k: "bp", t: "num", n: "Chapa: ancho", u: "mm" }, { k: "tp", t: "num", n: "Chapa: espesor", u: "mm" },
    { k: "nt", t: "num", n: "Filas de tornillos a tracción", u: "" },
    { k: "ex", t: "num", n: "ex: borde superior a fila 1", u: "mm" }, { k: "d1", t: "num", n: "d1: borde superior a ala traccionada", u: "mm" }, { k: "d2", t: "num", n: "d2: fila 1 a fila 2", u: "mm" },
    { k: "p", t: "num", n: "p: paso entre filas a tracción", u: "mm" }, { k: "p2", t: "num", n: "p2: última fila a tracción a fila a cortante", u: "mm" },
    { k: "w", t: "num", n: "w: separación entre columnas de tornillos", u: "mm" }, { k: "ep", t: "num", n: "ep: borde lateral de la chapa", u: "mm" }, { k: "ec", t: "num", n: "ec: borde lateral del ala del pilar", u: "mm" },
    { k: "epl", t: "num", n: "Borde inferior de la chapa al ala del cartabón", u: "mm" }, { k: "e1v", t: "num", n: "Fila a cortante: distancia vertical para el aplastamiento", u: "mm" },
    { k: "th", t: "num", n: "Pendiente del dintel", u: "°" }, { k: "atf", t: "num", n: "Garganta ala traccionada", u: "mm" }, { k: "aw", t: "num", n: "Garganta del alma", u: "mm" }, { k: "acf", t: "num", n: "Garganta ala del cartabón", u: "mm" },
    { k: "alfa", t: "num", n: "α de la Figura 6.11 (fila 2, chapa)", u: "" },
    { k: "Wh", t: "num", n: "Sección con cartabón: Wel,y", u: "cm³" }, { k: "hh", t: "num", n: "Sección con cartabón: canto", u: "mm" },
    { k: "rigidizador", t: "bool", n: "Rigidizador del alma del pilar frente a la compresión" }, { k: "ts", t: "num", n: "Chapa de refuerzo del alma del pilar (0 = sin ella)", u: "mm" },
    { k: "MEd", t: "num", n: "Momento de cálculo", u: "kNm" }, { k: "VEd", t: "num", n: "Cortante de cálculo", u: "kN" },
  ],
  pasos(d) {
    const c = perfil(d.pilar), b = perfil(d.dintel), m = ec3.acero(d.acero, Math.max(c.tf, d.tp)), t = un.tornillo(d.tornillo, d.grado);
    const r = un.jarretPortico(c, b, t, { ...d, fy: m.fy, fu: m.fu, Wh: d.Wh * 1e3, nt: Math.max(3, Math.round(d.nt)) }), ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const pasos = [
      num({ titulo: "Resistencia a tracción de un tornillo", simbolo: "F<sub>t,Rd</sub>", unidad: "kN", valor: r.FtRd, dec: 1,
        formula: "F<sub>t,Rd</sub> = 0,9·f<sub>ub</sub>·A<sub>s</sub>/γ<sub>M2</sub>", sustitucion: `0,9·${t.fub}·${t.As}/1,25 = ${fmt(r.FtRd, 1)} kN`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Distancia m en el ala del pilar", simbolo: "m<sub>c</sub>", unidad: "mm", valor: r.mc1, dec: 2,
        formula: "m<sub>c</sub> = (w − 0,8·2r<sub>c</sub> − t<sub>wc</sub>)/2 ; en la chapa m<sub>p1</sub> = (w − t<sub>wb</sub> − 2·0,8√2a<sub>w</sub>)/2 ; en el vuelo m<sub>x</sub> = d<sub>1</sub> − e<sub>x</sub> − 0,8√2a<sub>tf</sub>",
        sustitucion: `m<sub>c</sub> = ${fmt(r.mc1, 2)} ; m<sub>p1</sub> = ${fmt(r.mp1, 2)} ; m<sub>x</sub> = ${fmt(r.mx, 2)} ; m<sub>p2</sub> = ${fmt(r.mp2, 2)} ; n<sub>c</sub> = ${fmt(r.npc, 2)} ; n<sub>p</sub> = ${fmt(r.npe, 2)} mm`, ref: "EN 1993-1-8 Figura 6.2" }),
    ];
    r.filas.forEach((f) => pasos.push(num({ titulo: `Resistencia de la fila ${f.i}${f.i === 1 ? " (vuelo de la chapa)" : f.i === 2 ? " (bajo el ala traccionada)" : f.ultima ? " (última)" : ""}`, simbolo: `F<sub>t${f.i},Rd</sub>`, unidad: "kN", valor: f.Ft, dec: 0, tol: 0.015,
      formula: "mín(ala del pilar en flexión ; alma del pilar a tracción ; chapa en flexión ; alma del dintel a tracción) ; T equivalente: modo 1 = 4M<sub>pl</sub>/m, modo 2 = (2M<sub>pl</sub> + nΣF<sub>t,Rd</sub>)/(m + n), modo 3 = ΣF<sub>t,Rd</sub>",
      sustitucion: `ala pilar: l<sub>eff</sub> = ${fmt(f.lc, 1)} → ${fmt(f.fc.F1, 0)} / ${fmt(f.fc.F2, 0)} / ${fmt(f.fc.F3, 0)}${f.ultima && f.Ffc < f.fc.F ? ` (limitada a la fila anterior: ${fmt(f.Ffc, 0)})` : ""} ; alma pilar: ω = ${fmt(f.om, 2)} → ${fmt(f.Fwc, 0)} ; chapa: l<sub>eff</sub> = ${fmt(f.lb, 1)} → ${fmt(f.pl.F1, 0)} / ${fmt(f.pl.F2, 0)} / ${fmt(f.pl.F3, 0)}${f.i > 1 ? ` ; alma dintel: ${fmt(f.Fwb2, 0)}` : ""} → ${fmt(f.Ft, 0)} kN`,
      ref: "EN 1993-1-8 §6.2.6 y Tabla 6.4 ; SN041", nota: f.i === 2 ? `Fila junto al ala: λ<sub>1</sub> = ${fmt(r.lam1, 2)}, λ<sub>2</sub> = ${fmt(r.lam2, 2)} → α = ${fmt(d.alfa, 2)} (Figura 6.11).` : undefined })));
    pasos.push(
      num({ titulo: "Compresión del alma del pilar", simbolo: "F<sub>c,wc,Rd</sub>", unidad: "kN", valor: r.Fcwc, dec: 0, tol: 0.015,
        formula: "b<sub>eff</sub> = t<sub>fb</sub> + 2√2a<sub>cf</sub> + 5(t<sub>fc</sub> + r<sub>c</sub>) + s<sub>p</sub> ; λ̄<sub>p</sub> = 0,932√(b<sub>eff</sub>d<sub>c</sub>f<sub>y</sub>/(Et<sub>wc</sub>²)) ; F = ωk<sub>wc</sub>ρb<sub>eff</sub>t<sub>wc</sub>f<sub>y</sub>",
        sustitucion: `b<sub>eff</sub> = ${fmt(r.beffc, 1)} ; ω = ${fmt(r.omc, 2)} ; k<sub>wc</sub> = 0,7 ; λ̄<sub>p</sub> = ${fmt(r.lamp, 2)} → ρ = ${fmt(r.rho, 2)} → ${fmt(r.Fcwc, 0)} kN frente a ΣF<sub>t</sub> = ${fmt(r.sumaFt, 0)}`, ref: "EN 1993-1-8 §6.2.6.2",
        nota: d.rigidizador ? "Con el rigidizador (EN 1993-1-5 §9.1, el SX da 1966 kN) el alma deja de ser la componente crítica." : "Sin rigidizador el alma del pilar limita mucho la unión." }),
      num({ titulo: "Compresión en el ala del cartabón", simbolo: "F<sub>c,fh,Rd</sub>", unidad: "kN", valor: r.Fcfh, dec: 0, tol: 0.01,
        formula: "F = M<sub>c,Rd</sub>/(h − t<sub>fh</sub>) ≤ b<sub>h</sub>t<sub>fh</sub>f<sub>y</sub>/0,8", sustitucion: `M<sub>c,Rd</sub> = ${fmt(d.Wh, 0)}·${m.fy} = ${fmt(r.McRdh, 0)} kNm → ${fmt(r.Fcfh1, 0)} kN ; tope ${fmt(r.Fcfh2, 0)} kN → ${fmt(r.Fcfh, 0)} kN`, ref: "EN 1993-1-8 §6.2.6.7" }),
      num({ titulo: "Cortante en el panel de alma del pilar", simbolo: "V<sub>wp,Rd</sub>", unidad: "kN", valor: r.Vwpm, dec: 0, tol: 0.015,
        formula: "V<sub>wp,Rd</sub> = 0,9f<sub>y</sub>A<sub>vc</sub>/(√3γ<sub>M0</sub>) ; con chapa de refuerzo A<sub>vc</sub> + b<sub>s</sub>t<sub>wc</sub>, b<sub>s</sub> = mín(40εt<sub>s</sub> ; h<sub>c</sub> − 2r<sub>c</sub> − 2t<sub>s</sub> − 2t<sub>fc</sub>)",
        sustitucion: `sin refuerzo ${fmt(r.Vwp, 0)} kN${d.ts ? ` ; con t<sub>s</sub> = ${d.ts} mm: b<sub>s</sub> = ${fmt(r.bs, 1)} → ${fmt(r.Vwpm, 0)} kN` : ""}`, ref: "EN 1993-1-8 §6.2.6.1" }),
      info({ titulo: "Reparto de fuerzas entre filas", simbolo: "ΣF<sub>tr,Rd</sub>", unidad: "kN", valor: r.Fr.reduce((a, x) => a + x, 0), dec: 0,
        formula: "Se suman las filas de arriba abajo sin superar mín(F<sub>c,Rd</sub> ; V<sub>wp,Rd</sub>/β)", sustitucion: `límite ${fmt(r.limite, 0)} kN → ${r.Fr.map((x, k) => `F<sub>${k + 1}</sub> = ${fmt(x, 0)}`).join(" ; ")}`, ref: "EN 1993-1-8 §6.2.7.2(7)" }),
      num({ titulo: "Momento resistente de la unión", simbolo: "M<sub>j,Rd</sub>", unidad: "kNm", valor: r.MjRd, dec: 0, tol: 0.01,
        formula: "M<sub>j,Rd</sub> = ΣF<sub>tr,Rd</sub>·h<sub>r</sub> (h<sub>r</sub> hasta el centro del ala comprimida del cartabón)", sustitucion: `${r.Fr.map((x, k) => `${fmt(x, 0)}·${fmt(r.h[k], 1)}`).join(" + ")} = ${fmt(r.MjRd, 0)} kNm ; M<sub>Ed</sub> = ${fmt(d.MEd, 0)} → ${ok(d.MEd <= r.MjRd)}`, ref: "EN 1993-1-8 §6.2.7.2" }),
      num({ titulo: "Cortante resistente de la unión", simbolo: "V<sub>Rd</sub>", unidad: "kN", valor: r.VRd, dec: 0, tol: 0.01,
        formula: "Por tornillo: mín(F<sub>v,Rd</sub> = 0,6f<sub>ub</sub>A<sub>s</sub>/γ<sub>M2</sub> ; aplastamiento en el ala y en la chapa) ; V<sub>Rd</sub> = 2·n<sub>filas</sub>·F<sub>mín</sub>",
        sustitucion: `F<sub>v</sub> = ${fmt(r.Fv, 0)} ; F<sub>b,ala</sub> = ${fmt(r.Fbc, 0)} ; F<sub>b,chapa</sub> = ${fmt(r.Fbp, 0)} kN → V<sub>Rd</sub> = 2·${fmt(r.Fmin, 0)} = ${fmt(r.VRd, 0)} kN ; V<sub>Ed</sub> = ${fmt(d.VEd, 0)} → ${ok(d.VEd <= r.VRd)}`, ref: "EN 1993-1-8 Tabla 3.4",
        nota: "Las filas a tracción también podrían resistir cortante (con la interacción de la Tabla 3.4); el SX lo deja del lado de la seguridad." }),
    );
    return pasos;
  },
};

TIPOS.angular_cartela = {
  nombre: "Diagonal de arriostramiento de angular atornillada a una cartela",
  norma: "EN 1993-1-8 §3.6, §3.10.3 y §4.5.3.3 · categoría A (sin pretensar) · γ<sub>M2</sub> = 1,25",
  campos: [
    { k: "hac", t: "num", n: "Angular: ala atornillada", u: "mm" }, { k: "bac", t: "num", n: "Angular: otra ala", u: "mm" }, { k: "tac", t: "num", n: "Angular: espesor", u: "mm" },
    { k: "Aac", t: "num", n: "Angular: área (catálogo)", u: "cm²" }, { k: "acero", t: "acero", n: "Acero" },
    { k: "tornillo", t: "lista", n: "Tornillos", op: ["M16", "M20", "M22", "M24"] }, { k: "grado", t: "lista", n: "Clase", op: ["4.6", "5.6", "8.8", "10.9"] },
    { k: "n1", t: "num", n: "Número de tornillos (en una fila)", u: "" }, { k: "e1", t: "num", n: "e1: distancia al extremo", u: "mm" }, { k: "p1", t: "num", n: "p1: paso", u: "mm" }, { k: "e2", t: "num", n: "e2: distancia al borde libre del ala", u: "mm" },
    { k: "tg", t: "num", n: "Espesor de la cartela", u: "mm" }, { k: "aw", t: "num", n: "Garganta cartela-placa", u: "mm" }, { k: "lw", t: "num", n: "Longitud de cada cordón", u: "mm" },
    { k: "ang", t: "num", n: "Ángulo de la diagonal con la vertical", u: "°" }, { k: "NEd", t: "num", n: "Tracción de cálculo", u: "kN" },
  ],
  pasos(d) {
    const m = ec3.acero(d.acero, d.tac), t = un.tornillo(d.tornillo, d.grado), n1 = Math.max(1, Math.round(d.n1));
    const r = un.angularCartela({ A: d.Aac * 100, t: d.tac }, t, { n1, e1: d.e1, p1: d.p1, e2: d.e2 }, { NEd: d.NEd, tg: d.tg, aw: d.aw, lw: d.lw, ang: d.ang, fu: m.fu }), ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    return [
      num({ titulo: "Tornillos a cortante", simbolo: "N<sub>Rd,1</sub>", unidad: "kN", valor: r.NRd1, dec: 1,
        formula: "F<sub>v,Rd</sub> = α<sub>v</sub>f<sub>ub</sub>A<sub>s</sub>/γ<sub>M2</sub> ; N<sub>Rd,1</sub> = n·F<sub>v,Rd</sub> (un plano de corte)", sustitucion: `${t.av}·${t.fub}·${t.As}/1,25 = ${fmt(r.Fv, 2)} kN → ${n1}·${fmt(r.Fv, 2)} = ${fmt(r.NRd1, 1)} kN`, ref: "EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Aplastamiento en el ala del angular", simbolo: "N<sub>Rd,2</sub>", unidad: "kN", valor: r.NRd2, dec: 0, tol: 0.01,
        formula: "F<sub>b,Rd</sub> = k<sub>1</sub>α<sub>b</sub>f<sub>u</sub>dt/γ<sub>M2</sub> ; k<sub>1</sub> = mín(2,8e<sub>2</sub>/d<sub>0</sub> − 1,7 ; 2,5) ; α<sub>b</sub> = mín(e<sub>1</sub>/3d<sub>0</sub> o p<sub>1</sub>/3d<sub>0</sub> − 1/4 ; f<sub>ub</sub>/f<sub>u</sub> ; 1)",
        sustitucion: `k<sub>1</sub> = ${fmt(r.k1, 2)} ; extremo α<sub>b</sub> = ${fmt(r.abE, 2)} → ${fmt(r.FbE, 1)} kN ; interior α<sub>b</sub> = ${fmt(r.abI, 2)} → ${fmt(r.FbI, 1)} kN ; se toma el menor para todos: ${n1}·${fmt(Math.min(r.FbE, r.FbI), 1)} = ${fmt(r.NRd2, 0)} kN`, ref: "EN 1993-1-8 Tabla 3.4 y §3.7(1)",
        nota: "Solo se comprueba la pieza más delgada (el angular, frente a la cartela de " + d.tg + " mm)." }),
      num({ titulo: "Angular a tracción por la sección neta", simbolo: "N<sub>Rd,3</sub>", unidad: "kN", valor: r.NRd3, dec: 0, tol: 0.01,
        formula: "Angular unido por un ala: N<sub>u,Rd</sub> = β<sub>3</sub>A<sub>net</sub>f<sub>u</sub>/γ<sub>M2</sub> ; β<sub>3</sub> entre 0,5 (p<sub>1</sub> ≤ 2,5d<sub>0</sub>) y 0,7 (p<sub>1</sub> ≥ 5d<sub>0</sub>)",
        sustitucion: r.beta ? `β<sub>3</sub> = ${fmt(r.beta, 2)} ; A<sub>net</sub> = ${fmt(d.Aac * 100, 0)} − ${d.tac}·${t.d0} = ${fmt(r.Anet, 0)} mm² → ${fmt(r.NRd3, 0)} kN` : `un tornillo: 2(e<sub>2</sub> − 0,5d<sub>0</sub>)tf<sub>u</sub>/γ<sub>M2</sub> = ${fmt(r.NRd3, 0)} kN`, ref: "EN 1993-1-8 §3.10.3" }),
      num({ titulo: "Resistencia de la unión", simbolo: "N<sub>Rd</sub>", unidad: "kN", valor: r.NRd, dec: 0, tol: 0.01,
        formula: "mín(N<sub>Rd,1</sub> ; N<sub>Rd,2</sub> ; N<sub>Rd,3</sub>)", sustitucion: `mín(${fmt(r.NRd1, 0)} ; ${fmt(r.NRd2, 0)} ; ${fmt(r.NRd3, 0)}) = ${fmt(r.NRd, 0)} kN ; N<sub>Ed</sub> = ${fmt(d.NEd, 0)} → ${ok(d.NEd <= r.NRd)}`, ref: "EN 1993-1-8" }),
      num({ titulo: "Soldadura de la cartela", simbolo: "N<sub>Rd,w</sub>", unidad: "kN", valor: r.NRdw, dec: 0, tol: 0.01,
        formula: "Método simplificado: f<sub>vw,d</sub> = f<sub>u</sub>/(√3β<sub>w</sub>γ<sub>M2</sub>) ; F<sub>w,Rd</sub> = f<sub>vw,d</sub>·a ; dos cordones: 2F<sub>w,Rd</sub>·l",
        sustitucion: `f<sub>vw,d</sub> = ${fmt(r.fvw, 1)} N/mm² ; F<sub>w,Rd</sub> = ${fmt(r.Fw, 1)} N/mm → ${fmt(r.NRdw, 0)} kN ; componente N<sub>Ed</sub>·sen ${d.ang}° = ${fmt(r.NEdh, 0)} kN → ${ok(r.NEdh <= r.NRdw)}`, ref: "EN 1993-1-8 §4.5.3.3" }),
    ];
  },
};

// ---------- Robustez: atado de barras (EN 1991-1-7 Anexo A, SX020) ----------
TIPOS.atado_robustez = {
  nombre: "Atado de barras frente al colapso desproporcionado (clase de consecuencias 2b)",
  norma: "EN 1991-1-7 Anexo A §A.5.1 y §A.6",
  campos: [
    { k: "gk", t: "num", n: "Carga permanente del forjado", u: "kN/m²" }, { k: "qk", t: "num", n: "Sobrecarga de uso", u: "kN/m²" },
    { k: "psi", t: "num", n: "ψ (ψ1 en este caso)", u: "" },
    { k: "s", t: "num", n: "Separación entre atados (ancho tributario)", u: "m" }, { k: "L", t: "num", n: "Luz del atado", u: "m" },
    { k: "Ac", t: "num", n: "Área de forjado que recoge el pilar", u: "m²" },
    { k: "TRdH", t: "num", n: "Resistencia a atado de la unión de la viga (0 = no comprobar)", u: "kN" },
    { k: "TRdV", t: "num", n: "Resistencia a tracción del empalme del pilar (0 = no comprobar)", u: "kN" },
  ],
  pasos(d) {
    const w = d.gk + d.psi * d.qk, Ti = Math.max(75, 0.8 * w * d.s * d.L), Tp = Math.max(75, 0.4 * w * d.s * d.L), Tv = (1.35 * d.gk + 1.5 * d.qk) * d.Ac;
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE");
    const pasos = [
      num({ titulo: "Atado horizontal interior", simbolo: "T<sub>i</sub>", unidad: "kN", valor: Ti, dec: 1,
        formula: "T<sub>i</sub> = 0,8(g<sub>k</sub> + ψq<sub>k</sub>)·s·L ≥ 75 kN", sustitucion: `0,8·(${fmt(d.gk, 2)} + ${fmt(d.psi, 2)}·${fmt(d.qk, 2)})·${fmt(d.s, 2)}·${fmt(d.L, 2)} = ${fmt(0.8 * w * d.s * d.L, 1)} kN → T<sub>i</sub> = ${fmt(Ti, 1)} kN${d.TRdH ? ` ; resistencia de la unión ${fmt(d.TRdH, 0)} kN → ${ok(d.TRdH >= Ti)}` : ""}`, ref: "EN 1991-1-7 ec. A.1",
        nota: "Las vigas actúan como tirantes: si un pilar falla, el forjado cuelga de ellas. Sus uniones tienen que aguantar esta tracción (comprobación como en el SX013)." }),
      num({ titulo: "Atado horizontal perimetral", simbolo: "T<sub>p</sub>", unidad: "kN", valor: Tp, dec: 1,
        formula: "T<sub>p</sub> = 0,4(g<sub>k</sub> + ψq<sub>k</sub>)·s·L ≥ 75 kN", sustitucion: `0,4·${fmt(w, 2)}·${fmt(d.s, 2)}·${fmt(d.L, 2)} = ${fmt(0.4 * w * d.s * d.L, 1)} kN → T<sub>p</sub> = ${fmt(Tp, 1)} kN`, ref: "EN 1991-1-7 ec. A.2",
        nota: "Los atados en la otra dirección (sin carga apreciable) se dimensionan para el mínimo de 75 kN." }),
      num({ titulo: "Atado vertical del pilar", simbolo: "T<sub>v</sub>", unidad: "kN", valor: Tv, dec: 1,
        formula: "T<sub>v</sub> = (γ<sub>G</sub>g<sub>k</sub> + γ<sub>Q</sub>q<sub>k</sub>)·A<sub>c</sub> (mayor carga de una planta sobre el pilar)", sustitucion: `(1,35·${fmt(d.gk, 2)} + 1,5·${fmt(d.qk, 2)})·${fmt(d.Ac, 1)} = ${fmt(Tv, 1)} kN${d.TRdV ? ` ; empalme ${fmt(d.TRdV, 0)} kN → ${ok(d.TRdV >= Tv)}` : ""}`, ref: "EN 1991-1-7 §A.6 (criterio SCI P326)",
        nota: "El pilar debe poder colgar la planta de debajo: los empalmes se comprueban a esta tracción (como en el SX018)." }),
    ];
    return pasos;
  },
};

TIPOS.celosia_pilar = {
  nombre: "Apoyo de una celosía sobre el ala de un pilar con chapa frontal (cortante, SN014)",
  norma: "EN 1993-1-8 Tabla 3.4 · SN014 · γ<sub>M2</sub> = 1,25",
  campos: [
    { k: "pilar", t: "perfil", n: "Pilar" }, { k: "aceroPilar", t: "acero", n: "Acero del pilar" },
    { k: "hU", t: "num", n: "Cordón: canto de cada U", u: "mm" }, { k: "twU", t: "num", n: "Cordón: espesor del alma de la U", u: "mm" }, { k: "nU", t: "num", n: "Número de perfiles U del cordón", u: "" },
    { k: "acero", t: "acero", n: "Acero del cordón y de la chapa" },
    { k: "hp", t: "num", n: "Chapa: altura", u: "mm" }, { k: "bp", t: "num", n: "Chapa: ancho", u: "mm" }, { k: "tp", t: "num", n: "Chapa: espesor", u: "mm" },
    { k: "tornillo", t: "lista", n: "Tornillos", op: ["M16", "M20", "M22", "M24"] }, { k: "grado", t: "lista", n: "Clase", op: ["8.8", "10.9"] },
    { k: "n1", t: "num", n: "Filas horizontales", u: "" }, { k: "n2", t: "num", n: "Columnas verticales", u: "" },
    { k: "e1", t: "num", n: "e1", u: "mm" }, { k: "p1", t: "num", n: "p1", u: "mm" }, { k: "e2", t: "num", n: "e2 (chapa)", u: "mm" }, { k: "e2c", t: "num", n: "e2 (ala del pilar)", u: "mm" }, { k: "p3", t: "num", n: "p3", u: "mm" },
    { k: "a", t: "num", n: "Garganta de la soldadura", u: "mm" }, { k: "VEd", t: "num", n: "Cortante de cálculo", u: "kN" },
  ],
  pasos(d) {
    const c = perfil(d.pilar), mc = ec3.acero(d.aceroPilar, c.tf), m = ec3.acero(d.acero, d.tp), t = un.tornillo(d.tornillo, d.grado), nU = Math.max(1, Math.round(d.nU));
    const r = un.chapaFrontalArticulada({ tw: d.twU }, { hp: d.hp, bp: d.bp, tp: d.tp, fy: m.fy, fu: m.fu }, t, { n1: d.n1, n2: d.n2, e1: d.e1, p1: d.p1, e2: d.e2, e2c: d.e2c, p3: d.p3, a: d.a },
      { acero_viga: d.acero, fyv: m.fy, fyc: mc.fy, tfc: c.tf, nAlmas: nU, hAlma: Math.min(d.hU, d.hp) });
    const ok = (x) => (x ? "CUMPLE" : "NO CUMPLE"), coef = un.COEF_SOLDADURA[d.acero] ?? 0.38;
    return [
      num({ titulo: "Ductilidad de la chapa", simbolo: "d/2,8·√(f<sub>ub</sub>/f<sub>y,p</sub>)", unidad: "mm", valor: r.ductil, dec: 2,
        formula: "t<sub>p</sub> ≤ (d/2,8)√(f<sub>ub</sub>/f<sub>y,p</sub>) o t<sub>f,c</sub> ≤ (d/2,8)√(f<sub>ub</sub>/f<sub>y,c</sub>)", sustitucion: `(${t.d}/2,8)·√(${t.fub}/${m.fy}) = ${fmt(r.ductil, 2)} mm ; t<sub>p</sub> = ${d.tp} mm → ${ok(r.ductilOK)}`, ref: "SN014 §1",
        nota: "La chapa debe ser lo bastante fina para deformarse antes de que rompan los tornillos: así la unión gira como una articulación." }),
      num({ titulo: "Garganta mínima de la soldadura", simbolo: "a<sub>mín</sub>", unidad: "mm", valor: r.amin, dec: 2,
        formula: `a ≥ ${fmt(coef, 2)}·t<sub>w</sub> (${d.acero})`, sustitucion: `${fmt(coef, 2)}·${fmt(d.twU, 1)} = ${fmt(r.amin, 2)} mm ; a = ${d.a} mm → ${ok(d.a >= r.amin)}`, ref: "SN014 §11" }),
      num({ titulo: "Tornillos a cortante", simbolo: "V<sub>Rd,1</sub>", unidad: "kN", valor: r.VRd1, dec: 0, tol: 0.01,
        formula: "V<sub>Rd,1</sub> = 0,8·n·F<sub>v,Rd</sub> (el 0,8 cubre la tracción que aparece en los tornillos al girar)", sustitucion: `F<sub>v,Rd</sub> = ${fmt(r.FvRd, 2)} kN → 0,8·${r.n}·${fmt(r.FvRd, 2)} = ${fmt(r.VRd1, 0)} kN`, ref: "SN014 §3 y EN 1993-1-8 Tabla 3.4" }),
      num({ titulo: "Aplastamiento en la chapa", simbolo: "V<sub>Rd,2</sub>", unidad: "kN", valor: r.VRd2, dec: 0, tol: 0.01,
        formula: "F<sub>b,Rd</sub> = k<sub>1</sub>α<sub>b</sub>f<sub>u,p</sub>dt<sub>p</sub>/γ<sub>M2</sub> ; V<sub>Rd,2</sub> = n·F<sub>b,Rd</sub>", sustitucion: `α<sub>b</sub> = ${fmt(r.ab, 2)} ; k<sub>1</sub> = ${fmt(r.k1, 2)} → F<sub>b,Rd</sub> = ${fmt(r.FbRd, 2)} kN → ${fmt(r.VRd2, 0)} kN`, ref: "SN014 §4" }),
      num({ titulo: "Cortante en las almas del cordón", simbolo: "V<sub>Rd,8</sub>", unidad: "kN", valor: r.VRd8, dec: 0, tol: 0.01,
        formula: "V<sub>Rd,8</sub> = n<sub>U</sub>·0,9·h·t<sub>w</sub>·f<sub>y</sub>/(√3γ<sub>M0</sub>) (con h del perfil si la chapa es más alta)", sustitucion: `${nU}·0,9·${fmt(Math.min(d.hU, d.hp), 0)}·${fmt(d.twU, 1)}·${m.fy}/√3 = ${fmt(r.VRd8, 0)} kN`, ref: "SN014 §10" }),
      num({ titulo: "Resistencia a cortante de la unión", simbolo: "V<sub>Rd</sub>", unidad: "kN", valor: r.VRd, dec: 0, tol: 0.01,
        formula: "mín de los modos comprobados", sustitucion: `mín(${fmt(r.VRd1, 0)} ; ${fmt(r.VRd2, 0)} ; ${fmt(r.VRd8, 0)}) = ${fmt(r.VRd, 0)} kN ; V<sub>Ed</sub> = ${fmt(d.VEd, 0)} → ${ok(d.VEd <= r.VRd)}`, ref: "SN014",
        nota: "El SX da también el aplastamiento en el ala del pilar (1020 kN), la chapa a cortante (646, 697 y 544 kN por bloque): ninguno es determinante." }),
    ];
  },
};
