# MEMORY · AFRODITAS V4

Memoria persistente entre sesiones. Cada sesión termina actualizando este archivo.

## Hechos verificados

Ejecutados en el contenedor de desarrollo, no en la infraestructura real.

- `eslint .`, `tsc --noEmit`, `next build` limpios. `vitest run`: 108 tests en 5 archivos.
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

- La API pública de n8n de la instancia real está activa (`/api/v1/docs/` responde 200). El entorno de la sesión tiene un secreto de red «n8n API key (afroditas)» en la cabecera `X-N8N-API-KEY`, pero el valor guardado el 2026-12-05 fue rechazado (401): hay que sustituirlo por una API key creada en n8n → Settings → n8n API.

## No verificado (requiere credenciales o acceso real)

- Despliegue en Vercel y variables de entorno del proyecto.
- PostgreSQL, Redis y n8n de EasyPanel (solo se probó con equivalentes locales).
- Google OAuth en vivo (falta `GOOGLE_CLIENT_ID/SECRET` y la URI de redirección en Google Cloud).
- OpenAI en vivo. Higgsfield en vivo y el esquema exacto de sus modelos. Evolution API. vidIQ.
- Compatibilidad de los flujos con n8n 1.x (la instancia real no publica su versión sin sesión).
- Verificación documental de edad con proveedor externo: hoy es un acto manual de administración (botón «Verificar» en `/admin`).
- Almacenamiento de medios: el reservado y el feed usan portadas generadas, no archivos subidos.

## Intentos fallidos

- Operar los paneles (Vercel, EasyPanel, n8n, Google Cloud) desde una sesión en la nube: no hay acceso al navegador de la dueña ni conector de Vercel o n8n en la sesión; el panel de EasyPanel es una IP por HTTP que la red de la sesión no puede alcanzar. La dueña rechazó guardar un token de Vercel. Vías que sí funcionan: seguir `docs/DEPLOY_RUNBOOK.md` a mano, una sesión local con Claude in Chrome, o los conectores de Vercel y n8n de claude.ai.

- Crear `.env.example`: lo bloquea un hook del plugin `claude-seo-ai` («environment files are never part of an SEO fix»). No se rodeó. La plantilla está en `docs/ENVIRONMENT.md`; copiarla a `.env.example` desde una sesión sin ese plugin.
- `n8n execute` no arranca un flujo con disparador Schedule: se probó con una copia a 1 minuto.
- Lista de publicaciones con `useState(initial)`: no mostraba la publicación nueva tras revalidar. Solución: `key` en `FeedList`.
- Selector E2E `.ld-gem` global: cuenta también las gemas de la lista con nombres (69, no 33). Hay que acotar a `[role="img"][aria-label$="coincidencias de 33"]`.
- E2E sobre una base ya usada: falsos positivos y negativos. Siempre servidor recién arrancado o `TRUNCATE` + reseed + `redis flushall`.
- La puerta de edad se pinta tras hidratar: `isVisible()` inmediato falla en frío; usar `waitFor`.

## Decisiones de producto tomadas (revisables por la dueña del producto)

- La llama la enciende el Amado y la corresponde la Amante. Ella solo ve a quien la eligió y solo lo que coincide con sus 33.
- El match abre conversación. La plataforma no pone precio, no reserva ni negocia.
- Las chispas de Hermes son plantillas deterministas que rellenan el borrador; quien escribe las edita y envía.
- Relatos sensuales y sugerentes, no pornográficos. La guía de la Amante es práctica y breve.
- Las 33 se reparten en cuatro universos: Venus/Roma 8, Hathor/Egipto 9, Ishtar/Babilonia 9, Aphrodite/Grecia 7. Cada una separa lo documentado de la leyenda en `root`.
- Una Amante no es visible para nadie (feed, Explorar, afinidades, perfil, llamas) hasta que administración verifica su edad. Ella sí se ve y puede preparar su cuenta.
- Tras Google, `/bienvenida` pregunta una sola vez: Amante o Amado, alias, mayoría de edad y permiso explícito para guardar las elecciones íntimas (RGPD art. 9).

## Última sesión (2026-12-05, segunda parte)

- Preparada la puesta en marcha real sin credenciales: `docs/DEPLOY_RUNBOOK.md`, `npm run doctor`, `npm run secrets`, migraciones opcionales en el build de Vercel (`MIGRATE_ON_BUILD=true`, `vercel.json`).

## Sesión anterior (2026-12-05)

- Construido el concepto Amantes y Amados: catálogo de las 33, elecciones, constelación con latido Ferrari en coincidencias, llamas y match, chispas en el chat, memoria de encuentros con nota privada por lado, reservado con permisos por persona y plazo, bienvenida con elección de rol, Mission Control plegable.
- Renombrada toda la interfaz a Amante / Amado.
- Añadidos tests de experiencias, evals de chispas, E2E ampliado (39 comprobaciones) y capturas de las pantallas nuevas.
- Documentación, skills, agentes Maker/Verifier y CI.

## Próximos pasos

1. Seguir `docs/DEPLOY_RUNBOOK.md` en orden. Decisiones abiertas de la dueña: cómo exponer PostgreSQL con TLS hacia Vercel y si se crea `main` como rama de producción.
2. Configurar Google OAuth (URI de redirección `https://<dominio>/api/auth/google/callback`) y probar el alta real → `/bienvenida`.
3. Elegir almacenamiento de medios (Vercel Blob o S3 compatible en EasyPanel, con aprobación) para que el reservado y el feed acepten fotos y vídeos reales con URLs firmadas de corta duración.
4. Contratar verificación de edad e identidad para Amantes y sustituir el acto manual por el resultado del proveedor.
5. Retirada de consentimiento de preferencias íntimas desde Ajustes (hoy: desmarcar o eliminar la cuenta).
6. Revisión legal por jurisdicción antes del lanzamiento (ver `SECURITY.md`).
7. Falta la URL de la página de referencia que se quería clonar: nunca llegó en el mensaje original.
8. Rutinas: triage automático cuando falle CI, revisión al abrir un PR y resumen diario. Están descritas en `ROADMAP.md`; no se han programado.
