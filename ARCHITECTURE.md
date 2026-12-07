# Arquitectura

## Vista general

```
                 ┌──────────────────────────── Vercel ────────────────────────────┐
 Navegador ────▶ │ Next.js App Router                                             │
 (Amante/Amado)  │  · Server Components (lectura)   · Server Actions (escritura)  │
                 │  · /api/feed  /api/studio/live  /api/health                    │
                 │  · /api/auth/google  /api/events/n8n (entrada firmada)         │
                 └───────┬───────────────┬──────────────────────┬─────────────────┘
                         │ pg (TLS)      │ ioredis              │ POST firmado (JWT+HMAC)
                 ┌───────▼───────────────▼──────── EasyPanel ───▼─────────────────┐
                 │ PostgreSQL        Redis             n8n (orquestador)          │
                 │      ▲              ▲                 │  ▲                      │
                 │      └── worker ────┘  reintentos ────┘  └── flujo de salud    │
                 │          (outbox + sondeo de medios)                           │
                 └────────────────────────────────────────────────────────────────┘
        Proveedores externos, solo desde servidor: Google OIDC · OpenAI · Higgsfield · Evolution API
```

Vercel sirve la app y nunca mantiene una función abierta esperando un proceso largo: la generación
audiovisual se encola (`media_jobs`), el cliente sondea y el worker de EasyPanel consulta al proveedor.

## Modo simulación

Sin `DATABASE_URL` la app arranca con PGlite (PostgreSQL embebido en memoria), ejecuta las mismas
migraciones de `db/migrations` y carga `src/lib/db/seed.ts`. Todo lo simulado lleva la etiqueta
«Simulación» en la cabecera y en `/studio/conexiones`. Un solo SQL para los dos motores.

Arrancar PGlite desde cero ejecuta `initdb` dentro de WebAssembly, que es lo más lento de un arranque en frío.
`npm run build` lo hace una vez (`scripts/sim-snapshot.mjs`) y deja en `db/simulation/` el directorio de datos con las
migraciones aplicadas; `src/lib/db/snapshot.ts` lo carga si corresponde exactamente a `db/migrations` y, si no,
arranca desde cero como siempre. Los datos ficticios se siembran en cada arranque: sus fechas son relativas a «ahora».

## Velocidad

- **La portada es estática.** `/` no lee cookies ni sesión. La puerta de edad va en el HTML y la oculta
  `html[data-adult="1"]`, que pone un guion en línea del `<head>` antes del primer pintado. Quien trae cookie de
  sesión recibe `/portada` (reescritura en `next.config.ts`), que comprueba la sesión y cambia dos rótulos.
- **Una espera, no tres.** El layout con sesión solo espera a saber quién mira; el recuento de avisos se resuelve
  mientras la página pide sus datos (`shell/unread.tsx`), y cada página pide lo suyo a la vez (`Promise.all`).
- **Respuesta al toque.** Las pantallas de la barra inferior tienen `loading.tsx`. No lo tienen las que responden con
  404 o redirección según los datos (perfil, conversación, acuerdo, administración): el estado HTTP se decide antes de pintar.
- **Efectos.** Lo que se anima sin parar usa `transform` y `opacity`, o cambia a saltos (`steps()`, escaleras `--stair-*`);
  fuera de pantalla se pausa (`shell/pause-offscreen.tsx`). Antes de añadir una animación continua, mide con `npm run perf`.

## Capas

| Capa | Ubicación | Regla |
|---|---|---|
| Rutas y páginas | `src/app` | Componentes de servidor; leen por repos |
| Acciones | `src/app/actions.ts`, `src/app/experience-actions.ts` | `guard()` + zod + `safetyError()` |
| Dominio | `src/lib/experiences`, `src/lib/agents` | Funciones puras, testeables sin base de datos |
| Datos | `src/lib/repos/*` | Único lugar con SQL |
| Seguridad | `src/lib/security/*`, `src/lib/auth/*` | Firma, cifrado, filtro, límites, RBAC |
| Integraciones | `src/lib/integrations/*`, `src/lib/events.ts` | Adaptador real o simulación etiquetada |
| Interfaz | `src/components/diamond`, `…/experiences`, `…/social`, `…/studio` | Sistema Liquid Diamond |

## Roles y permisos

`admin`, `professional` (Amante), `member` (Amado). El rol se lee de la base de datos en cada
petición, no del token. La matriz está en `src/lib/auth/rbac.ts`. Permisos del concepto nuevo:

| Permiso | Amado | Amante |
|---|---|---|
| `experience.choose` | sí | sí |
| `flame.light` | sí | no |
| `flame.answer` | no | sí |
| `encounter.create` | no | sí |
| `encounter.note` | sí | sí |
| `vault.manage` | no | sí |

