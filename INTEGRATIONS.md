# Integraciones

Cada integración tiene un adaptador. Si faltan sus variables, funciona en **simulación** (etiquetada en
la interfaz) o queda **deshabilitada**. El estado se ve en `/studio/conexiones` y en `/admin`, y se
calcula en `src/lib/integrations/registry.ts` sin hacer llamadas de red.

| Motor | Papel | Variables | Sin configurar | Estado de verificación |
|---|---|---|---|---|
| PostgreSQL (EasyPanel) | Base de datos | `DATABASE_URL`, `AUTH_SECRET` | PGlite en memoria, datos ficticios | Probado con PostgreSQL 16 local; la instancia de EasyPanel, no |
| Redis (EasyPanel) | Límites de frecuencia, bloqueo del worker | `REDIS_URL` | Límites en memoria por instancia | Probado con Redis local |
| Google OAuth | Inicio de sesión OIDC | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL` | Solo acceso de demostración | Flujo implementado (PKCE, state, nonce); no probado en vivo |
| n8n | Orquestación de eventos | `N8N_WEBHOOK_BASE_URL`, `WEBHOOK_SIGNING_SECRET` | Los eventos esperan en el outbox | Probado con n8n 2.50.7 local; no importado en la instancia real |
| OpenAI | Agentes de IA | `OPENAI_API_KEY`, `OPENAI_REASONING_MODEL`, `OPENAI_FAST_MODEL` | Plantillas de simulación | No probado en vivo |
| Higgsfield | Imagen y vídeo | `HIGGSFIELD_API_KEY`, `HIGGSFIELD_*_MODEL_PATH` | Trabajo simulado que termina solo | No probado en vivo |
| Evolution API | WhatsApp de soporte y seguridad | `EVOLUTION_API_BASE_URL`, `EVOLUTION_INSTANCE_ID`, `EVOLUTION_API_KEY` | Los avisos no salen de la app | No probado en vivo |
| vidIQ | Tendencias editoriales | `VIDIQ_INTEGRATION_URL` | Deshabilitada | Sin API autorizada; no hay scraping |
| Meta, TikTok, Pinterest | Publicación autorizada por OAuth | `META_APP_ID`, `TIKTOK_CLIENT_KEY`, `PINTEREST_APP_ID` | Deshabilitadas | Sin apps registradas |

La plantilla completa de variables está en `docs/ENVIRONMENT.md`.

## Google OAuth

- Inicio: `GET /api/auth/google` · Retorno: `GET /api/auth/google/callback`.
- En Google Cloud, URI de redirección autorizada: `https://<dominio>/api/auth/google/callback`.
- Ámbitos: `openid email profile`. No se guarda el token de Google; solo `sub`, correo y nombre.
- Una cuenta nueva entra sin rol elegido y pasa por `/bienvenida`: Amante o Amado, alias y permisos.
- Los correos de `ADMIN_EMAILS` entran como administración.
- Google no acredita la mayoría de edad: la declaración se registra aparte y las Amantes necesitan verificación independiente antes de publicarse (pendiente de proveedor).

## n8n

Contrato, cabeceras y puesta en marcha en `n8n/README.md`. Resumen:

- Salida: `POST {N8N_WEBHOOK_BASE_URL}/afroditas-events` con sobre `{id, type, version, owner, occurredAt, payload}`. El payload lleva identificadores, nunca datos personales ni las elecciones de las 33 experiencias.
- Autenticación: `Authorization: Bearer <JWT HS256>` con `bsha` (SHA-256 del cuerpo), `jti` (= id del evento) y caducidad de 120 s; además `x-afroditas-signature` (HMAC) para receptores que no sean n8n.
- Entrada: `POST /api/events/n8n` acepta JWT o HMAC, rechaza repeticiones e ignora duplicados (`webhook_receipts`).
- El secreto vive en la credencial «JWT Auth» de n8n, en Vercel y en el worker. Nunca en el JSON del flujo.
- Despliegue de los flujos por la API pública de n8n: `npm run n8n:deploy` (crea la credencial, crea o actualiza por nombre, publica y verifica). El enrutador está publicado en la instancia real desde el 2026-12-05.
- En la misma instancia hay un flujo «afrodita» de la dueña (webhook `afrodita`, agente con OpenAI, Redis, Postgres y envíos de WhatsApp). No pertenece a este repositorio y no se toca.

