# MEMORY · AFRODITAS V4

Memoria persistente entre sesiones. Cada sesión termina actualizando este archivo.

## Hechos verificados

Ejecutados en el contenedor de desarrollo salvo los del apartado «Infraestructura real».

- `eslint .`, `tsc --noEmit`, `next build` limpios. `vitest run`: 127 tests en 6 archivos (2026-12-05, cuarta parte; antes 108 en 5).
- E2E (`scripts/e2e.mjs`): 39/39 en simulación (PGlite) y 39/39 contra PostgreSQL 16 + Redis + n8n 2.50.7 locales, con los eventos del outbox en `delivered`.
- Migraciones 0001–0004 aplican en PostgreSQL 16 con `npm run db:migrate`; `db:seed-demo` carga 15 cuentas ficticias.
- El flujo n8n `afroditas-events-router.v1` acepta firma válida y rechaza: sin token (401), otro secreto (403), cuerpo manipulado (401), token de otro evento (401), token caducado (403), duplicado (idempotente).
- `afroditas-health-check.v1` hace el viaje completo n8n → `/api/health` → `/api/events/n8n` firmado.
- El worker (`worker/index.mjs --once`) reentrega eventos fallidos con firma válida y respeta el backoff.
- `next start` calcula el origen como `http://localhost:<puerto>`: las pruebas deben usar `localhost`, no `127.0.0.1`, o el login de demostración responde 403 «Origen no permitido».
- Alta nueva probada contra PostgreSQL local (cuenta de demostración con `onboarded_at` a NULL): `/bienvenida` bloquea sin los dos permisos, registra rol, alias y consentimientos; una Amante nueva recibe 404 para terceros y no sale en Explorar hasta que administración pulsa «Verificar».
- Con `DATABASE_URL` la app exige `AUTH_SECRET`; sin él responde 500 con un mensaje claro.
- n8n 2.x necesita Node ≥ 24 y `isolated-vm` compilado (`npm rebuild isolated-vm`).
- El filtro de seguridad bloquea «forzadas», «dormida», «menor»… también en textos de la casa: el catálogo se comprueba en `tests/experiences.test.ts`.

- La imagen Docker del worker construye y arranca como usuario sin privilegios. En este contenedor `npm install` dentro de `docker build` necesita la CA del proxy (`--network host` + `NODE_EXTRA_CA_CERTS`); es cosa del entorno de pruebas, el Dockerfile no cambia.
- `npm run doctor` probado contra PostgreSQL + Redis locales y la app arrancada (13 correctas) y con servicios caídos (sale con código 1).
- Estado real visto desde fuera el 2026-12-05: el n8n de EasyPanel responde pero `POST /webhook/afroditas-events` da 404 (flujos sin importar o sin publicar); GitHub no registra despliegues de Vercel; el repo es público y su única rama es la de trabajo.

### Portada viva y medios con Higgsfield (2026-12-05, cuarta parte)

- La portada (`GoddessHero` + `spark-engine.ts`) funciona en `next start`: el vídeo WebM alimenta ~37.000 chispas en un canvas 2D a 55–60 fps en Chromium sin GPU, a 1440 y 390 px. E2E 39/39 y 50 capturas sin errores de consola, HTTP ni desbordes con la portada integrada.
- **El Chromium de Playwright de este contenedor no decodifica MP4 H.264** (se queda colgado esperando el vídeo). Sí decodifica WebM/VP9. Por eso el hero sirve primero `diosa.webm`; para revisar un MP4, extrae fotogramas con `ffmpeg` (filtro `tile`).
- Las capturas van con `reducedMotion: "reduce"`: de la portada solo verían el póster. `scripts/screenshots.mjs` añade al final dos capturas con movimiento (`anon_portada-viva-portal-*` y `-diosa-*`).
- Verifier independiente (2026-12-05): con movimiento reducido no se pide ni el WebM ni el MP4; pausa, reanudación, foco con teclado, clic que deshace y rehace, y pausa fuera de pantalla funcionan; contraste del párrafo del hero ≈ 9,4:1 y del botón rosa ≈ 6,7:1. En Chromium sin GPU midió 32 fps a 1440 px y 60 a 390 px. No probados: ahorro de datos, Safari, Firefox, móviles reales.
- En capturas `fullPage`, la barra flotante y el fondo fijo aparecen «a media página»: es del método de captura, no un defecto.
- Higgsfield por MCP, plan *starter*: `seedance_2_5` exige plan Plus; se usa `seedance_2_0` con `mode: "fast"` (720p, 4–15 s, `start_image`, `generate_audio: false`): 6 s = 15 créditos, 10 s ≈ 25. Imágenes con `gpt_image_2_6`. Subida: `media_upload` → `curl` PUT → `media_confirm`. `jobs_wait` espera 15 s como máximo por llamada.
- Hosts que hubo que permitir en el entorno para Higgsfield: `upload.higgsfield.ai`, `d2ol7oe51mr4n9.cloudfront.net` (subidas) y `d8j0ntlcm91z4.cloudfront.net` (resultados).
- Vídeo final de la diosa: trabajo `2691034b-85c6-4c56-9d21-a310217562c1` (10 s, 1280×720, ojos esmeralda). Imagen clave: `f2a061fd-e032-47f6-b21c-3039e5b629f6`. Codificado con ffmpeg a WebM VP9 (1,5 MB) y MP4 faststart (1,7 MB), sin audio.
- Playwright desde fuera del repo: `createRequire("/usr/local/lib/node_modules_global/")("playwright")`. `sharp` y `typescript` salen de `node_modules` del repo.

### Infraestructura real (2026-12-05, por API)

- **n8n real:** `npm run n8n:deploy -- --verify --relay` creó la credencial «AFRODITAS · firma de webhooks», el enrutador (`ataZubJUfbZrmbjM`, publicado) y el flujo de salud (`YpzW0RHD9sRoelFC`, sin publicar). Verificación 6 de 6: firmado 200, repetido 200 `duplicate:true`, sin token 401, cuerpo manipulado 401, otro secreto 403, token de otro evento 401. La segunda ejecución actualiza y sustituye la credencial sin duplicar.
- En esa instancia hay un flujo de la dueña, «afrodita» (`znr6cvzRxProXTGU`, 24 nodos: webhook `afrodita`, agente OpenAI, Redis, Postgres, envíos de WhatsApp). **No es nuestro y no se toca.** El script solo actualiza flujos cuyo nombre coincide con los del repositorio.
- **Vercel real:** proyecto `afroditas` (equipo `aresiaagency`) enlazado a GitHub; las vistas previas de la rama de trabajo construyen (READY). Variables creadas: `AUTH_SECRET` y `TOKEN_ENCRYPTION_KEY` (sensitive), `WEBHOOK_SIGNING_SECRET` (encrypted, legible para copiarla al worker), `N8N_WEBHOOK_BASE_URL` en producción y vista previa; `APP_URL=https://afroditas-one.vercel.app` y `MIGRATE_ON_BUILD=true` solo en producción. El mismo secreto de firma está en la credencial de n8n.
- El proyecto de Vercel tiene el preset de framework en «None»: sin `vercel.json` con `"framework": "nextjs"` el despliegue falla con «No Output Directory named "public"». Rama de producción: `main`, que no existe. Node 26.x. Las vistas previas exigen sesión de Vercel (`ssoProtection`).
- El enrutador no guarda ejecuciones correctas (`saveDataSuccessExecution: none`): que la lista de ejecuciones salga vacía no significa que no reciba.

- **Producción publicada (2026-12-05, quinta parte):** `https://afroditas-one.vercel.app` sirve el commit `461bb89` en **modo simulación** (sin `DATABASE_URL`): `/api/health` → `{"status":"ok","database":"pglite-simulation","simulation":true}`. La dueña lo confirmó expresamente («Publicar la demo ahora»). Comprobado con navegador a 1440 y 390 px: puerta de edad, portada viva (el WebM se reproduce), entrada de demostración como Amado, `/afinidades`, perfil y `/diosas`, sin errores de consola ni HTTP. `/heritage` → 308 `/diosas`. Cabeceras de seguridad presentes. PGlite arranca en funciones de Vercel con Node 26.
- Webhook de entrada de la app publicada (`POST /api/events/n8n`, firma HMAC): firmado 200, repetido 200 `duplicate:true`, manipulado 401, sin firma 401, caducado 401.
- n8n con la URL pública: `APP_URL=https://afroditas-one.vercel.app … n8n-deploy --verify --relay` → 6 de 6 y el flujo «Salud de integraciones» (`YpzW0RHD9sRoelFC`) **publicado**, cada hora. Su primera ejecución programada no se ha visto todavía (no guarda las correctas; mirar las fallidas).
- Las trazas del build (`.next/server/app/**/*.nft.json`, 31) incluyen `pglite.wasm`, `pglite.data`, `initdb.wasm` y las 4 migraciones: el modo simulación lleva lo que necesita para arrancar en funciones de Vercel. No sustituye a verlo en ejecución.
- `robots: noindex, nofollow` en toda la app (`src/app/layout.tsx`): una demostración pública no se indexa.

### Cómo trabaja un agente en la nube con estas APIs

