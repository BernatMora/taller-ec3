# Taller EC3

Ejercicios paso a paso de estructuras de acero según los Eurocódigos (EN 1993) y el CTE (DB SE-AE, DB SE-A).
Cada ficha tiene esquema, datos editables y corrección inmediata de cada paso.

**Uso:** abre la web publicada en GitHub Pages. No necesita servidor ni instalación.

## Apartados

- Pilares, vigas, cubiertas y celosías (ejemplos SX de Access Steel)
- Uniones y apoyos (placa base, chapa frontal, cartela, empalme de pilar)
- Acciones CTE en naves agroindustriales (viento en cubierta y pilares, correas)
- Conformados en frío (EN 1993-1-3)

Los ejercicios propios se guardan en el navegador de cada usuario y se pueden exportar e importar como JSON.

## Desarrollo

Módulos ES sin dependencias en `src/`. Los tests contrastan cada cálculo con su ejemplo de referencia:

```
node --test test/*.test.js
```

Para probar en local: `python3 -m http.server` y abrir `http://localhost:8000`.

> Herramienta de apoyo docente. Comprueba siempre los resultados antes de usarlos en un proyecto.