Los 13 eventos: `ACCOUNT_CREATED`, `ACCOUNT_VERIFIED`, `SECURITY_ALERT`, `MEDIA_GENERATION_REQUESTED`,
`MEDIA_GENERATION_COMPLETED`, `CONTENT_REVIEW_REQUIRED`, `CONTENT_APPROVED`, `AUTHORIZED_SOCIAL_PUBLICATION`,
`SUBSCRIPTION_CHANGED`, `MODERATION_CASE_CREATED`, `DATA_EXPORT_REQUESTED`, `DATA_DELETION_REQUESTED`,
`INTEGRATION_HEALTH_CHECK`.

Las llamas, los matches y las chispas **no** generan eventos hacia n8n: no hay automatización de
mensajes entre Amantes y Amados.

## Worker (EasyPanel)

`worker/` es un proceso Node sin dependencias de Next. Cada ciclo: reintenta eventos del outbox con
espera exponencial y sondea los trabajos de Higgsfield pendientes. Un bloqueo en Redis evita dos
líderes. Variables: `DATABASE_URL`, `REDIS_URL`, `N8N_WEBHOOK_BASE_URL`, `WEBHOOK_SIGNING_SECRET`,
`HIGGSFIELD_API_KEY`, `HIGGSFIELD_API_BASE_URL`. Ver `worker/README.md`. La imagen Docker no se ha construido.

## OpenAI

`src/lib/agents/run.ts`. Cada agente tiene instrucciones versionadas (`promptVersion`), tope mensual
por cuenta (`AI_MONTHLY_BUDGET_MICROUSD`) y registro de uso en `ai_usage`. La entrada pasa el filtro
de seguridad antes de salir. Los identificadores de modelo los fija quien despliega; el código no asume ninguno.

## Higgsfield

`src/lib/integrations/higgsfield.ts`. Contrato usado: envío `POST /<ruta-del-modelo>` → `request_id`;
estado `GET /requests/<id>/status` con estados terminales `completed | failed | nsfw | canceled`.
La ruta del modelo y sus parámetros se configuran por variable porque dependen del plan contratado.

Higgsfield rechaza contenido sexual explícito (estado `nsfw`). Sirve para portadas, ambientes, moda y
piezas sugerentes; el contenido explícito lo sube cada Amante. La app muestra el rechazo tal cual.

## Evolution API

`src/lib/integrations/evolution.ts`. Solo para avisos de soporte y seguridad a quien dio su
consentimiento (`consents.kind = 'whatsapp'`). Contrato usado: `POST {base}/message/sendText/{instancia}`
con cabecera `apikey`. No hay mensajes comerciales, masivos ni conversaciones automatizadas con Amados.

## Redes sociales

Solo OAuth oficial; los tokens se cifran con AES-256-GCM (`TOKEN_ENCRYPTION_KEY`). No se piden
contraseñas. La publicación es siempre una acción aprobada por la Amante y sujeta a las normas de
cada red, que en general no admiten publicidad de servicios sexuales.

## Almacenamiento de medios (pendiente)

El feed y el reservado usan portadas generadas (`JewelArt`). Para subir fotos y vídeos reales hace
falta elegir almacenamiento (Vercel Blob o un S3 compatible en EasyPanel) con aprobación expresa.
El modelo de permisos del reservado ya está hecho: bastará servir cada archivo con una URL firmada
de corta duración tras comprobar `vaultVisibleTo`.
