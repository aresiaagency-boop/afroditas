# Puesta en marcha · paso a paso

> **Para activar las cuentas de Google de cada persona, la guía corta y al día es `docs/PUESTA_EN_MARCHA_GOOGLE.md`.** Esta es la larga, con EasyPanel, n8n y el worker.

Orden pensado para que cada paso se pueda comprobar antes del siguiente. Los valores secretos se
escriben **solo** en el panel de destino. Comprueba el resultado en cualquier momento con:

```bash
npm run doctor
```

Estado real a 2026-12-05 (hecho por API con las credenciales que guardó la dueña en el entorno del agente):

| Pieza | Estado |
|---|---|
| n8n · enrutador de eventos | **Hecho.** Publicado y verificado con eventos firmados (paso 5) |
| n8n · flujo de salud | Importado, sin publicar: espera la URL pública de la app |
| Vercel · proyecto enlazado a GitHub | **Hecho.** Cada commit de la rama de trabajo genera una vista previa |
| Vercel · variables | **Hecho:** `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `WEBHOOK_SIGNING_SECRET`, `N8N_WEBHOOK_BASE_URL` (producción y vista previa); `APP_URL`, `MIGRATE_ON_BUILD` (producción) |
| Vercel · producción | **Pendiente.** La rama de producción es `main`, que no existe; falta `DATABASE_URL` y tu autorización |
| PostgreSQL, Redis y worker en EasyPanel | **Pendiente** (pasos 1 y 2): el panel solo se alcanza desde tu navegador |
| Google OAuth | **Pendiente** (paso 3): se crea en la consola de Google Cloud |

- `WEBHOOK_SIGNING_SECRET` está en Vercel como variable legible: ábrela en Settings → Environment Variables para copiarla al worker de EasyPanel. Las otras dos son de tipo *sensitive* y no se pueden leer; si las necesitas en otro sitio, genera unas nuevas y sustitúyelas.
- Las vistas previas de Vercel exigen sesión de Vercel (Deployment Protection): solo las ve el equipo.
- El repositorio es **público** y su única rama es `claude/wizardly-turing-9103dc`. No contiene secretos.

## 0. Antes de empezar

Genera los tres secretos propios en tu terminal (no se guardan en ningún archivo):

```bash
npm run secrets
```

Sin terminal ni copia del repositorio: abre Chrome, pulsa F12, pestaña **Console**, pega esta línea
y pulsa Enter. Se calcula en tu propio navegador; ejecútala tres veces, una por secreto.

```js
crypto.getRandomValues(new Uint8Array(32)).reduce((s, b) => s + b.toString(16).padStart(2, "0"), "")
```

| Secreto | Dónde va |
|---|---|
| `AUTH_SECRET` | Vercel |
| `TOKEN_ENCRYPTION_KEY` | Vercel |
| `WEBHOOK_SIGNING_SECRET` | Vercel, worker de EasyPanel y credencial de n8n. **El mismo valor en los tres.** |

### De dónde sale cada valor

| Valor | Lo generas o lo copias de |
|---|---|
| `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `WEBHOOK_SIGNING_SECRET` | No existen todavía: los generas tú (arriba) |
| `DATABASE_URL` | EasyPanel → proyecto afroditas → servicio postgres → credenciales (usuario, contraseña, base, puerto externo) |
| `REDIS_URL` | EasyPanel → servicio redis → credenciales |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud → Google Auth Platform → Clients → Create client (paso 3) |
| API key de n8n (solo para que un agente importe los flujos) | n8n → Settings → n8n API → Create an API key. Se muestra una sola vez |
| Token de Vercel (solo si un agente va a configurar Vercel) | vercel.com → Account Settings → Tokens → Create |
| `OPENAI_API_KEY` | platform.openai.com → API keys |
| `HIGGSFIELD_API_KEY`, `EVOLUTION_API_KEY` | El panel de cada proveedor; opcionales al principio |

## 1. EasyPanel · PostgreSQL

Panel: `http://72.61.18.243:3000/projects/afroditas/postgres/postgres`

Vercel está fuera de la red de EasyPanel, así que la base de datos tiene que ser alcanzable desde
Internet. Eso obliga a tres cosas:

1. **Contraseña larga y aleatoria** para el usuario de la base (no la de por defecto si es corta).
2. **TLS.** La app exige conexión cifrada a cualquier servidor remoto y `npm run doctor` marca como fallo un `sslmode=disable`. Si el PostgreSQL del panel no ofrece TLS, hay que activarlo (`ssl = on` con certificado) o poner delante un proxy TCP con TLS. Con certificado autofirmado: pega la CA en `PGSSL_CA` (preferible) o usa `PGSSL_ALLOW_SELF_SIGNED=true`.
3. **Puerto expuesto** en el servicio, distinto de 5432 si es posible, y cortafuegos del servidor si puedes limitar orígenes.

