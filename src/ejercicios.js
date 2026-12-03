// Biblioteca de ejercicios. Cada ejercicio = tipo + datos. Los datos se pueden editar
// en la web (o aquí) y los pasos se recalculan solos con el motor.
// "ref" indica el ejemplo resuelto de la carpeta 1-Ascem con el que coincide.

export const EJERCICIOS = [
  {
    id: "pilar-arriostrado", ref: "SX002", tipo: "pilar_compresion", tema: "Pilares",
    titulo: "Pilar articulado con arriostramientos intermedios",
    enunciado: "Pilar de un edificio de varias plantas, articulado en ambos extremos, de 10,5 m de altura. En el plano débil está arriostrado cada 3,5 m. Comprueba su resistencia a pandeo.",
    datos: { perfil: "HEA 260", acero: "S235", L: 10.5, beta_y: 1.0, Lcr_z: 3.5, NEd: 1000 },
  },
  {
    id: "pilar-empotrado", ref: "SX004", tipo: "pilar_compresion", tema: "Pilares",
    titulo: "Pilar no esbelto con base empotrada en el plano débil",
    enunciado: "Pilar de 8 m de altura. Articulado en el plano fuerte (Lcr,y = L) y con Lcr,z = 0,7·L en el plano débil. Comprueba el pandeo por flexión.",
    datos: { perfil: "HEB 300", acero: "S235", L: 8.0, beta_y: 1.0, Lcr_z: 5.6, NEd: 2000 },
  },
  {
    id: "pilar-portico-intraslacional", ref: "SX010 (a)", tipo: "pilar_portico", tema: "Pilares",
    titulo: "Pilar continuo en pórtico intraslacional",
    enunciado: "Pilar intermedio de un edificio de varias plantas con vigas de 7 m a ambos lados. Calcula la longitud de pandeo con los factores de distribución y comprueba el pilar a compresión.",
    datos: { perfil: "HEA 200", acero: "S355", L: 4.0, L_sup: 3.5, perfil_sup: "HEA 200", L_inf: 4.0, perfil_inf: "HEA 240",
             viga_sup: "IPE 450", viga_inf: "IPE 500", Lv: 7.0, traslacional: false, NEd: 743 },
  },
  {
    id: "pilar-portico-traslacional", ref: "SX010 (b)", tipo: "pilar_portico", tema: "Pilares",
    titulo: "Pilar continuo en pórtico traslacional",
    enunciado: "El mismo pilar, pero en un pórtico sin arriostrar (modo traslacional). Observa cuánto aumenta la longitud de pandeo.",
    datos: { perfil: "HEA 200", acero: "S355", L: 4.0, L_sup: 3.5, perfil_sup: "HEA 200", L_inf: 4.0, perfil_inf: "HEA 240",
             viga_sup: "IPE 450", viga_inf: "IPE 500", Lv: 7.0, traslacional: true, NEd: 743 },
  },
  {
    id: "pilar-portico-nave", ref: "SX029", tipo: "pilar_flexocompresion", tema: "Pilares",
    titulo: "Pilar de pórtico de nave a flexocompresión",
    enunciado: "Pilar de un pórtico de nave de 30 m (bases articuladas, nudos de cabeza rígidos). Para la combinación con nieve el análisis da NEd = 161,5 kN, VEd = 122,4 kN y My,Ed = 755 kNm en cabeza, con ley triangular (ψ = 0). El pilar solo está arriostrado fuera del plano en sus extremos. Comprueba la sección y la estabilidad con el Anexo A.",
    datos: { perfil: "IPE 600", acero: "S275", L: 5.99, Lcr_y: 5.99, Lcr_z: 5.99, NEd: 161.5, MEd: 755, VEd: 122.4, psi: 0 },
  },
  {
    id: "placa-base-compresion", ref: "SX019", tipo: "placa_base", tema: "Uniones y apoyos",
    titulo: "Placa base de pilar a compresión",
    enunciado: "Pilar HEA 360 con un axil de cálculo de 1500 kN sobre cimentación de hormigón C25/30 de dimensiones aún desconocidas (α = 1,5). Placa de acero S235 de 340 × 390 mm. Comprueba la resistencia y obtén el espesor mínimo de la placa.",
    datos: { perfil: "HEA 360", NEd: 1500, fck: 25, acero: "S235", bp: 340, hp: 390, alfa: 1.5 },
  },
  {
    id: "union-chapa-frontal", ref: "SX012", tipo: "union_chapa_frontal", tema: "Uniones y apoyos",
    titulo: "Unión articulada de viga a ala de pilar con chapa frontal",
    enunciado: "Viga IPE 300 unida al ala de un pilar HEA 200 con chapa frontal de 230 × 200 × 10 mm (S235), 6 tornillos M20 8.8 sin pretensar (3 filas × 2) y soldadura de 4 mm de garganta. Cortante de cálculo 200 kN. Comprueba ductilidad, soldadura, resistencia a cortante y resistencia de atado.",
    datos: { viga: "IPE 300", pilar: "HEA 200", acero: "S235", VEd: 200, hp: 230, bp: 200, tp: 10, tornillo: "M20", grado: "8.8", n1: 3, e1: 45, p1: 70, p3: 100, a: 4 },
  },
  {
    id: "union-cartela", ref: "SX013", tipo: "union_cartela", tema: "Uniones y apoyos",
    titulo: "Unión articulada con cartela a ala de pilar",
    enunciado: "Viga IPE 300 unida al ala de un pilar HEA 200 (S235) con una cartela de 230 × 110 × 10 mm soldada al pilar (a = 5 mm) y 3 tornillos M20 8.8 en una fila vertical: e1 = 45, p1 = 70, e2 = 50, e2,b = 50 y z = 60 mm. VEd = 100 kN. Comprueba la soldadura, los tornillos, el aplastamiento de cartela y alma, la ductilidad y la resistencia de atado.",
    datos: { viga: "IPE 300", pilar: "HEA 200", acero: "S235", VEd: 100, hp: 230, bp: 110, tp: 10, tornillo: "M20", grado: "8.8", n1: 3, e1: 45, p1: 70, e2: 50, e2b: 50, z: 60, a: 5 },
  },
  {
    id: "empalme-pilar", ref: "SX018", tipo: "empalme_pilar", tema: "Uniones y apoyos",
    titulo: "Empalme de pilar sin contacto HE 260 A sobre HE 300 B",
    enunciado: "Empalme sin contacto entre un HE 260 A (superior) y un HE 300 B (inferior), S355, con platabandas de ala 260 × 12 × 690 (forros de 25 mm) y de alma 150 × 8 × 350, tornillos M24 8.8. Axil de cálculo 825 kN (permanentes) + 942 kN (variables), momento nominal 15 kNm y fuerza de atado 400 kN. Comprueba platabandas, grupos de tornillos, alma del pilar y atado.",
    datos: { superior: "HEA 260", inferior: "HEB 300", acero: "S355", NG: 825, NQ: 942, M: 15, Nu: 400, tornillo: "M24", grado: "8.8",
      bfp: 260, tfp: 12, nfp: 8, e1fp: 50, p1fp: 80, p1j: 110, e2fp: 55, p2fp: 150, tpa: 25, bwp: 150, twp: 8, nwp: 4, e1wp: 40, p1wp: 80, e2wp: 35, p2wp: 80, e1w: 50 },
  },
  {
    id: "viga-forjado-sin-arriostrar", ref: "SX001", tipo: "viga_lateral", tema: "Vigas",
    titulo: "Viga de forjado sin arriostrar lateralmente",
    enunciado: "Viga secundaria de forjado (no mixta) de 5,7 m, separada 2,5 m. Losa de 12 cm (2,88 kN/m²) + tabiquería 0,75 kN/m², sobrecarga de uso 2,5 kN/m². Solo está sujeta lateralmente en los apoyos y la carga actúa en el ala superior.",
    datos: { perfil: "IPE 330", acero: "S235", L: 5.7, separacion: 2.5, gk_sup: 3.63, qk_sup: 2.5, carga_en_ala_sup: true },
  },
  {
    id: "viga-cubierta-correas", ref: "SX003", tipo: "viga_arriostrada", tema: "Vigas",
    titulo: "Viga de cubierta arriostrada por correas",
    enunciado: "Viga de cubierta biapoyada de 15 m, con 6 m de ancho tributario. Correas cada 2,5 m en el ala superior y tornapuntas cada 5 m en el inferior. Cubierta 0,30 kN/m², nieve 0,60 kN/m², viento de succión −0,50 kN/m². Contraflecha de 30 mm.",
    datos: { perfil: "IPE 400", acero: "S235", L: 15, separacion: 6, gk_sup: 0.30, qk_sup: 0.60, wk_sup: -0.50, Lc_sup: 2.5, Lc_inf: 5.0, contraflecha: 30 },
  },
  {
    id: "cargas-nave", ref: "SX016", tipo: "cargas_cubierta", tema: "Cubiertas",
    titulo: "Cargas de viento y nieve en una nave a dos aguas",
    enunciado: "Nave de 30 m de luz y 72 m de longitud, pórticos cada 7,2 m, altura de cumbrera 7,3 m y pendiente de 5°. Terreno de categoría II, vb,0 = 26 m/s. Nieve: zona 2, altitud 175 m. Obtén las cargas características de viento (cpi = +0,2) y nieve sobre un pórtico interior.",
    datos: { vb0: 26, categoria: "II", h: 7.3, d: 30, b: 72, alfa: 5, s: 7.2, cpi: 0.2, zona: 2, A: 175 },
  },
  {
    id: "correa-ipe", ref: "SX021", tipo: "correa", tema: "Cubiertas",
    titulo: "Correa IPE con chapa grecada",
    enunciado: "Correa biapoyada de 7,2 m, separadas 3 m. Cubierta 0,24 kN/m², nieve 0,618 kN/m² y viento de succión 0,73 kN/m². La chapa grecada (0,7 mm, greca de 40 mm) está fijada al ala superior. Comprueba si la chapa arriostra la correa, la flexión con nieve, el pandeo lateral con succión, el cortante y la flecha.",
    datos: { perfil: "IPE 180", acero: "S275", L: 7.2, s: 3.0, gk_sup: 0.24, nieve: 0.618, viento: 0.73, t_chapa: 0.7, h_chapa: 40 },
  },
  {
    id: "viga-nave-agricola", ref: "Propio", tipo: "viga_lateral", tema: "Vigas",
    titulo: "Jácena de almacén agrícola (práctica)",
    enunciado: "Jácena de 7 m que soporta un forjado de almacén con separación de 4 m. Permanente 3,0 kN/m², sobrecarga 5,0 kN/m² (almacén). Sin arriostramiento lateral intermedio. Elige un perfil que cumpla.",
    datos: { perfil: "IPE 450", acero: "S275", L: 7.0, separacion: 4.0, gk_sup: 3.0, qk_sup: 5.0, carga_en_ala_sup: true },
  },
  {
    id: "celosia-cordon-superior", ref: "SX017", tipo: "cordon_empresillado", tema: "Celosías",
    titulo: "Cordón superior empresillado de una celosía de cubierta",
    enunciado: "Celosía de 30 m de luz y pendiente 5° en la nave del SX016, con paneles de 1,5 m en planta. El cordón superior son dos UPE 160 en S355 separados por presillas UPE 80 de 200 mm cada 1,0 m; las correas lo arriostran cada dos nudos. La barra más cargada (8-9) tiene NEd = 721 kN de compresión (permanente + nieve) y 262 kN de tracción (permanente + viento). Comprueba el pandeo en el plano, el pandeo del elemento armado fuera del plano, cada cordón entre presillas y las presillas.",
    datos: { cordon: "UPE 160", presilla: "UPE 80", acero: "S355", panel: 1.5, alfa: 5, paneles_correa: 2, a: 1.0, l_pres: 200, NEd: 721, NtEd: 262 },
  },
  {
    id: "celosia-diagonal", ref: "SX017", tipo: "barra_celosia", tema: "Celosías",
    titulo: "Diagonal de celosía UPE 80",
    enunciado: "Diagonales de la misma celosía en UPE 80 S355, de 1,31 m entre nudos. La más comprimida (12-2) lleva 189 kN y la más traccionada (1-12) 214 kN. Comprueba el pandeo en el plano (Lcr = 0,9·L), fuera del plano (Lcr = L) y la tracción.",
    datos: { perfil: "UPE 80", acero: "S355", L: 1.31, kplano: 0.9, NEd: 189, NtEd: 214 },
  },
  {
    id: "viento-cubierta-cte", ref: "UCLM Correas 2008", tipo: "viento_cubierta_cte", tema: "Acciones CTE (naves agroindustriales)",
    titulo: "Viento en la cubierta de una nave en Albacete",
    enunciado: "Nave a dos aguas en Albacete (zona eólica A) de 18 m de luz, 60 m de longitud, pilares de 5 m y pendiente del 20 %. Terreno rural llano sin obstáculos (grado II). Obtén las cargas de viento sobre la cubierta según el DB SE-AE: viento transversal de presión (V1) y de succión (V2), viento longitudinal (V3), y la presión y succión interior por los huecos.",
    datos: { zona: "A", grado: "II", d: 18, b: 60, hp: 5, pendiente: 20 },
  },
  {
    id: "correa-cte", ref: "UCLM Correas 2008", tipo: "correa_cte", tema: "Acciones CTE (naves agroindustriales)",
    titulo: "Correa IPE de la nave de Albacete",
    enunciado: "Correas IPE 120 S275 continuas de dos vanos sobre pórticos cada 6 m, con tirantillas a mitad de vano. Cubierta de panel sándwich de 0,30 kN/m² y separación máxima entre correas de 1,75 m. Viento del ejercicio anterior (0,59 y −1,65 kN/m²), nieve 0,60 kN/m² y mantenimiento 0,40 kN/m². Forma las combinaciones del CTE, comprueba la flexión esviada, la flecha (l/300) y la fuerza de arranque del anclaje.",
    datos: { perfil: "IPE 120", acero: "S275", l: 6, vanos: 2, n: 2, d: 18, pendiente: 20, smax: 1.75, g_cub: 0.30, g_correa: 0.10, q_pres: 0.59, q_succ: -1.65, nieve: 0.60, mant: 0.40 },
  },
  {
    id: "viento-pilares-cte", ref: "UCLM Pilares 2008", tipo: "viento_pilares_cte", tema: "Acciones CTE (naves agroindustriales)",
    titulo: "Viento en los pilares laterales de la nave de Albacete",
    enunciado: "Misma nave de Albacete (18 × 60 m, pilares de 5 m, 20 %, zona A, grado II) con pórticos cada 6 m. Los pilares HEB 200 de S275 están empotrados en la base y unidos en cabeza por una cercha que les transmite 120 kN. Obtén las cargas de viento sobre los pilares de barlovento y sotavento con presión y succión interior, los esfuerzos en la base y comprueba la sección.",
    datos: { zona: "A", grado: "II", d: 18, b: 60, hp: 5, pendiente: 20, Sp: 6, perfil: "HEB 200", acero: "S275", R: 120 },
  },
  {
    id: "c-conformada-flexion", ref: "SX022", tipo: "c_flexion", tema: "Conformados en frío",
    titulo: "Sección C 200 × 74/66 × 2 a flexión",
    enunciado: "Perfil C con reborde conformado en frío, h = 200 mm, alas de 74 (comprimida) y 66 mm, reborde de 20,8 mm, r = 3 mm, t<sub>nom</sub> = 2 mm (núcleo 1,96 mm), f<sub>yb</sub> = 350 N/mm². Calcula sus propiedades eficaces a flexión alrededor del eje fuerte con el ala ancha comprimida: anchos eficaces, pandeo distorsional del rigidizador de borde, alma eficaz, I<sub>eff</sub> y W<sub>eff</sub>.",
    datos: { h: 200, b1: 74, b2: 66, c: 20.8, r: 3, tnom: 2, t: 1.96, fyb: 350 },
  },
  {
    id: "c-conformada-compresion", ref: "SX023", tipo: "c_compresion", tema: "Conformados en frío",
    titulo: "Sección C 200 × 74/66 × 2 a compresión",
    enunciado: "El mismo perfil C sometido a compresión centrada. Las dos alas y el alma están comprimidas: calcula los anchos eficaces, el pandeo distorsional de los dos rigidizadores (acoplados por k<sub>f</sub>) y el área eficaz.",
    datos: { h: 200, b1: 74, b2: 66, c: 20.8, r: 3, tnom: 2, t: 1.96, fyb: 350 },
  },
  {
    id: "montante-compresion", ref: "SX024", tipo: "montante_compresion", tema: "Conformados en frío",
    titulo: "Montante de muro C 100 × 40 × 1 a compresión",
    enunciado: "Montante de 2,75 m cada 0,6 m, C 100 × 40 × 15 × 1 (núcleo 0,96 mm), f<sub>yb</sub> = 350 N/mm², con paneles a los dos lados que impiden el pandeo débil y el torsional. Recibe un forjado de 5 m (1,0 kN/m² permanente, 2,5 kN/m² de uso) y 10 kN ELU de las plantas superiores. W<sub>eff,z,com</sub> = 1274 mm³. Comprueba la sección teniendo en cuenta el desplazamiento del centro de gravedad eficaz.",
    datos: { h: 100, b1: 40, b2: 40, c: 15, r: 3, tnom: 1, t: 0.96, fyb: 350, L: 5, s: 0.6, gk: 1.0, qk: 2.5, Q: 10, Wz: 1274 },
  },
  {
    id: "montante-traccion", ref: "SX025", tipo: "montante_traccion", tema: "Conformados en frío",
    titulo: "Montante C 100 × 40 × 1 a tracción",
    enunciado: "El mismo montante (A<sub>g</sub> = 198 mm², f<sub>u</sub> = 420 N/mm², perfilado en rodillos con 4 pliegues de 90°) sometido a una tracción de cálculo de 48,02 kN. Aprovecha el aumento del límite elástico por el conformado.",
    datos: { Ag: 198, t: 0.96, fyb: 350, fu: 420, n: 4, k: "7", NEd: 48.02 },
  },
  {
    id: "vigueta-conformada", ref: "SX026", tipo: "vigueta_conformada", tema: "Conformados en frío",
    titulo: "Vigueta de forjado C 200 conformada",
    enunciado: "Vigueta biapoyada de 5 m cada 0,6 m con la sección C 200 × 74/66 × 2 del SX022. Permanente 0,47 kN/m (perfil + losa ligera), uso 1,50 kN/m. Alas sujetas lateralmente en continuo y apoyo de 80 mm. Comprueba flexión, cortante, carga local en el apoyo y la flecha con la inercia ficticia.",
    datos: { h: 200, b1: 74, b2: 66, c: 20.8, r: 3, tnom: 2, t: 1.96, fyb: 350, L: 5, qG: 0.47, qQ: 1.5, ss: 80 },
  },
  {
    id: "union-autorroscante", ref: "SX028", tipo: "union_autorroscante", tema: "Conformados en frío",
    titulo: "Montante atornillado a un cabio con autorroscantes",
    enunciado: "Montante C 100 × 40 × 1,5 (núcleo 1,46 mm, A = 298 mm²) unido al ala inferior de un cabio C (núcleo 1,16 mm) con 4 tornillos autorroscantes de 6,3 mm, dos a cada lado; e₁ = e₂ = p₁ = 20 mm. f<sub>u</sub> = 420 N/mm², F<sub>v,Rk</sub> = 13,5 kN según el fabricante. Esfuerzo de cálculo 12 kN.",
    datos: { d: 6.3, nf: 4, e1: 20, e2: 20, p1: 20, t: 1.16, t1: 1.46, A1: 298, nAg: 2, fu: 420, FvRk: 13.5, NEd: 12 },
  },
];