- El entorno «afroditas» de la sesión guarda dos secretos de red: `X-N8N-API-KEY` para el host de n8n y `Authorization` para `api.vercel.com`. El proxy **sustituye** esas cabeceras: envía cualquier valor de relleno. El token de Vercel es de equipo: usa siempre `?teamId=` o `?slug=aresiaagency`.
- El proxy **quita `Authorization`** hacia el host de n8n: un webhook con JWT siempre responde «No token provided» desde la sesión. Para probarlo, `--relay`.
- `fetch` de Node no usa el proxy por defecto (`ENOTFOUND`): ejecuta con `NODE_USE_ENV_PROXY=1`.
- Para leer el secreto de firma sin mostrarlo: `GET /v1/projects/{id}/env/{envId}` devuelve el valor de las variables *encrypted* (no de las *sensitive*).
- Nodo HTTP Request de n8n 2.x con `fullResponse` + `neverError` + `responseFormat: text` falla con «Converting circular structure to JSON»: quita `responseFormat`.

- **Google apagado en simulación (2026-12-06):** `googleConfigured()` devuelve `false` sin `DATABASE_URL` aunque existan `GOOGLE_CLIENT_ID/SECRET` (test en `tests/security.test.ts`). Motivo: en simulación `sessionSecret` es una constante pública y el acceso de demostración da administración a cualquiera; una cuenta real que entrase quedaría a la vista. Producción sigue en el commit `461bb89`, anterior a este cambio: no poner las claves de Google en Vercel y redesplegar esa versión sin la base de datos.

- **Producción en el commit `b693f2c` (2026-12-06)**, con confirmación de la dueña. Sigue en simulación: falta `DATABASE_URL`. En Vercel ya están `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `HIGGSFIELD_API_KEY` (producción, vista previa y desarrollo, todas *sensitive*); falta `ADMIN_EMAILS`. `/api/auth/google` redirige a `/entrar?error=google_no_configurado` y la pantalla explica que en la demo está apagado a propósito. Navegador a 1440 y 390 px sin errores.
- `WEBHOOK_SIGNING_SECRET` pasó a *sensitive* en Vercel el 2026-12-05 22:53 (lo cambió la dueña): **ya no se puede leer por API**, así que `redeploy.mjs`, `prod-inbound.mjs` y `n8n-deploy --verify` desde la sesión dejan de funcionar tal cual. El valor no cambió: tras redesplegar, una copia temporal del flujo de salud ejecutada dentro de n8n (firma con la credencial de n8n) recibió 200 `{"ok":true}` de la app. Para volver a comprobar la firma sin leer el secreto: `prod-health-relay.mjs` del scratchpad (copia el flujo de salud con disparador webhook, lo ejecuta y lo borra). Si algún día hay que rotarlo: generar un valor nuevo y escribirlo a la vez en Vercel y en la credencial de n8n, sin mostrarlo.
- El flujo de salud programado lleva un día publicado sin ninguna ejecución fallida registrada (las correctas no se guardan).

- Cupido y Redoor verificados en simulación: `vitest` 163 tests en 7 archivos (25 en `tests/redoor.test.ts`, 10 casos en `eval/cupido.jsonl`), E2E 51/51 con el recorrido entero (Cupido, marcar, proponer, aceptar una parte, firmar los dos, comprobar huella, retirar, 404 para terceros), capturas de `/cupido`, `/redoor` y el acuerdo a 390 y 1440 px sin errores. Migración `0005_redoor.sql` aplicada solo en PGlite: **falta probarla en PostgreSQL 16**.
- Demostración de Redoor: Adrián y Leo son ULTRAVIP; Leo tiene una propuesta abierta para Valeria; Adrián e Isis tienen un acuerdo firmado por ella al que falta la firma de él (`DEMO_REDOOR` en `seed.ts`).

- Tras fusionar la revisión móvil y renombrar a El Portal Rojo: `vitest` 170 tests en 8 archivos, E2E 54/54, `audit:layout` sin hallazgos, 58 capturas sin errores.
- **Producción en el commit `71d13f6` (2026-12-06, cuarta publicación, con Membresías; comprobada con navegador a 1440 y 390 px: los cuatro paquetes con sus precios, `/llamas`, `/portal-rojo` y `/ajustes` sin errores). Antes, `23eaf87`:** diosa de diamantes, revisión móvil, Cupido y El Portal Rojo, en simulación. Comprobado con navegador a 1440 y 390 px: portada viva, `/portal-rojo` con sus 33 prácticas, `/cupido`, `/afinidades` y `/llamas`, sin errores. `/redoor` → 308. La migración 0005 corre en PGlite dentro de Vercel.
- Membresías verificadas en simulación y publicadas: `vitest` 182 tests en 9 archivos (12 en `tests/billing.test.ts`), E2E 57/57, `audit:layout` sin hallazgos en 370 pantallas. Lo que se hace cumplir: cupo mensual de llamas, cero llamas sin paquete, y El Portal Rojo solo con su paquete. Lo demás de cada lista está descrito, no limitado. Migración `0006_memberships.sql`: solo probada en PGlite.
- Comisiones verificadas en simulación y publicadas el 2026-12-07 (producción en `80f9fbb`): `vitest` 194 tests en 10 archivos (12 en `tests/commissions.test.ts`), E2E 60/60, `audit:layout` sin hallazgos en 379 pantallas. Migración `0007_commissions.sql` solo probada en PGlite. Demostración: Bruno (Amado nuevo, Ultra) tiene una recomendación de Valeria sin responder; Valeria tiene una comisión de 149 € lista para pagar (`DEMO_COMMISSIONS`).
- **Producción en el commit `70c710c` (2026-12-07, con confirmación de la dueña): Tus Finanzas, planes de placer y Finanzas de Dirección.** Comprobado desde fuera en móvil: la Amante sin pase va a la puerta y con él ve el panel en vivo, 8 guías y sus pedidos; el Amado ve los planes de su Amante con precio más IVA; Dirección ve pedidos, liquidaciones y planes; sin errores. Sigue en simulación (`/api/health` → `pglite-simulation`) hasta que exista `DATABASE_URL`.
- Antes, producción en `de9e8fb` (2026-12-07): palacio de El Portal Rojo y Templos de Placer. Comprobado desde fuera en móvil: sin pase `/portal-rojo` lleva a la puerta; la llave da el pase; el vídeo de llegada se reproduce y deja paso al palacio; 6 salas, 33 Redside, chambelán y la pieza abierta en la bóveda; `Permissions-Policy` con cámara solo en `/portal-rojo`; `/templos` 200; portada 0,31 s; `/api/health` 200 (4,5 s en frío).
- Antes, producción en `e4f0cce` (2026-12-07): precios más IVA y diosa lenta. Comprobado desde fuera: portada 200 con la animación viva y el vídeo a 0,6; `/membresias` con «+ IVA al mes» ×4 y los totales 119,79 € · 301,29 € · 713,90 € · 1.802,90 €; `/api/health` 200 en 0,27 s.
- Antes, producción en el commit `20dccb7` (2026-12-07, con confirmación de la dueña): versión rápida, con comisiones. Medido desde fuera: `/` pasa de 1,33 s a 0,21–0,43 s hasta el primer byte y se sirve desde caché (`x-vercel-cache: HIT`); las funciones corren en París (`cdg1`); `/api/health` en frío, 4,2 s (antes 6,6 s). Navegador a 1440 y 390 px: puerta de edad visible sin cookie y cerrada al aceptar, portada viva, con sesión la portada dice «Abrir el feed» (la reescritura a `/portada` funciona en Vercel), `/studio/comisiones`, `/membresias`, `/portal-rojo`, `/llamas` y `/mensajes` sin errores. La copia de arranque de PGlite construye en Vercel.
- **Animación de la diosa, lenta y ligera (dueña, 2026-12-07: «deja la animación y ponla lenta para reducción de latencia»).** `TEMPO = 0.6`, `FPS = 30`, ciclo de 24 s, vídeo subido a la tarjeta solo cuando cambia de fotograma y arranque en reposo del navegador. Medido en Chromium sin GPU, 390 px (antes → después): dibujos 36 → 30 por segundo, subidas de vídeo 36 → 14, JavaScript 425 → 197 ms por segundo, hilo principal 990 → 703 ms por segundo. A 1440 px sin GPU no baja (904 ms/s): ahí el coste es pintar por software, no el motor; con tarjeta gráfica real está sin medir. 211 tests, E2E 61/61, capturas de la portada viva revisadas.
- **Templos de Placer (fase 1) fusionado el 2026-12-07** (rama `wt-templos`, commit de fusión `1fbcfdd`). Espacios afiliados, presencia que solo anuncia la propia Amante, sellos, reseñas, conformidad, puntuación de confianza y panel de Dirección (`/admin/direccion`). Migración 0009. Tras la fusión: 281 tests y E2E 99/99. El agente dice haber aplicado 0001–0009 en PostgreSQL 16.15 local; yo no lo repetí.
- **El palacio de El Portal Rojo (2026-12-07), verificado en simulación.** Puerta propia (`/portal-rojo/entrada`) con segunda identificación y pase de 2 h; llegada en vídeo (Higgsfield MAGI-2, 10 s, 25 créditos; imágenes 0,75 cada una; quedan ~73 créditos); seis salas en pliegues; guion de rol para las 33 Redside; La Cámara (graba de verdad con `MediaRecorder`: probado en E2E con cámara simulada de Chromium); La Bóveda Roja con convenio firmado (SHA-256 + sello), permisos de cámara, accesos con fecha, regalo y retirada; gestión de Dirección en `/admin`. Migración 0010. `npm test` 327 en 13 archivos, E2E 116/116, `audit:layout` sin hallazgos (pasada completa: los 25 que salieron eran todos del palacio y están corregidos; repetida solo en `/portal-rojo*`, 54 pantallas). Detalle en `docs/PORTAL_ROJO.md`.
- **Tus Finanzas y planes de placer (2026-12-07), verificado.** Planes solo a distancia (8 tipos con guía), 80 % para ella y 20 % para la casa sobre el precio sin IVA, cobro y pago manuales por Dirección, liquidación con huella y sello, gastos y objetivo privados, panel en vivo (refresco cada 30 s), `/planes` y `/admin/finanzas`. Migración 0011. La base (datos, catálogo, reparto, consultas) la dejó un agente Maker antes de pararse por el límite de uso; el resto lo hice en la sesión principal. `npm test` 369 en 14 archivos; E2E 134/134 en simulación.
- **PostgreSQL 16.15 real, local (2026-12-07): 0001–0011 aplicadas, `db:seed-demo` carga, y E2E 134/134 con la app en modo real** (`DATABASE_URL` + `ALLOW_DEMO_LOGIN=true`), sin errores en los registros del servidor ni de Postgres. Cómo: `initdb -A trust` como usuario `postgres` en `/var/lib/postgresql/<dir>` (el scratchpad no le es accesible), puerto 5546, y el **mismo `AUTH_SECRET` al sembrar y al arrancar** (los sellos dependen de él).
- **Acceso con Google en modo real: `npm run auth:check` 15/15** con credenciales de mentira: ida a Google (PKCE, state, nonce, `redirect_uri` = `APP_URL` + `/api/auth/google/callback`), vuelta manipulada rechazada, acceso de demostración 404, y las dos puertas mandan a Google en vez de dar el pase. El intercambio final del código con Google sigue sin probar.
- **Vercel hoy (nombres, por API):** están `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL=https://afroditas-one.vercel.app`, `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `WEBHOOK_SIGNING_SECRET`, `MIGRATE_ON_BUILD=true`, `N8N_WEBHOOK_BASE_URL`, `HIGGSFIELD_API_KEY`. **Faltan `DATABASE_URL` y `ADMIN_EMAILS`.** Guía para la dueña: `docs/PUESTA_EN_MARCHA_GOOGLE.md`.
- **El pase de puerta es genérico** (`src/lib/auth/portal-pass.ts`): `portal` (2 h) y `finanzas` (30 min). Con Google activo se pide con `/api/auth/google?puerta=<portal|finanzas>`; la vuelta por Google sin probar con credenciales reales.
- **Velocidad fusionada (rama `wt-perf`, 2026-12-07).** Con todo junto: `vitest` 210 tests en 11 archivos, E2E 60/60, `audit:layout` sin hallazgos en 388 pantallas, 66 capturas sin errores. Medido por el agente en Chromium sin GPU, CPU ×4 y 4G simulada (antes → después): portada `/` estática (primera petición local 139 → 31 ms); CLS a 0 en todas las rutas; CPU en reposo del feed 172 → 38 ms/s; scroll del feed en móvil 35 → 60 fps; primera respuesta al tocar la barra inferior 297–666 → 35–124 ms; arranque en frío de la base de la demo 1976 → 895 ms (copia de arranque de PGlite generada en el build); con PostgreSQL 16 y 50 ms de latencia simulada, primer byte del feed 950 → 62 ms gracias a `loading.tsx`. El LCP sube 30–190 ms en seis rutas porque ahora el texto sale ya con su fuente. `npm run perf` + `eval/perf.jsonl` repiten la medición (tarda varios minutos: no cortarlo con `timeout` corto).
- Decisiones del agente de velocidad que la dueña puede revisar: (1) el borde de plasma nunca giraba de verdad (ángulo fijo en `:root`) y se le quitó la animación, que solo gastaba CPU: se ve igual; (2) la cookie `afr_adult` ya no es httpOnly, para que la puerta de edad funcione en la portada estática; (3) `regions: ["cdg1"]` (París) en `vercel.json`: revisar cuando se sepa dónde está la base; (4) quien tiene sesión recibe `/portada` por reescritura; (5) no se quitó `backdrop-filter`: hay que decidirlo con un teléfono real.
- Sin medir: teléfono y GPU reales, HTTP/2 y red real, arranque en frío en Vercel con la copia de arranque, PostgreSQL de EasyPanel.
- Para parar el servidor de pruebas sin tocar los de otros agentes: matar solo los `next-server` cuyo `/proc/<pid>/cwd` sea el checkout propio.
- Para publicar hace falta una pregunta directa y la respuesta de la dueña **cada vez**: un «PUBLICA» escrito en su mensaje no le basta al clasificador de permisos.
- Varios agentes a la vez: un `pkill -f next-server` mata también los servidores de los demás. Parar el propio por PID o esperar a que no quede ningún agente en marcha.