Anota la URL externa con esta forma; es el valor de `DATABASE_URL`:

```
postgres://USUARIO:CONTRASEÑA@72.61.18.243:PUERTO/BASE
```

El worker y n8n viven dentro de EasyPanel: ellos usan la URL **interna** del servicio, no la externa.

> El panel se sirve por HTTP sin cifrar en una IP. Cualquier contraseña que escribas ahí viaja en claro.
> Ponle un dominio con HTTPS en cuanto puedas.

## 2. EasyPanel · Redis

Mismo criterio: contraseña y, si se expone hacia Vercel, TLS (`rediss://`). Sin `REDIS_URL` la app
funciona con límites de frecuencia en memoria por instancia; puedes dejarlo para después y dárselo
solo al worker por la red interna.

## 3. Google Cloud · OAuth

Consola: `https://console.cloud.google.com/auth/overview?project=afroditas-516800`

1. **Branding:** nombre de la app, correo de asistencia, dominio autorizado (el de Vercel o el tuyo).
2. **Audience:** mientras esté en pruebas, añade como usuarios de prueba las cuentas que van a entrar.
3. **Clients → Create client → Web application.**
   - Orígenes de JavaScript autorizados: `https://TU-DOMINIO`
   - URI de redirección autorizada: `https://TU-DOMINIO/api/auth/google/callback`
4. Copia el ID de cliente y el secreto directamente a Vercel (paso 4).

**El acceso con Google solo se enciende con `DATABASE_URL`.** En modo demostración la app lo mantiene apagado aunque
las claves estén en Vercel: las sesiones de la demo se firman con un valor público y cualquiera entra como administración
de ejemplo, así que ahí no debe entrar la identidad de nadie real. Orden correcto: base de datos primero, Google después.

Ámbitos que pide la app: `openid email profile`. No hace falta verificación de ámbitos sensibles.
Cada dominio nuevo (vista previa, dominio propio) necesita su propia URI de redirección.

## 4. Vercel

Proyecto: `https://vercel.com/aresiaagency/afroditas`

1. **Settings → Git:** conecta `aresiaagency-boop/afroditas`.
2. **Rama de producción.** Hoy la única rama es la de trabajo. Si Vercel la toma como producción, cada commit sale a producción. Recomendado: crear `main` desde esta rama y fijarla como rama de producción; las ramas `claude/**` generan vistas previas.
3. **Settings → Environment Variables** (plantilla completa en `docs/ENVIRONMENT.md`):

| Variable | Producción | Vista previa |
|---|---|---|
| `APP_URL` | `https://TU-DOMINIO` | vacía (usa la URL del despliegue) |
| `DATABASE_URL` | URL externa del paso 1 | vacía = simulación con datos ficticios |
| `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY` | del paso 0 | no hacen falta en simulación |
| `MIGRATE_ON_BUILD` | `true` | vacía |
| `PGSSL_CA` o `PGSSL_ALLOW_SELF_SIGNED` | según el paso 1 | — |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | del paso 3 | — |
| `ADMIN_EMAILS` | tu correo de Google | — |
| `N8N_WEBHOOK_BASE_URL` | `https://afroditas-n8n.7dklrk.easypanel.host/webhook` | — |
| `WEBHOOK_SIGNING_SECRET` | del paso 0 | — |
| `REDIS_URL` | si lo expones | — |
| `OPENAI_*`, `HIGGSFIELD_*`, `EVOLUTION_*` | cuando tengas las claves | — |

4. **Despliega primero una vista previa** (sin `DATABASE_URL`): debe abrir en modo simulación. Comprueba:

```bash
APP_URL=https://URL-DE-LA-VISTA-PREVIA npm run doctor
```

5. **Producción, cuando lo autorices.** Con `MIGRATE_ON_BUILD=true` el build aplica las migraciones pendientes antes de compilar (`npm run vercel-build`); si una falla, el despliegue se detiene y la versión anterior sigue en línea.
6. Entra con Google usando un correo de `ADMIN_EMAILS`: llegas como administración. Cualquier otra cuenta pasa por `/bienvenida`.

No actives `ALLOW_DEMO_LOGIN` en producción.

### Región de las funciones

