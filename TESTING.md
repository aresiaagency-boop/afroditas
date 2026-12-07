# Pruebas

Lo que no se ejecuta no está verificado. Este documento dice qué se ejecuta, cómo y qué queda fuera.

## Capas

| Capa | Comando | Qué cubre |
|---|---|---|
| Estático | `npm run lint` · `npm run typecheck` | ESLint y TypeScript estricto |
| Unidad e integración | `npm test` | 6 archivos: 5 sobre PGlite con migraciones y seed reales y 1 de interfaz (HTML de componentes de servidor, sin navegador) |
| Evaluaciones | `npm run eval` | `eval/*.jsonl`: filtro de seguridad, agentes, chispas |
| Compilación | `npm run build` | `next build` |
| Extremo a extremo | `npm run e2e` | 39 comprobaciones con navegador real, los tres roles |
| Visual | `npm run screenshots` | Todas las pantallas por rol, 390 px y 1440 px |
| Maquetación | `npm run audit:layout` | Solapes, desbordes, barras fijas, simetría, objetivos táctiles y texto cortado en 10 tamaños, por rol |

### Archivos de test

- `tests/security.test.ts` firma HMAC y JWT, cifrado, cursor, límites, RBAC, filtro.
- `tests/data.test.ts` feed con cursor, visibilidad, mensajes, panel en vivo.
- `tests/experiences.test.ts` catálogo de las 33 experiencias, dos voces, afinidad, llamas y match, Amante sin verificar, chispas, memoria, reservado.
- `tests/interface.test.ts` nombres nuevos del catálogo, textos de Las Diosas (filtro y leyenda marcada), `Constellation` en sus dos modos, títulos con luz, aviso de seguridad, nombres antiguos que no deben volver, redirección de `/heritage`.
- `tests/worker.test.ts` reintentos del outbox, backoff, sondeo de medios.
- `tests/evals.test.ts` ejecuta los casos de `eval/`.
- `tests/temples.test.ts` Templos de Placer: lo que no se construye (esquema sin turnos ni caja, presencia solo de la propia Amante, nada que envíe publicidad), quién ve la red, eventos por rango, pasaporte y código de recepción, reseñas, conformidad, puntuación de confianza (no cambia al añadir encuentros), ayuda confidencial, código de afiliación y panel de Dirección sin personas.

## Evaluaciones (`eval/`)

Un caso por línea. Cada fallo real en producción se añade aquí antes de arreglarlo.

| Archivo | Mide |
|---|---|
| `safety.jsonl` | Que el filtro bloquea lo prohibido y deja pasar lo legítimo (incluye frases del catálogo) |
| `agents.jsonl` | Que cada agente se identifica como IA, no pone precio ni cierra citas |
| `sparks.jsonl` | Que las chispas usan lo compartido y el último recuerdo, son como mucho tres y no negocian |
| `templos.jsonl` | La puntuación de confianza de Amante, Amado y Templo, con casos gemelos «más encuentros, misma puntuación» |

## E2E

```bash
npm run build
PORT=3100 npx next start        # sin DATABASE_URL: simulación
```

```bash
BASE_URL=http://localhost:3100 npm run e2e
```

- Necesita un servidor **recién arrancado**: crea datos y espera el estado del seed.
- Usa `localhost`, no `127.0.0.1`: el login de demostración comprueba el origen.
- Contra PostgreSQL real: `DATABASE_URL`, `AUTH_SECRET`, `ALLOW_DEMO_LOGIN=true`, migrar, `npm run db:seed-demo`; entre ejecuciones, vaciar tablas y Redis.

Recorrido: puertas de acceso → Amado (feed, comentario, filtro, solicitud, mensaje, las 33 experiencias, relato,
coincidencias, llama) → Amante (Panel de control de Diosas plegado, solicitud, agenda, ganancias, agentes, medios,
publicación, corresponder, chispa, guía, permiso del reservado) → Amado (ve lo que le abrieron, match)
→ Administración (moderación y auditoría).

## Visual

```bash
BASE_URL=http://localhost:3100 npm run screenshots
```

Falla con errores de consola, respuestas ≥ 400 o desborde horizontal. Las capturas quedan en
`artifacts/screens` (ignorado por git). Hay que abrirlas y mirarlas: jerarquía, solapes, textos cortados,
que solo lata lo que coincide. `SCALE=2` para capturas que vaya a ver una persona.

## Maquetación

```bash
BASE_URL=http://localhost:3100 npm run audit:layout            # todo: unos 3 minutos
BASE_URL=http://localhost:3100 npm run audit:layout -- --role=member --route=/llamas --vp=320x640,390x844 --shots
```

