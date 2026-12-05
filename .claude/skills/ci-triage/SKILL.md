---
name: ci-triage
description: Diagnostica un fallo de CI de AFRODITAS (lint, typecheck, tests, build o E2E), lo clasifica y propone el arreglo mínimo. Úsalo cuando un check de GitHub Actions esté en rojo o cuando un comando de verificación falle en local.
---

# Diagnóstico de CI

1. **Localiza el fallo.** `gh api repos/{owner}/{repo}/commits/{sha}/check-runs` y el log del job en rojo. Quédate con el primer error, no con el último.
2. **Reprodúcelo en local** con el mismo comando: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
3. **Clasifica:**
   - *Regresión real:* el código nuevo rompe un test que describe un comportamiento deseado. Arregla el código.
   - *Test desactualizado:* el comportamiento cambió a propósito. Actualiza el test y di por qué.
   - *Inestable:* pasa al repetir sin cambios. Busca la carrera (ver `MEMORY.md`, «Intentos fallidos») y arréglala; no lo marques como omitido.
   - *Entorno:* versión de Node, dependencia, variable ausente. Arregla el flujo o documenta el requisito.
4. **Trampas conocidas de este repo:**
   - El catálogo de las 33 debe pasar `screenText`: palabras como «forzadas» o «dormida» lo rompen.
   - Los tests de datos comparten una base PGlite por archivo: un test que deja estado afecta al siguiente. Limpia lo que crees.
   - E2E necesita servidor recién arrancado y `localhost` como origen.
   - Con `DATABASE_URL` hace falta `AUTH_SECRET`.
5. **Nunca** desactives, omitas ni pongas en cuarentena un test para conseguir el verde.
6. **Cierra el ciclo:** si el fallo enseñó algo, añade el caso a `eval/` o a `tests/` y una línea a `MEMORY.md`.

Informe: qué falló, causa en una frase, clasificación, arreglo propuesto o aplicado, comando que lo demuestra.
