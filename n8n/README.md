# n8n · workflows versionados

n8n es el orquestador de eventos. Los workflows se versionan aquí y se despliegan en
`https://afroditas-n8n.7dklrk.easypanel.host` con `npm run n8n:deploy`. Desde el 2026-12-05 el
enrutador está **publicado y verificado** en esa instancia; el de salud está importado y sin publicar
hasta que la app tenga URL pública (ver «Estado de validación»).

En esa instancia vive además el flujo «afrodita» de la dueña (WhatsApp con agente). No es de este
repositorio: el despliegue solo toca los flujos cuyo nombre coincide con los de `workflows/`.

| Archivo | Id | Qué hace |
|---|---|---|
| `workflows/afroditas-events-router.v1.json` | `afrEventsRouterV1` | Recibe los 13 eventos de la app, valida token y cuerpo, descarta repetidos y reparte por carriles. |
| `workflows/afroditas-health-check.v1.json` | `afrHealthCheckV1` | Cada hora consulta `/api/health` y registra un `INTEGRATION_HEALTH_CHECK` firmado en la app. |

Los JSON se generan con `python3 scripts/build-n8n-workflows.py`. Edita el script, no el JSON.

## Puesta en marcha

### Automática (recomendada)

```bash
N8N_BASE_URL=https://afroditas-n8n.7dklrk.easypanel.host N8N_API_KEY=… WEBHOOK_SIGNING_SECRET=… npm run n8n:deploy -- --verify
```

La API key se crea en n8n → Settings → n8n API. El script crea la credencial «JWT Auth», crea o
actualiza los dos flujos buscándolos por nombre, publica el enrutador y, con `--verify`, le envía un
evento firmado, uno repetido y cuatro que deben rechazarse. Añade `APP_URL=https://tu-dominio` para
rellenar `appUrl` y publicar también el flujo de salud. Es idempotente: repetirlo actualiza, no duplica.
Nunca imprime secretos.

Si el evento bien firmado vuelve con «No token provided», algo en tu red quita la cabecera
`Authorization` (pasa en las sesiones de agentes en la nube). Añade `--relay`: las pruebas salen
desde dentro de n8n mediante un flujo temporal que se borra al terminar.

### A mano

1. **Credencial.** En n8n crea una credencial **JWT Auth**: *Key Type* = Passphrase,
   *Secret* = el valor de `WEBHOOK_SIGNING_SECRET`, *Algorithm* = HS256. Nómbrala
   «AFRODITAS · firma de webhooks». El secreto vive en n8n Credentials, nunca en el JSON.
2. **Importa** los dos archivos (menú *Import from file*, o `n8n import:workflow --separate --input=n8n/workflows`).
3. En los nodos **Evento de AFRODITAS** (enrutador) y **Firmar token** (salud) selecciona esa credencial.
4. En el workflow de salud, nodo **Configuración**, cambia `appUrl` por la URL pública de la app.
5. **Publica** ambos workflows.
6. En Vercel y en el worker define `N8N_WEBHOOK_BASE_URL=https://afroditas-n8n.7dklrk.easypanel.host/webhook`.

## Contrato de eventos (v1)

La app envía `POST {N8N_WEBHOOK_BASE_URL}/afroditas-events` con este sobre:

```json
{ "id": "uuid", "type": "CONTENT_APPROVED", "version": 1, "owner": "uuid | null",
  "occurredAt": "2026-12-05T02:00:00.000Z", "payload": { "postId": "uuid" } }
```

El payload es mínimo: identificadores, nunca datos personales ni contenido.

| Cabecera | Para qué |
|---|---|
| `Authorization: Bearer <JWT HS256>` | Lo valida el nodo Webhook. Claims: `bsha` (SHA-256 del cuerpo exacto), `jti` (= `id`), `iat`, `exp` (120 s), `iss`. |
| `x-afroditas-signature: t=<unix>,v1=<hex>` | HMAC-SHA256 de `<t>.<cuerpo>`, para receptores que no sean n8n. |
| `x-afroditas-event-id` | Id del evento. |

El enrutador responde `200 {"ok":true,"duplicate":false|true}`. Sin token → 401; token de otro
secreto o caducado → 403 (lo decide n8n); cuerpo que no coincide con `bsha` o `jti` → 401.
La idempotencia guarda 24 h de ids en los datos estáticos del workflow.

De n8n hacia la app: `POST {APP_URL}/api/events/n8n` con el mismo esquema de token (el nodo JWT
lo firma con la credencial). La app acepta `MEDIA_GENERATION_COMPLETED`, `CONTENT_APPROVED` e
`INTEGRATION_HEALTH_CHECK`, rechaza tokens de más de 5 minutos y descarta ids repetidos.

### Carriles del enrutador

| Carril | Eventos |
|---|---|
| Seguridad | `SECURITY_ALERT`, `MODERATION_CASE_CREATED` |
| Contenido | `MEDIA_GENERATION_REQUESTED`, `MEDIA_GENERATION_COMPLETED`, `CONTENT_REVIEW_REQUIRED`, `CONTENT_APPROVED`, `AUTHORIZED_SOCIAL_PUBLICATION` |
| Cuenta | `ACCOUNT_CREATED`, `ACCOUNT_VERIFIED`, `SUBSCRIPTION_CHANGED` |
| Datos personales | `DATA_EXPORT_REQUESTED`, `DATA_DELETION_REQUESTED` |
| Salud | `INTEGRATION_HEALTH_CHECK` |

Cada carril termina en un nodo «Conectar aquí · …» vacío: es el punto donde se enganchan las
automatizaciones (aviso al equipo de moderación, correo de bienvenida, etc.). v1 no envía nada a terceros.

## Estado de validación

Probado el 2026-12-05 con n8n 2.50.7 local (Node 24), PostgreSQL 16 y Redis locales:

- Importación por CLI de ambos workflows y de la credencial: correcta.
- Enrutador: evento firmado → 200; repetido → `duplicate:true`; sin token → 401; otro secreto → 403;
  cuerpo manipulado → 401; token de otro evento → 401; token caducado → 403.
- La app entregó sus eventos reales (`SECURITY_ALERT`, `MEDIA_GENERATION_*`, `CONTENT_APPROVED`) y el outbox quedó `delivered`.
- Salud: n8n firmó el evento y la app lo registró en `webhook_receipts`.

Instancia real de EasyPanel, 2026-12-05, con `npm run n8n:deploy -- --verify --relay`:

- Credencial y dos flujos creados por API; segunda ejecución: actualiza y sustituye la credencial sin duplicar.
- Enrutador publicado: evento firmado → 200 `duplicate:false`; repetido → 200 `duplicate:true`; sin token → 401;
  cuerpo manipulado → 401; otro secreto → 403; token de otro evento → 401.
- El flujo «afrodita» de la dueña quedó intacto (misma fecha de actualización antes y después).

**Sin validar en la instancia real:** el flujo de salud (necesita la app en una URL pública) y la entrega
de eventos desde la app desplegada. Los nodos usan versiones de tipo antiguas a propósito (Webhook 2, IF 2,
Switch 3, Crypto 1, Code 2, JWT 1) para funcionar también en n8n 1.x reciente; eso no se ha comprobado.