`scripts/layout-audit.mjs` recorre con cada rol las pantallas de `scripts/screenshots.mjs` (más listas vacías,
pantallas compartidas vistas por otro rol y cuatro diálogos abiertos) en 320×640, 360×740, 390×844, 414×896,
768×1024, 844×390 (horizontal), 390×480 (el chat con el teclado abierto) y 1280, 1440 y 1920 de ancho. En cada una
mide plegado, con todos los pliegues abiertos y con alias y nombres largos:

| Regla | Qué mira |
|---|---|
| `overflow-x` | El documento, un texto, una caja o un diálogo que se sale de la pantalla |
| `overlap` | Dos textos, botones, enlaces, chips o campos cuyas cajas se cortan |
| `covered` | Algo bajo la cabecera fija o la barra inferior, anclas sin margen, pestaña activa fuera de su tira, contenido que obliga a deslizar de lado |
| `symmetry` | Márgenes laterales iguales y un solo margen por tamaño, centrados, filas con el mismo alto y ancho, listas con la misma separación, pliegues alineados |
| `tap-target` | Objetivos de 44×44 px y 8 px entre vecinos |
| `clipped-text` | Texto que se sale de su caja, puntos suspensivos, texto de ayuda de un campo que no cabe, texto recortado por una caja con `overflow: hidden` |
| `safe-area` | `env(safe-area-inset-bottom)` en la barra inferior y en el final de la página |

Sale con código 1 y una lista legible si hay hallazgos; el detalle queda en `artifacts/layout-audit.json`.
Lo que se monta o se recorta a propósito está en `INTENTIONAL` (`scripts/layout-rules.mjs`), cada entrada con su
porqué: es una lista corta y `tests/layout.test.ts` vigila que lo siga siendo. `eval/layout.jsonl` guarda los casos
que una vez fallaron; la auditoría los comprueba al final y el test, su formato. Con `--shots` deja capturas de
pantalla (no de página entera: en esas la barra fija sale a media página) arriba, en medio y abajo a 390 y 360 px.

No ve lo que no es geometría: una jerarquía rota, un color sin contraste, un texto feo partido en tres líneas.
Las capturas hay que mirarlas igual.

## Velocidad

`npm run perf` (`scripts/perf.mjs`, servidor recién arrancado, `BASE_URL` con `localhost`) mide y compara con los
presupuestos de `eval/perf.jsonl`; sale con código 1 si alguno se supera.

- **HTTP** con `curl`: espera hasta el primer byte (primera petición y mediana de cinco) y peso del HTML. `-- --http` mide solo esto y sirve contra producción.
- **Navegador** (Chromium sin GPU, CPU ×4, 4G simulada, 390×844 y 1440×900): FCP, LCP, CLS, TBT, JS/CSS/fuentes transferidos, fps al hacer scroll y tiempo de respuesta al tocar la barra inferior.
- **En reposo**: milisegundos de CPU por segundo que gasta la página sin que nadie la toque (estilo, pintado, capas, raster), sin frenar la CPU. Es el número más estable y el que delata una animación cara.
- `-- --cold` mide el arranque en frío de `next start`; `PERF_CSS="…"` inyecta CSS para saber cuánto cuesta un efecto antes de tocarlo; `-- --runs 3` repite y da la mediana.

Los números valen para comparar un cambio con otro en la misma máquina. No son los de un teléfono ni una red reales:
eso, y PostgreSQL real, siguen sin medir.

## Estado a 2026-12-05

| Comprobación | Resultado |
|---|---|
| `eslint .` | limpio |
| `tsc --noEmit` | limpio |
| `vitest run` | 127 de 127 |
| `next build` | correcto, 28 rutas |
| E2E en simulación | 39 de 39 |
| E2E con PostgreSQL 16 + Redis + n8n 2.50.7 locales | 39 de 39, eventos entregados |
| Migraciones 0001–0004 en PostgreSQL 16 | aplicadas |
| Alta nueva (`/bienvenida`) y verificación de Amante, contra PostgreSQL local | 9 comprobaciones manuales con navegador, todas correctas |
| Capturas | 46, sin errores de consola, HTTP ni desbordes; revisadas a ojo las pantallas nuevas |

| Imagen Docker del worker | construye y arranca |
| `npm run doctor` | probado con servicios locales en pie y caídos |
| n8n real (EasyPanel) · enrutador | `npm run n8n:deploy -- --verify --relay`: 6 de 6 (firmado 200, repetido 200, sin token 401, cuerpo manipulado 401, otro secreto 403, token de otro evento 401) |
| Vercel real · build de vista previa | correcto (estado READY); la app desplegada no se ha abierto ni probado |