### Facturación, cobros, contrato y domiciliación (2026-12-07, segunda parte)

- `npm test`: 434 tests en 15 archivos (65 nuevos en `tests/invoicing.test.ts`, con 23 casos de `eval/facturacion.jsonl`). E2E: 164/164 en simulación y 164/164 contra PostgreSQL 16.15 real en modo real. `npm run tpv:check`: 19/19. `audit:layout`: sin hallazgos en las pantallas nuevas (había 15, corregidos).
- Migración `0012_facturacion_pagos.sql` aplica en PGlite y en PostgreSQL 16. La emisión con número sin huecos (una sola sentencia con CTE, `ON CONFLICT` y división por cero para deshacer) funciona igual en los dos; dos emisiones a la vez reciben números seguidos.
- La firma de Redsys (`src/lib/integrations/redsys.ts`) coincide con la librería `redsys-easy@5.3.2` en 15 casos de 15 y con una segunda implementación escrita aparte en `scripts/tpv-check.mjs`.
- Investigado: **no existe MCP de CaixaBank**; su portal de API es banca abierta PSD2 para entidades con licencia; **Bizum para empresas no tiene API propia**, es un medio de pago dentro del TPV virtual (Redsys, `DS_MERCHANT_PAYMETHODS = "z"`).
- Contrato de CaixaBank de la sociedad, leído: hay cuenta corriente de empresa y banca en línea. No hay TPV virtual, ni Bizum de empresa, ni emisión de adeudos SEPA (sin identificador de acreedor), ni API. El extracto Cuaderno 43 es un servicio de pago aparte.
- Los datos fiscales y la cuenta de la sociedad **no están en el repositorio** (es público): van en `BILLING_ISSUER_*` en Vercel. `tests/invoicing.test.ts` falla si aparece un NIF de sociedad o un IBAN español válido que no sea de ejemplo.

### Cuenta de club, casa y adjunto de contenido (2026-12-07, tercera parte)

- `npm test`: 480 tests en 16 archivos (46 nuevos en `tests/house.test.ts`, con 18 casos de `eval/contenido.jsonl`). E2E: 191/191 en simulación y 191/191 contra PostgreSQL 16.15 en modo real. `audit:layout` sin hallazgos en `/templo`, `/templos/*`, `/studio/templos`, `/perfil/*`, `/studio/contenido` y `/entrar`.
- Migraciones `0013_templos_cuenta.sql` (rol `temple`, cuenta y datos del club, `temple_members`) y `0014_contenido_adjunto.sql` (ficha del archivo en `media_jobs`) aplican en PGlite y en PostgreSQL 16.
- Alta de un club desde la bienvenida, probada a mano en modo real sobre PostgreSQL: «Llevo un club» → `/templo` vacío → ficha → pendiente; ya no entra en pantallas de personas (5 de 5).
- Comisión de Templo pagada por la casa: `tests/temple-commission.test.ts` (12 tests). Total: 492 tests en 17 archivos; E2E 194/194 en simulación y en PostgreSQL 16 real (migración 0015 incluida).
- Investigado: el paquete oficial `@vercel/blob` 2.9.0 admite `access: 'private'`, lectura con `get()`, subida directa desde el navegador (`upload` + `handleUpload`, con multiparte) y direcciones temporales firmadas (`presignUrl`). Higgsfield tiene subida propia: `POST /files/generate-upload-url` → `upload_url`, `upload_headers`, `public_url`. **Sin verificar:** el nombre del campo de imagen o vídeo de entrada de cada modelo (su documentación está en `docs.higgsfield.ai`, bloqueada por la red de este entorno, igual que `vercel.com`).
- Los recortes de una foto y los fotogramas de un vídeo se hacen en el navegador (canvas); el E2E comprueba que no sale ningún envío grande del navegador.

### Depuración de variables de Vercel y de Higgsfield (2026-12-07, cuarta parte)

