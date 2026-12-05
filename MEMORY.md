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

## No verificado (requiere credenciales o acceso real)

- Despliegue en Vercel y variables de entorno del proyecto.
- PostgreSQL, Redis y n8n de EasyPanel (solo se probó con equivalentes locales).
- Google OAuth en vivo (falta `GOOGLE_CLIENT_ID/SECRET` y la URI de redirección en Google Cloud).
- OpenAI en vivo. Higgsfield en vivo y el esquema exacto de sus modelos. Evolution API. vidIQ.
- Imagen Docker del worker. Compatibilidad de los flujos con n8n 1.x.
- Verificación documental de edad con proveedor externo: hoy es un acto manual de administración (botón «Verificar» en `/admin`).
- Almacenamiento de medios: el reservado y el feed usan portadas generadas, no archivos subidos.

## Intentos fallidos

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

## Última sesión (2026-12-05)

- Construido el concepto Amantes y Amados: catálogo de las 33, elecciones, constelación con latido Ferrari en coincidencias, llamas y match, chispas en el chat, memoria de encuentros con nota privada por lado, reservado con permisos por persona y plazo, bienvenida con elección de rol, Mission Control plegable.
- Renombrada toda la interfaz a Amante / Amado.
- Añadidos tests de experiencias, evals de chispas, E2E ampliado (39 comprobaciones) y capturas de las pantallas nuevas.
- Documentación, skills, agentes Maker/Verifier y CI.

## Próximos pasos

1. La dueña crea las variables en Vercel y EasyPanel (ver `docs/ENVIRONMENT.md`) y la credencial «JWT Auth» en n8n; después, `npm run db:migrate` contra el Postgres real.
2. Configurar Google OAuth (URI de redirección `https://<dominio>/api/auth/google/callback`) y probar el alta real → `/bienvenida`.
3. Elegir almacenamiento de medios (Vercel Blob o S3 compatible en EasyPanel, con aprobación) para que el reservado y el feed acepten fotos y vídeos reales con URLs firmadas de corta duración.
4. Contratar verificación de edad e identidad para Amantes y sustituir el acto manual por el resultado del proveedor.
5. Retirada de consentimiento de preferencias íntimas desde Ajustes (hoy: desmarcar o eliminar la cuenta).
6. Revisión legal por jurisdicción antes del lanzamiento (ver `SECURITY.md`).
7. Falta la URL de la página de referencia que se quería clonar: nunca llegó en el mensaje original.
8. Rutinas: triage automático cuando falle CI, revisión al abrir un PR y resumen diario. Están descritas en `ROADMAP.md`; no se han programado.
