---
name: design-qa
description: Control de calidad visual de AFRODITAS con capturas reales. Úsalo después de cualquier cambio en src/components, src/app/globals.css o en una página, y antes de dar por terminada una pantalla nueva.
---

# QA de diseño

Un log no demuestra que una pantalla se vea bien. Hay que verla.

1. `npm run build` y arranca en simulación: `PORT=3100 npx next start`.
2. `BASE_URL=http://localhost:3100 npm run screenshots` (añade un filtro de ruta como argumento para ir más rápido). El script falla solo con errores de consola, HTTP ≥ 400 o desborde horizontal.
3. **Abre las capturas** de `artifacts/screens` en móvil y escritorio, y compara con `DESIGN_SYSTEM.md`:
   - ¿Hay una sola cosa que llama la atención, o todo compite?
   - ¿Cada bloque de información es un `Fold` y solo uno está abierto?
   - ¿Late en rojo Ferrari solo lo que coincide?
   - ¿Texto cortado, solapes, botones que se salen, cifras sin alinear?
   - ¿El dock tapa algún control al final de la página en 390 px?
   - ¿Contraste suficiente del texto sobre cristal y sobre portadas?
4. Comprueba estados que el recorrido no pinta: vacío, error, cargando, lista larga, nombre de 40 caracteres.
5. Teclado: tabulador por la página, foco siempre visible, `Enter` y `Espacio` abren los `Fold`.
6. Movimiento reducido: el script ya lo activa; confirma que el estado se entiende sin animación.
7. Detecta → corrige → vuelve a capturar. No des por bueno un arreglo que no has visto.

Informe: lista de pantallas revisadas, problemas encontrados con la captura correspondiente y qué se corrigió.