- `npm run vercel:env` contra el proyecto real: 21 entradas, 13 nombres. Faltan en producción `DATABASE_URL` y `ADMIN_EMAILS`. Higgsfield está a medias: hay `HIGGSFIELD_API_KEY` (en los tres entornos) pero ninguna ruta de modelo, así que la app lo deja en simulación. `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY` y `WEBHOOK_SIGNING_SECRET` se comparten entre producción y vistas previas. Ninguna variable sobrante ni secreto en claro.
- Ajustes del proyecto en Vercel: rama de producción `main` (no existe: producción solo se actualiza por API), Node 26.x, vistas previas tras el acceso de Vercel.
- Visto en el panel de Administración de producción: Google OAuth y n8n «conectadas»; PostgreSQL, Redis, OpenAI, Higgsfield y Evolution en simulación.
- Publicado en producción (`bc21a4e`) con confirmación expresa; el panel de Administración y `/api/health` responden. Con confirmación expresa también, `HIGGSFIELD_API_KEY` se borró de Preview y Development por la API de Vercel: queda solo en Production (`npm run vercel:env`: 0 riesgos, 2 por completar, 3 avisos).
- **Fallo encontrado y cerrado:** `higgsfieldConfigured()` y el agente de OpenAI no miraban si la web estaba en demostración. Con la clave y el modelo puestos, cualquier visitante habría gastado saldo desde las cuentas de ejemplo. Ahora todo motor de pago exige `paidProvidersEnabled` (acceso de demostración cerrado). 12 tests en `tests/providers.test.ts`; total 504 en 18 archivos.

### Personajes, imágenes, escalera, publicidad y colecciones (2026-12-08)

- Migraciones 0016 (frase e historia del perfil), 0017 (publicidad) y 0018 (colecciones) aplican en PGlite y en PostgreSQL 16.15 local; E2E en modo real con PostgreSQL: 228 de 228. 575 tests en 20 archivos; E2E 228 de 228 en simulación; auditoría de maquetación 685 pantallas sin hallazgos; capturas miradas en 390 y 1280 px.
- Imágenes de ejemplo: 16 generadas con Higgsfield (`gpt_image_2_6`, 0,75 créditos cada una; la segunda de cada Amante usa la primera como referencia para mantener la cara). Máximo 4 trabajos a la vez. Quedan 61 créditos.
- PostgreSQL no acepta `{4,300}` en una expresión regular (el máximo de repetición es 255): la migración usa `+` y `char_length`. PGlite da el mismo error.
- Una cabecera puesta en una ruta (`Referrer-Policy`) la pisa la global de `next.config.ts`. El anuncio no revela el origen porque su enlace lleva `noreferrer`, no por la cabecera.
- `ld-chip` es `inline-flex`: con texto y un `<strong>` dentro parte el contenido en columnas. Para una frase con negrita, una caja normal.
- El E2E cambia el estado de las cuentas de ejemplo (a Nico le activan Oro a mitad): la cuenta del modo gratis es otra, Iván (`uid(58)`).

### Morgan, precios, pautas en oro y muro de fantasías (2026-12-09)

- Migraciones 0019 (reparto) y 0020 (apodo y fantasías) en PGlite y en PostgreSQL 16.15 local; E2E en modo real: 246 de 246. 615 tests en 21 archivos; E2E 246 de 246 en simulación; auditoría de maquetación sin hallazgos en las pantallas nuevas.
- Una función exportada desde un archivo `"use server"` es una acción que cualquiera puede llamar desde el navegador con los argumentos que quiera. `morganFacts(proId)` estaba ahí y habría dejado leer las cifras de otra Amante: se movió a `repos/morgan-facts.ts`. Regla: en un archivo de acciones solo se exportan acciones que comprueban la sesión.
- En el E2E, un pliegue dentro de otro: `details` con `has: summary` coincide también con el pliegue de fuera. Para el de dentro, `.last()`.
- `\bcita\b`: sin los dos límites de palabra, «explícita» y «felicitación» dan falso positivo.

## No verificado (requiere credenciales o acceso real)

- Que la clave de Higgsfield guardada en Vercel siga viva: la página de claves (`open.higgsfield.ai/api-keys`) pide la sesión de su dueña o dueño y aquí no hay navegador conectado. La app nunca la ha usado.

- Los fotogramas de portada de un vídeo real en móvil (el E2E prueba con una foto y con un texto; Chromium sin códecs propietarios no abre un MP4 H.264).
- Fotos HEIC de iPhone: Chrome no las pinta, así que hoy solo queda su ficha, sin recortes.

- El lector de Cuaderno 43 con un extracto **real** de CaixaBank (solo probado con ficheros construidos según la norma).
- Un pago real por el TPV virtual, y que el banco acepte el comercio. `tpv:check` fabrica el aviso del banco con la clave pública de pruebas.
- La fecha en que VERI\*FACTU obliga a la sociedad (las fuentes consultadas no coinciden): confirmarla con la gestoría.

- La app real sobre Vercel con PostgreSQL: producción funciona solo en simulación (ver «Infraestructura real»); con `DATABASE_URL` y migraciones en el build no se ha probado.
- Entrega de eventos desde la app desplegada al n8n real (en simulación no se generan eventos reales) y una ejecución programada del flujo de salud.
- PostgreSQL, Redis y worker de EasyPanel (solo se probó con equivalentes locales).
- Google OAuth en vivo (falta `GOOGLE_CLIENT_ID/SECRET` y la URI de redirección en Google Cloud).
- OpenAI en vivo. Higgsfield en vivo y el esquema exacto de sus modelos. Evolution API. vidIQ.
- Compatibilidad de los flujos con n8n 1.x (la instancia real no publica su versión sin sesión).
- Verificación documental de edad con proveedor externo: hoy es un acto manual de administración (botón «Verificar» en `/admin`).
- Almacenamiento de medios: el reservado y el feed usan portadas generadas, no archivos subidos.

- Publicidad: el recuento de impresiones sube al pintar la pantalla en servidor; no se ha medido con tráfico real ni contra robots. El límite de solicitudes de `/anunciate` depende de `x-forwarded-for` (bien en Vercel; sin Redis es por instancia).
- Colecciones Sexual y Explícita con material real: no probado, porque no hay almacén de medios.

- Morgan con modelo real (`src/lib/agents/morgan.ts`): escrito, no probado contra OpenAI.
- `DIRECTOR_EMAILS`: probado con tests; no está puesta en Vercel. Sin ella, en modo real nadie es Director General.

## Intentos fallidos

- **`npm run doctor` para mirar las variables de Vercel no:** comprueba las de la terminal donde corre. Para las del despliegue, `npm run vercel:env`.
- **Heredoc de Bash con `algo.key` dentro no:** el gancho del plugin de SEO lo toma por material de claves y bloquea el comando. Esos archivos se escriben con la herramienta de escritura.
- **Leer `vercel.com` o `docs.higgsfield.ai` desde esta nube no:** aunque el entorno los permita, el control de permisos de la sesión lo deniega. Fuentes que sí valen: los tipos del paquete oficial en npm y lo que pegue quien dirige el producto.

- **Añadir un rol sin aislarlo no:** `viewer.role !== "admin"` aparece en decenas de pantallas y trataría a un club como a una persona. El rol `temple` se cierra en la puerta: `requireViewer()` lo manda a `/templo`, `guard()` lo rechaza y las rutas sin `guard()` usan `getPerson()`.
- **Buscar una tabla por subcadena no:** `red_` aparece dentro de `answered_at`. En los tests de «este archivo no toca tal tabla», límite de palabra (`\bred_`).
- **`innerText` de algo dentro de un `Fold` cerrado no:** sale vacío. Para comprobar su contenido, `textContent`.
- **Mismo nombre visible para la cuenta del club que para su Templo no:** el test del panel de Dirección comprueba que no sale el nombre de ninguna cuenta, y el del Templo sí sale.

- **Un parámetro SQL con dos tipos no:** en la sentencia de emisión `$4` se usaba como `$4::timestamptz` y como `$4::text` para la huella. Postgres le da un solo tipo (fecha) y al pasarlo a texto sale «2026-12-07 08:23:36+00», no el ISO que firma el código: todas las facturas salían «no intactas». La fecha va ahora dos veces, una por tipo. Lo cazó el test, no la vista.
- **Referencia de mandato solo con la fecha no:** quien revoca su orden y firma otra el mismo día chocaba con la referencia única. Ahora lleva la hora hasta el milisegundo.
- **Enlace de texto en la primera línea de un `Fold` no:** queda a 5 px del resumen y la auditoría lo marca. Dentro de un panel, los enlaces van como botón (`ld-btn`) en su propio párrafo.
- **Casilla con `items-start` y sin alto mínimo no:** objetivo táctil de 27 px. Las casillas llevan `min-h-[var(--ctl)]`.
- **Tabla ancha dentro de `overflow-x-auto` no:** la auditoría (regla `covered`) no admite tener que deslizar para leer una columna. En móvil, filas apiladas (`dl`).
- **`getByRole` sobre un enlace dentro de un panel plegado no:** no lo encuentra (está oculto). Para leer su `href`, selector CSS.
- **En el E2E en modo real, la cuenta de la sociedad no puede ser el mismo IBAN de ejemplo que firma el Amado:** la comprobación «nunca entera» lo encuentra en las instrucciones de la transferencia.