`vercel.json` fija `"regions": ["cdg1"]` (París). Antes las funciones corrían en `iad1` (EE. UU.) y el público está
en España: cada página dinámica cruzaba el Atlántico dos veces. **Revísala cuando se sepa dónde está el PostgreSQL
de EasyPanel:** la función habla con la base varias veces por página, así que debe estar en la región de Vercel
más cercana a la base (por ejemplo `fra1` si el servidor está en Alemania), aunque quede algo más lejos del público.
La portada (`/`) es estática y no depende de la región: la sirve la red de distribución desde el punto más cercano.

## 5. n8n

Instancia: `https://afroditas-n8n.7dklrk.easypanel.host`

**Vía rápida (ya ejecutada el 2026-12-05; repítela cuando cambie un flujo o el secreto):**

```bash
N8N_BASE_URL=https://afroditas-n8n.7dklrk.easypanel.host N8N_API_KEY=… WEBHOOK_SIGNING_SECRET=… npm run n8n:deploy -- --verify
```

Con `APP_URL=https://tu-dominio` publica también el flujo de salud. Detalle en `n8n/README.md`.

**A mano, si prefieres el panel:**

1. **Credentials → Add credential → JWT Auth.** Key Type: Passphrase · Secret: `WEBHOOK_SIGNING_SECRET` · Algorithm: HS256. Nombre: «AFRODITAS · firma de webhooks».
2. **Importa los dos flujos.** En un flujo vacío, menú ⋯ → *Import from URL*:
   - `https://raw.githubusercontent.com/aresiaagency-boop/afroditas/claude/wizardly-turing-9103dc/n8n/workflows/afroditas-events-router.v1.json`
   - `https://raw.githubusercontent.com/aresiaagency-boop/afroditas/claude/wizardly-turing-9103dc/n8n/workflows/afroditas-health-check.v1.json`
3. En el nodo **Evento de AFRODITAS** (enrutador) y en **Firmar token** (salud), selecciona la credencial del punto 1.
4. En el flujo de salud, nodo **Configuración**: cambia `appUrl` por la URL de producción.
5. **Publica** los dos.
6. Comprueba: `npm run doctor` con `N8N_WEBHOOK_BASE_URL` definido debe decir «publicado y exige firma».

Los carriles del enrutador terminan en nodos «Conectar aquí»: ahí enlazas después tus automatizaciones
(avisos, revisión de contenido, WhatsApp de soporte). Detalle del contrato en `n8n/README.md`.

## 6. EasyPanel · worker

1. Servicio tipo *App* desde GitHub: repositorio `aresiaagency-boop/afroditas`, ruta de build `worker/`, Dockerfile incluido.
2. Variables: `DATABASE_URL` y `REDIS_URL` (URL **internas**), `N8N_WEBHOOK_BASE_URL`, `WEBHOOK_SIGNING_SECRET`, y `HIGGSFIELD_API_KEY` cuando la tengas. Si la conexión interna a PostgreSQL no usa TLS, añade `?sslmode=disable` a esa URL interna (nunca a la externa).
3. Sin dominios ni puertos: el worker no escucha.
4. En los logs debe aparecer el arranque y, si hay eventos pendientes, su entrega.

## 7. Comprobación final

```bash
APP_URL=https://TU-DOMINIO N8N_WEBHOOK_BASE_URL=https://afroditas-n8n.7dklrk.easypanel.host/webhook npm run doctor
```

Después, a mano: entrar con Google → `/bienvenida` → marcar alguna de las 33 experiencias → como administración,
verificar a una Amante de prueba → comprobar que aparece en Explorar. El skill `deploy-check` recoge
la lista completa.

## Si algo falla

| Síntoma | Causa habitual |
|---|---|
| `/api/health` dice `simulation: true` en producción | Falta `DATABASE_URL` en el entorno Production de Vercel |
| Error 500 al entrar | `DATABASE_URL` sin `AUTH_SECRET` |
| `self-signed certificate` en el build o en la app | Falta `PGSSL_CA` (o `PGSSL_ALLOW_SELF_SIGNED=true`) |
| `The server does not support SSL connections` | PostgreSQL sin TLS: ver paso 1 |
| Google: `redirect_uri_mismatch` | La URI registrada no coincide exactamente con `APP_URL` + `/api/auth/google/callback` |
| Google: acceso bloqueado | La app está en pruebas y la cuenta no es usuario de prueba |
| Eventos en `failed` o `dead` | n8n sin publicar o secreto distinto entre Vercel, worker y n8n |
| n8n responde 404 al webhook | Flujo sin publicar |