Con el cambio de voz y luz (V4.2) se han repetido, en simulación, `eslint`, `tsc`, `vitest`, `next build`, E2E y capturas
(más una pasada de desbordes a 360, 640, 700, 768, 900, 1024 y 1100 px). Las filas de PostgreSQL, Redis, n8n, Docker,
`doctor` y Vercel son anteriores a ese cambio y no se han repetido con él.

## Estado a 2026-12-07 (Templos de Placer, rama `wt-templos`)

| Comprobación | Resultado |
|---|---|
| `eslint .` · `tsc --noEmit` · `next build` | limpios |
| `vitest run` | 280 de 280 (12 archivos) |
| E2E en simulación | 98 de 98 |
| E2E con PostgreSQL 16.15 local (sin Redis ni n8n) | 98 de 98 |
| Migraciones 0001–0009 con `npm run db:migrate` en PostgreSQL 16.15 | aplicadas |
| `npm run db:seed-demo` en PostgreSQL 16.15 | 17 cuentas |
| `audit:layout` | sin hallazgos |

La entrada de demostración tiene un cuarto perfil, «Amado con Oro» (Mateo), para ver y medir lo que ese paquete no abre.

## Estado a 2026-12-07 (facturación y cobros)

| Comprobación | Resultado |
|---|---|
| `npm test` | 434 tests en 15 archivos |
| `tests/invoicing.test.ts` + `eval/facturacion.jsonl` | 65 tests, 23 casos: IBAN, tipo de factura, totales, firma de Redsys, casamiento de extracto |
| `npm run e2e` en simulación | 164 de 164 |
| `npm run e2e` contra PostgreSQL 16.15, modo real | 164 de 164 |
| `npm run tpv:check` (modo real, clave pública de pruebas de Redsys) | 19 de 19 |
| `npm run audit:layout` en `/pagos`, `/contrato`, `/facturas/[id]`, `/admin/facturacion`, `/membresias` | Sin hallazgos |

Para el E2E en modo real hacen falta, además de `ALLOW_DEMO_LOGIN=true`, los datos de una sociedad de prueba:
`BILLING_ISSUER_NAME`, `BILLING_ISSUER_NIF`, `BILLING_ISSUER_ADDRESS` y `BILLING_ISSUER_IBAN` (un IBAN válido que
no sea `ES91 2100 0418 4502 0005 1332`, que es el que firma el Amado en la prueba). Sin ellos no se emite la factura.

`tpv:check` necesita una base recién sembrada y el servidor arrancado con `REDSYS_MERCHANT_CODE`,
`REDSYS_SECRET_KEY`, `REDSYS_ENV=test` y `REDSYS_BIZUM=true`. No prueba un pago real ni la aceptación del banco.

## Estado a 2026-12-07 (cuenta de club, casa y adjunto de contenido)

| Comprobación | Resultado |
|---|---|
| `npm test` | 480 tests en 16 archivos |
| `tests/house.test.ts` + `eval/contenido.jsonl` | 46 tests, 18 casos: tipo de archivo, recorte centrado y ficha |
| `npm run e2e` en simulación | 191 de 191 |
| `npm run e2e` contra PostgreSQL 16.15, modo real | 191 de 191 |
| Alta de un club desde la bienvenida, modo real | 5 de 5 (guion puntual, no está en el E2E: necesita una cuenta sin bienvenida) |
| `npm run audit:layout` en las pantallas nuevas y cambiadas | Sin hallazgos |

Con la comisión de Templo (migración 0015): 492 tests en 17 archivos (`tests/temple-commission.test.ts`, 12), E2E 194 de 194
en simulación y contra PostgreSQL 16.15 en modo real, y maquetación sin hallazgos en `/templo`, `/studio/templos` y `/admin/finanzas`.

## Fuera de la verificación

La app en ejecución sobre Vercel (las vistas previas piden sesión de Vercel), PostgreSQL, Redis y worker de EasyPanel,
el flujo de salud de n8n, Google OAuth, OpenAI, Higgsfield y Evolution en vivo,
n8n 1.x, lectores de pantalla reales, carga y rendimiento, auditoría de
seguridad externa. Ver `MEMORY.md`.

## Maker y Verifier

El Maker cambia código y deja los tests escritos. El Verifier (`.claude/agents/verifier.md`) parte de
un árbol limpio, ejecuta todas las capas, mira las capturas y lee los logs del servidor. Informa con
evidencia; no arregla. Si algo falla, vuelve al Maker.