- **`?sslmode=require` en `DATABASE_URL` no:** `pg` deja que la cadena de conexión mande sobre la opción `ssl` del código, y con un certificado propio en EasyPanel fallaría. La app ya cifra sola toda conexión remota: la URL va sin `sslmode`.
- **React 19 vacía el formulario al terminar una acción, también si devuelve error.** En formularios largos, campos con estado propio (`useState`) y vaciarlos solo cuando la acción va bien, dentro de la propia función de la acción (no en un efecto: el lint lo prohíbe).
- **Un aviso lanzado en un `useEffect` no llega si la acción hace desaparecer el formulario** (el pedido pasa a «ya pedido»). Lanzarlo dentro de la función de la acción.
- **Un pliegue con `open={…}` calculado se cierra solo cuando su condición cambia tras una acción.** Para listas donde se actúa, la condición debe seguir cierta después (pedidos «en curso», no «esperando algo de mí»).
- **Bajo un `loading.tsx`, un `redirect()` del servidor llega dentro de la respuesta ya empezada:** en E2E hay que esperar la URL (`waitForURL`), no leerla justo después de `goto`.
- **El papel de Dirección se decide en la primera entrada con Google** (`ADMIN_EMAILS` se mira al crear la cuenta). Si alguien de Dirección entra antes de poner la variable, queda como Amado.

- **Alias de tabla repetido en un fragmento SQL reutilizable (2026-12-07).** `PAIR_OPEN` usaba dentro el alias `f` (flames) y la consulta que lo llamaba también: `f.member_id = f.member_id` era siempre cierto y `vaultAudience()` devolvía Amados sin paquete. Lo cazó el test de «quien no debe, no puede». Regla: los alias de un fragmento reutilizable llevan prefijo propio (`po_`).
- **`npx prettier --write` sobre un archivo del proyecto** lo reformatea entero (el repo no sigue ese formato): no usarlo; editar a mano.
- **En E2E, el orden importa:** para cuando llega el bloque de El Portal Rojo, una prueba anterior ya creó match entre Adrián y Valeria, así que los desplegables de «a quién» tienen dos opciones. Elegir siempre la persona de forma explícita (`selectOption`).
- **Selectores de pliegues anidados:** `summary` con `hasText` casa también con el pliegue padre (su pista contiene el mismo texto) y `hasText` no distingue mayúsculas. Usar `.ld-fold-body summary` y `getByText(…, { exact: true })`. Abrir un pliegue que ya viene abierto lo cierra.
- **Agentes en segundo plano se paran pidiendo permiso para `Write`** aunque trabajen en un worktree del scratchpad: solo la dueña puede aceptar el aviso. Avisarla cada vez que el sistema lo indique.

- Agentes con `isolation: "worktree"`: la copia cae en `.claude/worktrees/`, y cada escritura ahí pide permiso a la dueña; los agentes se quedan parados. Solución: crear el worktree a mano en el scratchpad (`git worktree add <scratchpad>/wt/<nombre> -b wt-<nombre>`) y lanzar el agente sin aislamiento, con esa ruta en el encargo. Y nunca `git add -A` con worktrees dentro del repo: se cuelan como submódulos (`.claude/worktrees/` ya está en `.gitignore`).
- Formulario que desaparece al revalidar: `DecideForm` hacía `router.push` en un efecto tras `useActionState`, pero `revalidatePath` desmontaba antes el formulario (la propuesta dejaba de estar pendiente) y la navegación no ocurría. Solución: `redirect()` en la propia acción del servidor.

- La dueña pulsó «hazlo aquí» en la tarjeta de la tarea de Google Cloud (2026-12-06): la sesión en la nube sigue sin navegador ni equipo conectado, `gcloud` sin cuenta y `console.cloud.google.com` fuera de la red. No hay API pública para crear clientes OAuth web: solo la consola. Se le dieron los pasos exactos para hacerlo a mano.
- «Depura el navegador» desde una sesión en la nube (2026-12-05): no hay herramienta de navegador de la dueña ni equipo conectado (`list_computer_folders` vacío), `gcloud` no tiene sesión y el panel de EasyPanel es una IP por HTTP que la red de la sesión no admite. Lo que exige su navegador con sesión iniciada (crear el cliente OAuth de Google, leer las credenciales de PostgreSQL en EasyPanel, sacar la clave de API de Higgsfield) se hace desde Claude en su ordenador con la extensión de Chrome, o a mano con `docs/DEPLOY_RUNBOOK.md`.
- Operar los paneles web (EasyPanel, Google Cloud) desde una sesión en la nube: no hay navegador de la dueña; el panel de EasyPanel es una IP por HTTP que la red de la sesión no alcanza ni se puede autorizar. Vercel y n8n sí se operan por API con los secretos de red del entorno. Para EasyPanel y Google: `docs/DEPLOY_RUNBOOK.md` a mano o una sesión local con Claude in Chrome.
- Crear el despliegue de producción por la API de Vercel (`POST /v13/deployments`, `target: production`, `gitSource` con el commit): el clasificador de permisos de la sesión lo deniega mientras la dueña no lo confirme **en esa misma conversación con una respuesta expresa**; una petición general («publica», «pon en marcha») no basta. Con la confirmación (pregunta directa y respuesta «Publicar…») pasó a la primera. No se rodea: se pregunta.
- `--verify` directo contra el n8n real desde la sesión: «No token provided» en todo (el proxy quita `Authorization`). Solución: `--relay`.
- Un hook del plugin `claude-seo-ai` bloquea comandos de shell que contengan algo parecido a una redirección hacia `*.key` (por ejemplo una flecha de función seguida de `e.key`). Escribe el script con la herramienta de archivos y evita ese patrón.

- Crear `.env.example`: lo bloquea un hook del plugin `claude-seo-ai` («environment files are never part of an SEO fix»). No se rodeó. La plantilla está en `docs/ENVIRONMENT.md`; copiarla a `.env.example` desde una sesión sin ese plugin.
- `n8n execute` no arranca un flujo con disparador Schedule: se probó con una copia a 1 minuto.
- Lista de publicaciones con `useState(initial)`: no mostraba la publicación nueva tras revalidar. Solución: `key` en `FeedList`.
- Selector E2E `.ld-gem` global: cuenta también las gemas de la lista con nombres (69, no 33). Hay que acotar a `[role="img"][aria-label$="coincidencias de 33"]`.
- E2E sobre una base ya usada: falsos positivos y negativos. Siempre servidor recién arrancado o `TRUNCATE` + reseed + `redis flushall`.
- La puerta de edad se pinta tras hidratar: `isVisible()` inmediato falla en frío; usar `waitFor`.
- Escenario del hero con degradados a `#100710` en los bordes: se veía un rectángulo, porque el fondo de la página no es de un solo color. Solución: máscara radial (`mask-image`) sobre el escenario.
- Hero encajado «cubriendo» el escenario (`cover`): a 1024 px el portal quedaba detrás del texto y a 1920 px crecía hasta pisarlo (lo encontró el Verifier). Solución: encajar siempre a la altura, ancla horizontal (`--anchor`/`anchorX`), máscara circular en las chispas y diseño apilado por debajo de 80 rem. Comprobado a 390, 768, 1024, 1280, 1440 y 1920.
- Para capturar un instante del hero no sirve pausar el vídeo y mover `currentTime`: el motor solo lee fotogramas mientras el vídeo se reproduce. Espera con `waitForFunction` a que `currentTime` llegue.
- `canvas` leyendo un vídeo desde `file://`: el lienzo queda «manchado» y `getImageData` falla. Las pruebas del motor necesitan un servidor HTTP del mismo origen.
- Un subagente no debe editar `CLAUDE.md` ni `.claude/` por encargo de otro agente: el Maker lo dejó como parche y lo aplicó la sesión principal porque documenta decisiones que pidió la dueña.

## Decisiones de producto tomadas (revisables por la dueña del producto)

- **Morgan y el reparto (dueño, 2026-12-09).** Los porcentajes los dio en la conversación y **no se escriben en el repositorio**: los pone el Director General en `/admin/finanzas`. Estructura: reserva del Director sobre el neto; del resto, Amante sola / Amante de colaborador y su colaborador / socio / sociedad. **Morgan sustituye** a la comisión por recomendación y a la de Templo desde que se enciende. Oro autorizado en la sección de pautas.
- **No construido aunque se pidió:** precio a cada experiencia o Redside en persona, y que «madames» o casas cobren por cada servicio de una Amante. Motivo: intermediación y art. 187 CP. Se hizo solo sobre ingresos digitales de la plataforma, pagado por la casa. Pendiente de abogado.
- Interpretación de la sesión: colaborador = cuenta de Templo (no hay otras cuentas de colaborador); la cuota de la propia Amante y la publicidad no generan parte para nadie; el muro de fantasías va con sesión y revisión previa.

- **El propósito es llevar siempre al usuario a El Portal Rojo; si no, a un paquete, del más alto al mínimo (dueña, 2026-12-08).** Se hizo como «la escalera» (`ladder.ts`): invitación en Inicio y orden de Membresías. Interpretación de la sesión: a quien ya paga se le enseña una sola línea, no una tarjeta, y a quien tiene El Portal Rojo, nada.
- **Publicidad en el modo gratis; las cuentas de pago la quitan (dueña, 2026-12-08).** Pidió «recomendaciones de IA por estudio de mercado según los gustos del cliente». Se hizo con intereses que el propio Amado marca y con sumas; **no** con sus gustos íntimos (33 experiencias, Redside, llamas): es dato de vida sexual (RGPD art. 9) y el DSA (art. 26.3) prohíbe perfilar publicidad con él. El recomendador es un cálculo con reglas fijas, rotulado así; no un modelo. Interpretación de la sesión: solo ven publicidad los Amados, nunca las Amantes.
- **Colección de suscripción «muy explícita y otra sexual» (dueña, 2026-12-08).** Se hicieron las dos colecciones de pago y su regla en la base. **No se generaron imágenes explícitas**: los generadores lo prohíben y no se rodean sus filtros. La Colección Explícita de la demostración va sin imagen.

