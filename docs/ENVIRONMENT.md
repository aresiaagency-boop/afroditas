# Variables de entorno · registro de conexiones

Plantilla de configuración. **Nunca** pongas valores reales en el repositorio: viven solo en
Vercel Environment Variables (app), EasyPanel Secrets (worker) y n8n Credentials.
Sin ninguna variable la app arranca en **modo simulación** con datos ficticios.

> Esta plantilla debería llamarse `.env.example` en la raíz. La sesión que creó el proyecto tenía
> activo un plugin que bloquea la escritura de archivos `.env*`; copia el bloque de abajo a
> `.env.example` (para versionarlo) y a `.env.local` (para desarrollar). `.gitignore` ya
> ignora `.env*` y permite `.env.example`.

```dotenv
# ── Núcleo ────────────────────────────────────────────────────
# https://tu-dominio (obligatoria para Google OAuth)
APP_URL=
# postgres://usuario:clave@host:5432/afroditas (EasyPanel). Vacía = simulación
DATABASE_URL=
# redis://:clave@host:6379 (límites de frecuencia y bloqueo del worker)
REDIS_URL=
# openssl rand -hex 32 · obligatoria con DATABASE_URL
AUTH_SECRET=
# openssl rand -base64 32 · cifra tokens OAuth de redes (AES-256-GCM)
TOKEN_ENCRYPTION_KEY=
# openssl rand -hex 32 · el mismo valor en la credencial «JWT Auth» de n8n y en el worker
WEBHOOK_SIGNING_SECRET=
# true solo en staging con datos ficticios (npm run db:seed-demo)
ALLOW_DEMO_LOGIN=false
# Opcional: CA del PostgreSQL en PEM
PGSSL_CA=
# true solo si el PostgreSQL usa certificado autofirmado y no puedes fijar la CA
PGSSL_ALLOW_SELF_SIGNED=false

# ── Google OAuth (OpenID Connect) ─────────────────────────────
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# Correos (separados por coma) que entran como ADMIN al iniciar sesión con Google
ADMIN_EMAILS=

# ── OpenAI (agentes) ──────────────────────────────────────────
OPENAI_API_KEY=
# Id exacto del modelo de razonamiento y del modelo rápido
OPENAI_REASONING_MODEL=
OPENAI_FAST_MODEL=
# Tope mensual por cuenta en micro-USD (5000000 = 5 USD)
AI_MONTHLY_BUDGET_MICROUSD=5000000
# Tarifa de tu modelo, para el registro de costes
OPENAI_INPUT_MICROUSD_PER_1K_TOKENS=
OPENAI_OUTPUT_MICROUSD_PER_1K_TOKENS=

# ── Higgsfield (estudio audiovisual) ──────────────────────────
HIGGSFIELD_API_KEY=
HIGGSFIELD_API_BASE_URL=https://api.higgsfield.ai
# Ruta del modelo de imagen y de vídeo según tu panel de Higgsfield
HIGGSFIELD_IMAGE_MODEL_PATH=
HIGGSFIELD_VIDEO_MODEL_PATH=
# JSON con parámetros extra del modelo, p. ej. {"aspect_ratio":"4:5"}
HIGGSFIELD_IMAGE_PARAMS_JSON=
HIGGSFIELD_VIDEO_PARAMS_JSON=

# ── n8n (orquestador) ─────────────────────────────────────────
# https://afroditas-n8n.7dklrk.easypanel.host/webhook
N8N_WEBHOOK_BASE_URL=

# ── Evolution API (WhatsApp de soporte y seguridad) ───────────
EVOLUTION_API_BASE_URL=
EVOLUTION_INSTANCE_ID=
EVOLUTION_API_KEY=

# ── vidIQ y redes (deshabilitadas si están vacías) ────────────
VIDIQ_INTEGRATION_URL=
META_APP_ID=
TIKTOK_CLIENT_KEY=
PINTEREST_APP_ID=

# ── Worker de EasyPanel (worker/) ─────────────────────────────
# Usa DATABASE_URL, REDIS_URL, N8N_WEBHOOK_BASE_URL, WEBHOOK_SIGNING_SECRET, HIGGSFIELD_API_KEY y:
WORKER_INTERVAL_MS=5000
```

## Dónde va cada una

| Variable | Vercel (app) | EasyPanel (worker) | n8n |
|---|---|---|---|
| `DATABASE_URL`, `REDIS_URL` | sí | sí | — |
| `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `APP_URL`, `GOOGLE_*`, `ADMIN_EMAILS`, `OPENAI_*`, `AI_MONTHLY_BUDGET_MICROUSD` | sí | — | — |
| `WEBHOOK_SIGNING_SECRET` | sí | sí | credencial «JWT Auth» (passphrase, HS256) |
| `N8N_WEBHOOK_BASE_URL` | sí | sí | — |
| `HIGGSFIELD_API_KEY`, `HIGGSFIELD_API_BASE_URL` | sí | sí | — |
| `HIGGSFIELD_*_MODEL_PATH`, `HIGGSFIELD_*_PARAMS_JSON` | sí | — | — |
| `EVOLUTION_*`, `VIDIQ_INTEGRATION_URL`, `META_APP_ID`, `TIKTOK_CLIENT_KEY`, `PINTEREST_APP_ID` | sí | — | — |
