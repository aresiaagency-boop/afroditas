# Poner AFRODITAS en marcha con las cuentas de Google de cada persona

Guía corta para la dueña. Hoy la web pública (`https://afroditas-one.vercel.app`) funciona en **modo demostración**:
datos ficticios y tres cuentas de ejemplo. Para que cada persona entre con **su propia cuenta de Google** faltan dos
valores en Vercel y dos comprobaciones en Google Cloud. Nada más.

## Estado real a 2026-12-07

| Pieza | Estado |
|---|---|
| Claves de Google en Vercel (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) | **Puestas** |
| `APP_URL` en Vercel | **Puesta:** `https://afroditas-one.vercel.app` |
| Secretos propios (`AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `WEBHOOK_SIGNING_SECRET`) | **Puestos** |
| Migraciones al publicar (`MIGRATE_ON_BUILD=true`) | **Activado** |
| `DATABASE_URL` (PostgreSQL de EasyPanel) | **Falta** |
| `ADMIN_EMAILS` (quién es Dirección) | **Falta** |
| Dirección de vuelta autorizada en Google Cloud | **Por comprobar** (paso 3) |
| Pantalla de consentimiento de Google publicada | **Por comprobar** (paso 4) |

Mientras falte `DATABASE_URL`, la app sigue en demostración y el botón de Google está apagado a propósito: las
sesiones de la demo se firman con un valor público y ahí no debe entrar la identidad de nadie real.

## Lo que ya está probado, y lo que no

| Comprobación | Resultado |
|---|---|
| Las 11 migraciones en PostgreSQL 16.15 real (local) | Aplicadas, 0 pendientes |
| La app en modo real sobre ese PostgreSQL: 134 comprobaciones de extremo a extremo | 134 de 134, sin errores en los registros |
| Acceso con Google en modo real (`npm run auth:check`): ida a Google con PKCE, state y nonce; vuelta manipulada rechazada; las puertas no regalan el pase | 15 de 15 |
| El intercambio final con Google (que Google devuelva tu identidad) | **Sin probar:** necesita tu base de datos y una cuenta de Google real. Es el paso 6 |
| El PostgreSQL de EasyPanel alcanzable desde Vercel con TLS | **Sin probar:** su panel solo se abre desde tu navegador |

## Los pasos

### 1. Base de datos: `DATABASE_URL`

En EasyPanel, servicio PostgreSQL del proyecto `afroditas`:

1. Contraseña larga y aleatoria para el usuario de la base.
2. Conexión cifrada (TLS) activada. La app rechaza una conexión remota sin cifrar.
3. Puerto expuesto a Internet (Vercel está fuera de la red de EasyPanel).

El valor tiene esta forma. Escríbelo **solo** en Vercel, nunca en un chat ni en GitHub:

```
postgres://USUARIO:CONTRASEÑA@SERVIDOR:PUERTO/BASE
```

No añadas `sslmode` a la dirección: la app ya cifra sola toda conexión a un servidor remoto.

Vercel → proyecto `afroditas` → Settings → Environment Variables → `DATABASE_URL`, entorno **Production**, tipo *Sensitive*.

### 2. Quién es Dirección: `ADMIN_EMAILS`

Misma pantalla de Vercel. Valor: el correo de Google de cada persona de Dirección, separados por comas y en minúsculas.

```
ADMIN_EMAILS=direccion@tudominio.com,otra.persona@gmail.com
```

**Importante:** el papel de Dirección se decide la **primera vez** que esa cuenta entra. Pon `ADMIN_EMAILS` antes de
que nadie de Dirección entre con Google. Si alguien entró antes, quedó como Amado: hay que cambiarle el papel en la
base de datos (pídemelo y lo preparo).

### 3. Google Cloud: la dirección de vuelta

Google Cloud → proyecto `afroditas-516800` → Google Auth Platform → Clients → tu cliente web. Tiene que tener exactamente:

| Campo | Valor |
|---|---|
| Orígenes de JavaScript autorizados | `https://afroditas-one.vercel.app` |
| URI de redirección autorizados | `https://afroditas-one.vercel.app/api/auth/google/callback` |

Sin barra al final y con `https`. Si un día cambias de dominio, cambia `APP_URL` en Vercel y estos dos campos a la vez.

### 4. Google Cloud: quién puede entrar

Google Auth Platform → Audience:

- En estado **Testing**, solo entran las cuentas que añadas como «Test users» (hasta 100). Sirve para probar tú y tu equipo.
- En estado **In production**, entra cualquier cuenta de Google. AFRODITAS solo pide identidad y correo (`openid email`), que no son datos sensibles para Google: no hace falta su revisión.

Empieza en Testing con tus cuentas, y pásalo a producción cuando hayas hecho el paso 6.

### 5. Publicar

Dímelo y publico la versión actual. Al publicar, Vercel aplica las migraciones a tu base (está activado) y la app
arranca en modo real: desaparecen las cuentas de ejemplo y aparece «Entrar con Google».

La base empieza **vacía**: sin Amantes, sin Templos y sin datos de ejemplo.

### 6. Primera entrada, en este orden

1. **Tú, con una cuenta de `ADMIN_EMAILS`.** Entras con Google → llegas a Administración. Comprueba que arriba no pone «Demo».
2. **Una Amante de confianza**, con su Google → elige «Amante» en la bienvenida → rellena su perfil.
3. **Tú**, en Administración → Usuarios → «Verificar» a esa Amante, después de comprobar su edad e identidad con documentación, fuera de la app. Sin esto no aparece para nadie.
4. **Un Amado de prueba**, con su Google → elige «Amado» → pide un paquete en Membresías.
5. **Tú**, en Administración → Solicitudes de paquete → lo activas cuando hayas cobrado.

Si el paso 1 falla con «redirect_uri_mismatch», es el paso 3. Si dice que la cuenta no puede entrar, es el paso 4.

## Qué hace cada persona con su cuenta de Google

| Quién | Cómo entra | Qué tiene que pasar después |
|---|---|---|
| **Dirección** | Google, con un correo de `ADMIN_EMAILS` puesto antes de su primera entrada | Nada: ya ve Administración, Dirección y Finanzas de la casa |
| **Amante** | Google → elige «Amante» (se elige una sola vez) | Dirección verifica su edad. Después: sus 33 experiencias, su Portal Rojo, su convenio de La Bóveda Roja y sus planes |
| **Amado** | Google → elige «Amado» (se elige una sola vez) | Pide un paquete; Dirección lo activa. Con «El Portal Rojo» se le abre el palacio |

Nadie escribe una contraseña en AFRODITAS: la identidad la da Google, y la app solo guarda un identificador y el correo.
La cuenta de Google **no acredita la mayoría de edad**: por eso existe la verificación de Dirección.

### Las dos puertas que piden identificarse otra vez

| Puerta | Quién | Qué pasa | Cuánto dura el pase |
|---|---|---|---|
| El Portal Rojo (`/portal-rojo/entrada`) | Amado con el paquete, o Amante verificada | Otra vuelta por Google, que tiene que devolver **la misma cuenta** | 2 horas |
| Tus Finanzas (`/studio/finanzas/entrada`) | Solo la Amante | Igual | 30 minutos |

Si Google pide o no la contraseña en esa vuelta lo decide Google según su propia sesión; lo que la app comprueba es
que vuelve la misma cuenta. Con otra cuenta, no hay pase.

## Lo que sigue en manual aunque entres con Google

- **Cobros.** No hay procesador de pagos conectado (`docs/PAYMENTS.md`). Los paquetes y los planes de placer los cobras tú y lo confirmas en Administración.
- **Verificación de edad.** Manual, por Dirección, con documentación.
- **Vídeo de La Bóveda Roja.** Hoy se guarda la ficha y la huella, no el archivo (`docs/PORTAL_ROJO.md`).
- **Redis y worker.** Sin `REDIS_URL` los límites de frecuencia viven en la memoria de cada función: vale para empezar, no para mucho tráfico.

## Para comprobarlo después de publicar

```bash
APP_URL=https://afroditas-one.vercel.app npm run doctor
```

Y desde fuera, sin terminal: abre `https://afroditas-one.vercel.app/api/health`. Tiene que decir
`"database":"postgres"` y `"simulation":false`.

## Antes de abrir al público

- Cambia la clave de n8n y el token de Vercel que se pegaron en una conversación hace días.
- Revisión legal (`SECURITY.md`) y política de privacidad con el tratamiento de datos íntimos.
- Un procesador de pagos que acepte el negocio por escrito, o seguir cobrando a mano.