- **El club NO cobra un 10 % a las Amantes ni maneja sus cuentas (2026-12-07).** Se pidió que el club tuviera «sus propias Amantes con sus cuentas» y cobrara el 10 % de «todos los servicios ganados» por ellas. No se construyó: un local que se queda un porcentaje de lo que ganan las mujeres que trabajan en él es el patrón del art. 187 CP, y la plataforma sería quien lo calcula y lo cobra. Lo construido: cuenta de club con ficha, logotipo y datos de contacto; el club invita y solo ella acepta; ella se va cuando quiere. Decidido después en la misma sesión («La paga la casa»): el club cobra el 10 % de la base de los planes de placer y de la cuota de las Amantes de su casa, **sacado de la parte de AFRODITAS**; a ellas no se les descuenta nada, el club ve totales por mes y a cada Amante se le dice en su panel. Construido en la migración 0015.
- **El adjunto de contenido no se sube (2026-12-07).** Sin almacén de medios aprobado y sin el esquema de entrada de imagen de Higgsfield verificado, el generador no puede trabajar sobre el archivo. Hoy: ficha, recortes y portadas en el navegador, y el guion de un texto dentro de la descripción. La pantalla lo dice.

- **Se cobra por transferencia con referencia; el TPV y la domiciliación quedan construidos y apagados (2026-12-07).** El banco solo tiene contratada la cuenta. Tarjeta y Bizum no se encienden sin las claves del banco **y su aceptación por escrito** para esta actividad: las condiciones de Bizum y de muchos bancos excluyen el contenido sexual explícito. Al pedirlo, la actividad se describe tal como es.
- **La app no presenta adeudos (2026-12-07).** Guarda la orden firmada y saca el CSV para la remesa; cargar en la cuenta de alguien se hace en la banca en línea, por una persona.
- **El registro de facturas no se presenta como VERI\*FACTU (2026-12-07).** Numeración sin huecos, huella encadenada y rectificativas sí; envío a la Agencia Tributaria y QR no.
- **Los contratos en PDF con los datos de la sociedad no se suben al repositorio (2026-12-07).** Se generan fuera y se entregan en mano. Son borradores hasta que los revise un abogado.

- **La Amante siempre puede retirar su material (2026-12-07).** La dueña pidió que ella gestionara «sin borrar». No se construyó: el permiso sobre la imagen íntima se retira siempre (LO 1/1982 art. 2.3, RGPD 7.3 y 17, CP 197.7) y las reglas de Mastercard para contenido adulto exigen retirada a petición de quien aparece. Esto no es revisable: es línea roja en `CLAUDE.md`.
- **Los «planes de placer» con 20 % para la casa son solo contenido y servicios a distancia (2026-12-07).** La dueña pidió un ecosistema donde las Amantes cobren planes a los Amados con un 20 % para AFRODITAS. Sobre un encuentro en persona no se construye (línea roja y encargo original); sobre contenido digital sí. En construcción por un agente Maker en `wt-finanzas`.
- Decisiones mías en el palacio que la dueña puede cambiar: pase de 2 h; permiso de cámara de 2, 6 o 12 h; accesos de 1, 3, 7 o 30 días (tope 90); grabación de 3 min como máximo por toma; al aceptar «regálame todo» se abre 30 días y se regala cada pieza en la que él aparece; la sala que abre por defecto la decide el chambelán.

- La llama la enciende el Amado y la corresponde la Amante. Ella solo ve a quien la eligió y solo lo que coincide con sus 33.
- El match abre conversación. La plataforma no pone precio, no reserva ni negocia.
- Las chispas de Hermes son plantillas deterministas que rellenan el borrador; quien escribe las edita y envía.
- Relatos sensuales y sugerentes, no pornográficos. La guía de la Amante es práctica y breve.
- Las 33 se reparten en cuatro universos: Venus/Roma 8, Hathor/Egipto 9, Ishtar/Babilonia 9, Aphrodite/Grecia 7. Cada una separa lo documentado de la leyenda en `root`.
- Una Amante no es visible para nadie (feed, Explorar, afinidades, perfil, llamas) hasta que administración verifica su edad. Ella sí se ve y puede preparar su cuenta.
- **Vocabulario (2026-12-05):** «Las 33 experiencias» (nunca «Las 33» a secas), «Las Diosas» (`/diosas`; antes Heritage), «Panel de control de Diosas» (`/studio`; antes Mission Control). Lo vigila `tests/interface.test.ts`.
- **Nombres nuevos de las 33 experiencias** (más actuales y pícaros; los `id` no cambian): viven en `src/lib/experiences/catalog.ts` y pasan `screenText`.
- **Rojo Ferrari que late, dos usos:** coincidencia en las vistas de comparación y, en la tira «Has escogido N de 33 experiencias», las que aún no se han elegido («te están llamando»). Las elegidas, rosa que gira. Lo pidió la dueña; contradice la regla anterior de «solo coincidencia» y por eso se cambió en `CLAUDE.md`.
- **Tonos de título:** `diosa` (rosa) lo de la Amante, `amado` (diamante + estrella Polaris) lo del Amado, `safe` (verde) seguridad y pliegues del chat, `plasma` la frase de las cuatro culturas.
- **No se escribe «inhackeable»** ni ninguna promesa de seguridad absoluta, aunque se pidió: es una afirmación que no se puede demostrar y expone a la casa. El aviso verde dice lo que hace el código: se entra solo con la cuenta de Google propia, es personal e intransferible, AFRODITAS no ve ni guarda contraseñas, y la seguridad de la entrada la pone Google. Revisable por la dueña.
- **Portada:** la diosa formada por chispas sustituye a la tarjeta de perfil de ejemplo. Lema: «Tus fantasías, en manos de diosas.» El texto no promete encuentros ni precios: ellas eligen qué ofrecen, él qué desea, y lo que coincide abre conversación.
- **Documentos comerciales** (presupuesto, presentación para casas, tarifas): no se suben al repositorio, que es público. Se entregan como archivos en el chat.
- **Gmail y Drive no se usan en AFRODITAS** (decisión de la dueña, 2026-12-06). De Google solo el acceso (OIDC, ámbitos `openid email profile`). No habilitar esas APIs, ni crear un cliente para n8n con ellas, ni proponerlo.
- **Comisiones de las Amantes (dueña, 2026-12-06):** hasta el 10 % sobre cada producto que impulsen. Construido sobre el único producto que existe hoy, los paquetes: ella recomienda a un Amado con match, él confirma «fue ella», el paquete se activa y nace la comisión con huella SHA-256 y sello; 14 días de espera y la paga la casa desde `/admin`. Cliente nuevo: 10 % del precio; subida: 10 % de la diferencia; renovación: nada. Cuando existan otros productos (entradas a eventos, hostelería de los Templos) se añaden a la misma cadena. Pendiente: gestoría para facturación y retención.
- **«Templos de Placer» (pedido el 2026-12-06, sin construir).** La dueña pidió una sección para casas de citas: su gestión completa, vinculación de Amantes, red entre casas, beneficios para Amados desde Ultra, motor de publicidad constante, puntuación por servicios y panel de dirección para subir métricas. Se investigó antes (art. 187 CP; la tercería locativa se rechazó en el Congreso en mayo de 2024 pero puede volver; LO 10/2022 art. 11 declara ilícita la publicidad que promueva la prostitución; la rotación entre locales es patrón de trata). **No se construye, en ninguna variante:** gestión de las Amantes por la casa (turnos, cuenta de servicios, caja), ranking por número de servicios, estrategias para que cada Amante suba sus servicios, publicidad enviada constantemente, y que una casa pueda dar de alta o mover Amantes. **Propuesta entregada y pendiente de su decisión:** Templos como espacios afiliados verificados; la vinculación la decide la Amante; canal de ayuda confidencial; beneficios de hostelería y pasaporte de sellos; escaparate por puntuación de confianza; conformidad de dos vías (los Amados también puntúan); panel de dirección con métricas de plataforma. Documento en el scratchpad (`templos/`), no en el repositorio. Requiere abogado penalista antes de admitir un Templo real.
- **Paquetes y precios (dueña, 2026-12-06):** Oro 99 €, Ultra 249 €, Macho Alfa 590 € y El Portal Rojo 1.490 € al mes para Amados; Diosa Gestión 190 € al mes para Amantes. El Portal Rojo es el más caro y el único que abre Las 33 Redside (tener ese paquete es ser ULTRAVIP). **Todos son más IVA** (lo confirmó el 2026-12-07): en pantalla va la base «+ IVA» y debajo el total con el 21 % (119,79 €, 301,29 €, 713,90 €, 1.802,90 € y 229,90 €). Las comisiones se calculan sobre la base sin IVA.
- **Cobros: sin Stripe.** Lo pidió, pero Stripe prohíbe expresamente servicios para adultos y escorts (comprobado en su lista oficial el 2026-12-06). Su respuesta: buscar un medio de pago seguro que se conecte al sistema, automatice los cobros y liquide en la cuenta de CaixaBank de ARES IA SYSTEMS. Estado: no hay ninguno confirmado; las fuentes públicas no dicen si Verotel, Segpay, CCBill o Epoch aceptan una plataforma de contacto con acompañantes. Hay que preguntarlo por escrito (preguntas en `docs/PAYMENTS.md`). Mientras, activación manual desde `/admin`.
- **«Redoor» pasa a llamarse «El Portal Rojo» (decisión de la dueña, 2026-12-06).** Ruta `/portal-rojo` (`/redoor` redirige). El nombre va en rojo fuego (`shine-fuego`), el único uso de ese tono. En código, tablas, permisos y archivos sigue siendo `redoor`. «Las 33 Redside» no cambia.
- **Cupido y Redoor (2026-12-06).** Cupido (`/cupido`, solo Amados) enfoca una idea con un medidor de intensidad de 1 a 5 y siempre recuerda el acuerdo firmado; responde con reglas fijas, sin modelo detrás, como las chispas de Hermes. Redoor (`/redoor`) es la sección ULTRAVIP con Las 33 Redside: el Amado propone a una Amante con match, ella acepta todo, una parte o nada, y de ahí nace un acuerdo que firman los dos (huella SHA-256, sello del servidor, retirable por cualquiera).
- **Redoor sin precios (decisión de la sesión, pendiente de que la dueña la confirme o la discuta con un abogado).** La dueña pidió que cada una de las 33 Redside tuviera «un valor según su intensidad y compromiso» y una suscripción especial. Se hizo el índice de exigencia (intensidad × 12 + compromiso × 8, de 20 a 100) y el acceso ULTRAVIP concedido por administración, pero **no** un precio por práctica: eso convertiría a la plataforma en intermediaria de servicios sexuales de pago y choca con su propia regla («no pone precio, no reserva, no negocia»). No se construye sin revisión legal expresa.
- **Fuera de Redoor**, aunque se pidió «gore»: poppers y otras sustancias, asfixia, sangre, heces, juegos de edad, escenas sin «no». Se le explicó el motivo de los poppers (riesgo vital con algunos medicamentos y tapan el dolor).
- Tras Google, `/bienvenida` pregunta una sola vez: Amante o Amado, alias, mayoría de edad y permiso explícito para guardar las elecciones íntimas (RGPD art. 9).