## Modelo de datos del concepto Amantes y Amados

```
users ──< experience_choices(user_id, experience_id)        lo que ofrece / lo que desea
users ──< flames(member_id, pro_id, created_at, matched_at)  llama del Amado; match si matched_at
flames ⇒ conversations(pro_id, member_id)                    se abre al corresponder
conversations ⇒ encounters(pro_id, member_id, experience_id, title, happened_on,
                           pro_note, member_note)            memoria; cada nota la lee solo su autor
users ──< vault_items(owner_id, kind, title, media_seed)     reservado de la Amante
vault_items ──< vault_grants(item_id, viewer_id, starts_at, expires_at)  a quién y hasta cuándo
```

Las 33 experiencias no están en la base de datos: son contenido versionado en
`src/lib/experiences/catalog.ts` (id estable, universo, familia, intensidad, raíz histórica, relato,
guía, cuidados, chispa). La base guarda solo el id elegido.

### Flujo de afinidad

1. Tras Google, `/bienvenida`: Amante o Amado, alias, mayoría de edad y permiso para guardar elecciones íntimas.
   Una Amante nueva queda invisible para terceros hasta que administración verifica su edad.
2. `/afinidades` («Las 33 experiencias»): arriba, la tira de mis elecciones («Has escogido N de 33 experiencias»); debajo, las 33 experiencias en cuatro diosas plegables. Cada una se enciende o se apaga. Al abrirla, el servidor devuelve el relato (Amado) o la guía (Amante).
3. El Amado ve en cada perfil y en `/llamas` la constelación de 33 gemas: laten en rojo Ferrari las que él desea y ella ofrece.
4. El Amado enciende una llama. La Amante la ve en `/llamas` y en el Panel de control de Diosas (`/studio`), con las coincidencias y nada más.
5. Si ella corresponde: match, conversación abierta y notificación.
6. En el chat, «chispa» pide a Hermes hasta tres frases a partir de lo compartido y del último recuerdo. Rellenan el borrador; no se envían solas.
7. La Amante guarda recuerdos en la memoria de encuentros; cada parte añade su nota privada.
8. La Amante abre piezas de su reservado a un match concreto por 24 h, 7 días, 30 días o sin fecha de fin, y puede retirarlo.

## Templos de Placer

Espacios afiliados: el local pone el sitio, la hostelería y la seguridad; cada Amante es independiente.

- `src/lib/temples/network.ts` reglas puras: quién ve la red, rangos de evento, cortesías, niveles del pasaporte, fechas de presencia y el código de afiliación con su huella.
- `src/lib/temples/trust.ts` puntuación de confianza (Amante, Amado, Templo), pura y con casos en `eval/templos.jsonl`. `levers.ts`, las palancas de Dirección.
- `src/lib/repos/temples.ts` red, presencia, pasaporte, reseñas, ayuda y gestión; `repos/trust.ts` conformidad y entradas de la puntuación; `repos/direction.ts` los agregados del panel.
- `src/app/temple-actions.ts` acciones; `/templos`, `/templos/[slug]`, `/studio/templos`, `/admin/templos`, `/admin/direccion`.
- Tablas (migración 0009): `temples`, `temple_presence`, `temple_stamps`, `temple_events`, `conformities`, `temple_reviews`, `help_requests`.

Fase 1: los Templos los da de alta administración. No hay cuentas ni rol de Templo.

## Eventos

Toda acción relevante escribe en `events_outbox` dentro de la misma operación y se intenta entregar
a n8n al momento. Si falla, el worker reintenta con espera exponencial (30 s → 1 h, 8 intentos, luego
`dead`). 13 tipos (`src/lib/events.ts`). La entrada desde n8n (`/api/events/n8n`) exige firma y es
idempotente por `webhook_receipts`. Detalle en `INTEGRATIONS.md` y `n8n/README.md`.

## Agentes de IA

Cinco agentes con instrucciones versionadas (`src/lib/agents/catalog.ts`): Musa (contenido),
Calíope (crecimiento), Hermes (mensajes), Argos (seguridad), Midas (ingresos). Todos devuelven
propuestas marcadas como IA. Con `OPENAI_API_KEY` usan OpenAI con tope de gasto mensual por cuenta;
sin ella, plantillas de simulación. Las chispas de Hermes son deterministas y no llaman a ningún modelo.

## Decisiones

- **Un solo SQL** para PGlite y PostgreSQL: lo que pasa en simulación pasa en producción.
- **Catálogo en código**, no en base de datos: se revisa en PR, se testea contra el filtro y se versiona.
- **`<details>` nativo** para plegar: accesible por teclado, sin JavaScript, sin estado que sincronizar.
- **Rol elegido una vez** en la bienvenida; no hay cambio de rol desde la interfaz.
