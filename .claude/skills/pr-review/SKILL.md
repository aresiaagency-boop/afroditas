---
name: pr-review
description: Revisa un PR o un diff de AFRODITAS contra las reglas del proyecto: permisos en servidor, privacidad entre Amantes y Amados, filtro de seguridad, migraciones, diseño plegable. Úsalo al abrir o actualizar un PR, o antes de hacer commit de un cambio grande.
---

# Revisión de cambios

Lee `CLAUDE.md` (reglas de revisión y líneas rojas) y el diff completo. Después comprueba, en este orden:

## 1. Permisos y privacidad
- Cada Server Action nueva empieza por `guard("<permiso>", …)` y el permiso existe en `src/lib/auth/rbac.ts`.
- Cada consulta nueva en `src/lib/repos` filtra por el usuario que pregunta. Busca `WHERE` sin `user_id`, `pro_id`, `member_id` u `owner_id`.
- Nada devuelve los deseos de un Amado a quien él no eligió, ni la nota privada del otro, ni piezas del reservado sin permiso vigente.
- El relato y la guía salen de `detailFor(rol)`; el cliente no recibe la versión que no le toca.
- Hay un test de «quien no debe, no puede» por cada permiso nuevo.

## 2. Líneas rojas
- Ningún flujo pone precio, reserva o confirma un encuentro.
- Ningún agente envía, publica o escribe a alguien sin que una persona pulse el botón.
- El texto escrito por personas pasa por `safetyError()`; el texto nuevo del catálogo pasa `screenText`.
- Ningún secreto, URL interna con credenciales ni dato personal real en el diff.

## 3. Datos
- Migración nueva, no una editada. Funciona en PGlite y en PostgreSQL 16.
- SQL parametrizado. Índices para las consultas nuevas que filtran por columna no indexada.
- El seed sigue siendo ficticio y determinista.

## 4. Interfaz
- Información nueva dentro de un `Fold`; como mucho uno abierto por defecto.
- El latido Ferrari solo marca coincidencias.
- Se dice Amante y Amado. Botones con verbo. Vacíos que invitan a actuar.
- Foco visible, `aria-label` en iconos, funciona con movimiento reducido.
- La pantalla está en `scripts/screenshots.mjs`.

## 5. Evidencia
- `lint`, `typecheck`, `test`, `build` ejecutados. Si toca interfaz, `e2e` y capturas.
- La descripción no afirma nada que no se haya ejecutado.

Informe: hallazgos ordenados por gravedad, cada uno con archivo y línea, qué pasa y cómo se reproduce. Sin hallazgos, dilo.