## Última sesión (2026-12-09)

- Morgan en `/studio/finanzas` (parte de la semana, lo que puede ofrecer, preguntar) y en `/admin/finanzas` (reparto, porcentajes, pagos, qué empujar y rotar), solo para el Director General.
- Parte del colaborador en `/templo`. Lista de precios en `/precios`. Sección «Vender pautas» en oro, con paquetes y guías. Guías de cobro.
- Muro de fantasías con apodo, permiso expreso, revisión y retirada.
- Publicado en producción (`e506948`) con confirmación expresa; comprobado desde fuera con navegador: 10 de 10. El reparto sale a cero: los porcentajes los pone el Director en su panel (y en la demostración se pierden al reiniciar).
- No se pudo terminar el cliente OAuth en Google Cloud: la sesión no tiene navegador ni acceso a esa cuenta. Los valores están en `docs/PUESTA_EN_MARCHA_GOOGLE.md`.

## Sesión del 2026-12-08

- Personajes de la demostración con voz propia (`personas.ts`), perfil que escribe la Amante (`/studio/perfil`) y camino en El Portal Rojo (ocho pasos, cuatro niveles).
- Imágenes de ejemplo de las ocho Amantes en `public/demo` y tres colecciones por Amante: abierta, Sexual y Explícita.
- La escalera de paquetes, con El Portal Rojo primero, en Inicio y Membresías.
- Publicidad del modo gratis: página para empresas (`/anunciate`), panel de Dirección (`/admin/publicidad`) con estudio de mercado, intereses en Ajustes, tarjeta de anuncio en Inicio y Explorar.
- Cuenta de ejemplo nueva: «Amado en modo gratis» (Iván). Seis Amados sin paquete más en los datos ficticios.
- Documentos nuevos: `docs/PUBLICIDAD.md` y `docs/DEMO_NARRATIVA.md`.
- Publicado en producción (`f528d32`) con confirmación expresa. Comprobado desde fuera con navegador: 12 de 12 (invitación y escalera, anuncio rotulado, imagen del gancho, colecciones cerradas, sin publicidad con paquete, panel de Dirección y página para empresas). Producción sigue en demostración (`pglite-simulation`).

## Sesión del 2026-12-07 (tercera parte)

- Templos reestructurados: cuenta propia del club (`/templo`), logotipo, datos de contacto, compromiso de la casa, invitaciones y casa; la Amante acepta, enseña o no la casa en su perfil y se va (`/studio/templos`); ficha pública con «La casa».
- Estudio de contenido: «Parte de un archivo tuyo» con el botón «i» verde y su cuadro de diálogo; recortes y portadas locales; ficha guardada con la pieza.
- Publicado en producción con confirmación expresa cada vez: `b887279` (club, casa y adjunto; 9 de 9 desde fuera) y `bd3cc24` (comisión de Templo pagada por la casa; 5 de 5 desde fuera).
- Almacén privado de medios: aprobado «Vercel Blob privado». **No construido todavía.** Se añadieron `vercel.com` y `docs.higgsfield.ai` a la red del entorno con aprobación, pero el control de permisos de la sesión bloqueó la lectura de esa documentación (por Bash y por el agente de lectura web): no se forzó. Falta que quien dirige el producto lo autorice de forma expresa o pegue las páginas.

## Sesión del 2026-12-07 (segunda parte)

- Apartado de facturación a nombre de la sociedad: `/pagos`, `/contrato`, `/facturas/[id]`, `/admin/facturacion`; migración 0012; `docs/FACTURACION_Y_COBROS.md`.
- Cobro por transferencia con referencia única y conciliación con extracto Cuaderno 43. TPV virtual de Redsys (tarjeta y Bizum) y mandato SEPA construidos, apagados hasta que el banco dé claves e identificador.
- Contrato de uso (Amado y Amante) y orden de domiciliación: en la app con aceptación sellada, y en PDF con el membrete de la sociedad (fuera del repositorio).
- Comando nuevo `npm run tpv:check`.
- Publicado en producción (`326753d`) con confirmación expresa en la conversación. Comprobado desde fuera, solo lectura: 11 de 11 (`/pagos`, `/contrato`, `/admin/facturacion`, factura, 404/403 de quien no debe, aviso del TPV inexistente sin claves). Sigue en demostración: sociedad y cuenta inventadas.
- Variables `BILLING_ISSUER_NAME`, `_NIF`, `_ADDRESS`, `_REGISTRY`, `_REPRESENTATIVE` e `_IBAN` guardadas en Vercel (producción), con confirmación expresa. No se usan hasta que haya `DATABASE_URL`.
- `AGENTS.md` lo genera `next dev` (Next.js 16) y lo vuelve a crear si se borra: está en el repositorio a propósito.

## Sesión del 2026-12-07 (primera parte)

- Precios más IVA y animación de la diosa lenta: publicados en producción (`e4f0cce`) con confirmación de la dueña.
- Templos de Placer (fase 1) y el palacio de El Portal Rojo: fusionados, verificados y publicados en producción (`de9e8fb`) con confirmación de la dueña.
- «Tus Finanzas» y planes de placer: el agente Maker se paró por el límite de uso con la base hecha; lo terminé en la sesión principal, verificado en simulación y en PostgreSQL 16 real.
- Guía de puesta en marcha con las cuentas de Google de cada persona: `docs/PUESTA_EN_MARCHA_GOOGLE.md`. Comando nuevo `npm run auth:check`.

## Sesión del 2026-12-06

- Google apagado en simulación; producción actualizada con confirmación de la dueña; Gmail y Drive descartados.
- Portada: la diosa pasa a diamantes rosa en WebGL2 con ojos de esmeralda y alta resolución.
- Cupido y Redoor construidos y verificados en simulación. Sin desplegar a producción.
- Revisión móvil fusionada (rama `wt-layout`): auditor `npm run audit:layout` (352 pantallas × tamaños, 7 reglas, 12 casos en `eval/layout.jsonl`), de 835 hallazgos en el código anterior a 0, incluidas `/cupido` y `/portal-rojo`. Un solo margen, un alto de control de 2,75 rem y un ritmo vertical.

## Quinta parte (2026-12-05)

- Publicada la demo en producción con confirmación expresa de la dueña; comprobada desde fuera con navegador, `doctor` y eventos firmados. Flujo de salud de n8n publicado.
- Quedó a medias una petición anterior: «crear de nuevo el contrato, con diseño, en formato de empresa de construcción, en PDF en inglés y español». En esta sesión no existe ningún contrato previo (solo presupuesto y presentación): hay que preguntar a cuál se refiere.

## Cuarta parte (2026-12-05)

- Rediseño pedido por la dueña: renombres, texto al 112,5 %, títulos con brillo por rol, tira de elecciones, aviso de seguridad verde, nombres nuevos de las 33 experiencias, Las Diosas contadas para cualquiera, botones `diamond` y `rose`, portada explicada paso a paso.
- Portada viva: vídeo de la diosa generado con Higgsfield y dibujado con chispas de plasma en canvas (motor propio, sin dependencias).
- Maker (interfaz y textos) y sesión principal (portada) trabajaron a la vez sobre el mismo checkout repartiendo archivos; el Verifier comprobó después.
- Presentación comercial de 15 pantallas (PDF + HTML interactivo) entregada en el chat; no está en el repositorio.

## Sesión anterior (2026-12-05, tercera parte)

- Instalación real por API: variables en Vercel, credencial y flujos en n8n, enrutador publicado y verificado. Nuevo `scripts/n8n-deploy.mjs` (`npm run n8n:deploy`, opciones `--verify` y `--relay`).
- La dueña pegó en el chat la API key de n8n y el token de Vercel: quedan guardados como secretos de red del entorno; se le recomendó rotarlos.

## Segunda parte (2026-12-05)

- Preparada la puesta en marcha real sin credenciales: `docs/DEPLOY_RUNBOOK.md`, `npm run doctor`, `npm run secrets`, migraciones opcionales en el build de Vercel (`MIGRATE_ON_BUILD=true`, `vercel.json`).

## Primera sesión (2026-12-05)

- Construido el concepto Amantes y Amados: catálogo de las 33, elecciones, constelación con latido Ferrari en coincidencias, llamas y match, chispas en el chat, memoria de encuentros con nota privada por lado, reservado con permisos por persona y plazo, bienvenida con elección de rol, Mission Control plegable.
- Renombrada toda la interfaz a Amante / Amado.
- Añadidos tests de experiencias, evals de chispas, E2E ampliado (39 comprobaciones) y capturas de las pantallas nuevas.
- Documentación, skills, agentes Maker/Verifier y CI.

## Próximos pasos

0. **Morgan en real:** poner `DIRECTOR_EMAILS` en Vercel; el Director guarda los porcentajes y pulsa «Empezar a repartir». En la demostración se pierden al reiniciar (la base es de memoria).
0. **Gestoría y abogado, antes de pagar a nadie con el reparto:** qué es el beneficio neto, cómo cobra cada parte (factura, autofactura, dividendo), DAC7, y el encaje del colaborador con el art. 187 CP.
0. Cuentas de colaborador que no sean un Templo (comerciales): no existen.
0. Fantasías dentro de la animación de la diosa de la portada: no hecho; hoy es una animación propia del muro.

0. **Publicidad, antes de cobrar la primera campaña:** condiciones para anunciantes por escrito; con la gestoría, cómo se factura a una empresa que no tiene cuenta en la app; con el abogado, el aviso de publicidad y la base legal de los intereses declarados. Después: imagen en el anuncio (necesita el almacén) y, si se quiere, texto propuesto por un modelo a partir de las sumas.
0. **Colecciones con material real:** dependen del almacén privado (siguiente punto). Hasta entonces una publicación solo lleva texto y portada generada.

0. **Higgsfield en vivo:** (a) comprobar en `open.higgsfield.ai/api-keys` que la clave está activa y tiene saldo; (b) poner en Vercel `HIGGSFIELD_VIDEO_MODEL_PATH` y/o `HIGGSFIELD_IMAGE_MODEL_PATH` con una ruta de modelo verificada en su documentación (y `HIGGSFIELD_*_PARAMS_JSON` si el modelo pide más campos); No se enciende hasta que la web salga de la demostración.
0. Separar `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY` y `WEBHOOK_SIGNING_SECRET` de vistas previas de los de producción antes de tener datos reales.

0. **Comisión de Templo, con la gestoría:** el club tiene que facturar su comisión a la sociedad; confirmar IVA y retenciones. Y con el abogado: que pagar a un club por la actividad digital de las Amantes de su casa no choca con el art. 187 CP.
0. La comisión por cuota se apunta al abrir las listas (no hay tarea programada): si nadie abre `/templo` ni `/admin/finanzas` durante más de un periodo, ese mes no se apunta. Si se quiere exacto, moverlo al worker.
0. **Almacén privado (aprobado: Vercel Blob privado).** Pasos: (a) crear el almacén Blob **privado** en el proyecto de Vercel (Storage → Create → Blob) para que exista `BLOB_READ_WRITE_TOKEN`; (b) leer en `docs.higgsfield.ai` el campo de imagen o vídeo de entrada del modelo que se vaya a usar; (c) construir: subida directa desde el navegador (`upload` + ruta `handleUpload` con sesión, tipo y tamaño), lectura solo por su dueña (`get` con `access: 'private'`), borrado, consentimiento expreso para enviar el archivo al generador y dirección temporal firmada (`presignUrl`) o subida propia de Higgsfield (`POST /files/generate-upload-url`).
0. **Abogado, antes de admitir clubes de verdad:** revisar el compromiso de la casa y el código de afiliación (art. 187 CP y tercería locativa).

0. **Banco:** pedir a CaixaBank, por escrito, el extracto Q43, la emisión de adeudos SEPA (identificador de acreedor) y el TPV virtual con Bizum, con aceptación expresa de la actividad. Texto en `docs/FACTURACION_Y_COBROS.md`. Con la respuesta: `SEPA_CREDITOR_ID` y `REDSYS_*` en Vercel.
0. **Gestoría:** objeto social y epígrafe para esta actividad; quién factura los planes de placer y con qué IVA; IVA de clientes de otros países de la UE; fecha de VERI\*FACTU.
0. **Abogado:** revisar el contrato de uso y la orden de domiciliación antes de usarlos con clientes.
0. Probar el lector de Cuaderno 43 con el primer extracto real y ajustar posiciones si CaixaBank se aparta de la norma.
0. Al pasar a modo real: comprobar en `/admin/facturacion` → «Estado» que los datos de la sociedad y la cuenta salen bien (las variables ya están en Vercel) y añadir `BILLING_ISSUER_EMAIL` si se quiere un contacto en el contrato.

0. **Antes de guardar vídeo real en La Bóveda Roja** (hoy solo fichas): almacén privado aprobado por la dueña, verificación de edad de todas las personas que aparecen, revisión de cada pieza por dirección antes de abrirla y revisión jurídica del convenio. Lista en `docs/PORTAL_ROJO.md`.
0. **Lo único que falta para entrar con Google de verdad:** `DATABASE_URL` y `ADMIN_EMAILS` en Vercel, y comprobar en Google Cloud la URI de redirección y el estado de la pantalla de consentimiento. Después: publicar y hacer la primera entrada en el orden de `docs/PUESTA_EN_MARCHA_GOOGLE.md` (paso 6). Ahí se prueba el intercambio final con Google y las dos puertas.
0. Decidir con la gestoría quién factura los planes de placer y con qué IVA (`docs/PAYMENTS.md`).
0. La llegada del palacio pesa 2,1 MB (WebM) y solo se carga al entrar: medirla en móvil real y con datos.

1. Producción está fijada en el commit `b693f2c`: la rama de producción de Vercel es `main`, que no existe, así que los commits nuevos solo generan vistas previas. Para actualizar producción: crear `main` (necesita permiso expreso para empujar a otra rama) o repetir el despliegue por API con confirmación expresa de la dueña.
2. Para pasar de demo a plataforma real faltan tres cosas que solo puede hacer la dueña en su navegador: (a) PostgreSQL de EasyPanel alcanzable desde Vercel con TLS y contraseña larga → `DATABASE_URL` en Vercel (producción); (b) cliente OAuth web en Google Cloud (proyecto `afroditas-516800`) con origen `https://afroditas-one.vercel.app` y redirección `https://afroditas-one.vercel.app/api/auth/google/callback` → `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `ADMIN_EMAILS` en Vercel; (c) clave de API de Higgsfield → `HIGGSFIELD_API_KEY`. Después, nuevo despliegue de producción y `APP_URL=… npm run doctor`.
3. Mirar en n8n que el flujo de salud no acumula ejecuciones fallidas tras sus primeras horas.
4. Worker en EasyPanel con el mismo `WEBHOOK_SIGNING_SECRET` (copiarlo desde Vercel) y la URL interna de PostgreSQL.
5. Configurar Google OAuth (URI de redirección `https://<dominio>/api/auth/google/callback`) y probar el alta real → `/bienvenida`.
6. Elegir almacenamiento de medios (Vercel Blob o S3 compatible en EasyPanel, con aprobación) para que el reservado y el feed acepten fotos y vídeos reales con URLs firmadas de corta duración.
7. Contratar verificación de edad e identidad para Amantes y sustituir el acto manual por el resultado del proveedor.
8. Retirada de consentimiento de preferencias íntimas desde Ajustes (hoy: desmarcar o eliminar la cuenta).
9. Revisión legal por jurisdicción antes del lanzamiento (ver `SECURITY.md`).
10. Falta la URL de la página de referencia que se quería clonar: nunca llegó en el mensaje original.
11. Membresías de Amados (Oro, Ultra, Macho Alfa) y cuota de gestión de Amantes: están en la presentación comercial, no en el código. Necesitan pasarela de pago aprobada y revisión legal.
12. Portada viva: probarla en móviles reales de gama baja (aquí solo Chromium de escritorio emulando 390 px) y en Safari; si va justa, subir `step` a 5 en pantallas estrechas.
13. Rutinas: triage automático cuando falle CI, revisión al abrir un PR y resumen diario. Están descritas en `ROADMAP.md`; no se han programado.
