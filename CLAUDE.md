# AFRODITAS V4 · guía para agentes

Red social para adultos. **Amantes** (rol `professional`) gestionan su cuenta, sus 33 experiencias,
su agenda y sus ganancias. **Amados** (rol `member`) eligen sus 33 experiencias, encienden llamas y, si ella
corresponde, hay match y conversación. En la interfaz se dice siempre Amante / Amado; en código y
base de datos los roles siguen siendo `professional` / `member` / `admin`.

Vocabulario de la interfaz (los nombres de archivos, componentes y API no cambian):

| Se dice | Qué es | Dónde |
|---|---|---|
| «Las 33 experiencias» | El catálogo. Nunca «Las 33» a secas | `/afinidades` |
| «Las Diosas» | El nombre colectivo de las Amantes y la página de Venus, Hathor, Ishtar y Aphrodite | `/diosas` (`/heritage` redirige) |
| «Panel de control de Diosas» | El panel de la Amante (antes «Mission Control») | `/studio` |
| «Cupido» | Asistente de IA del Amado: enfoca una idea y la gradúa con el medidor de intensidad (1 a 5) | `/cupido` |
| «Membresías» | Los paquetes: Oro, Ultra, Macho Alfa y El Portal Rojo (Amados); Diosa Gestión (Amantes) | `/membresias` |
| «El Portal Rojo» · «Las 33 Redside» | Sección ULTRAVIP: 33 prácticas de alta intensidad. El Amado propone, la Amante dispone. En código sigue llamándose `redoor`. Es un palacio con puerta y pase propios, seis salas, cámara y «La Bóveda Roja» (`docs/PORTAL_ROJO.md`) | `/portal-rojo/entrada` → `/portal-rojo` (`/redoor` redirige) |
| «Tus Finanzas» · «Planes de placer» | El panel de dinero de la Amante (con segunda identificación) y lo que ofrece: contenido y servicios **a distancia**, a su precio; la casa se queda el 20 %. Nunca un encuentro | `/studio/finanzas/entrada` → `/studio/finanzas` · `/planes` (Amado) · `/admin/finanzas` (Dirección) |
| «Pagos y facturas» · «Facturación» | Lo que cada persona paga a la casa (transferencia con referencia; tarjeta y Bizum cuando haya TPV), su contrato, su orden de domiciliación y sus facturas · el panel de Dirección: cobros, extracto del banco, facturas e IVA (`docs/FACTURACION_Y_COBROS.md`) | `/pagos`, `/contrato`, `/facturas/[id]` · `/admin/facturacion` |
| «Templos de Placer» · «la casa» | Clubes afiliados a la red, bajo su responsabilidad. Un club puede tener cuenta propia (rol `temple`): su ficha, su logotipo, sus datos de contacto y la lista de Amantes que han aceptado figurar en su casa. No gestiona personas: cada Amante tiene su cuenta, acepta ella, se va cuando quiere y anuncia sola su presencia | `/templos` · `/templo` (panel del club) · `/studio/templos` (la Amante) |

| «Modo gratis» · «Publicidad» | El Amado sin paquete ve anuncios de marcas, revisados por Dirección; con cualquier paquete desaparecen. Las empresas piden campaña en una página pública (`docs/PUBLICIDAD.md`) | `/anunciate` · `/admin/publicidad` · Ajustes → Publicidad |
| «La escalera» | La invitación de la casa a un Amado: **siempre El Portal Rojo primero** y, debajo, los demás paquetes de mayor a menor (decisión de la dueña, 2026-12-08) | Inicio, `/membresias` |
| «Colecciones» | Lo que publica una Amante: la **abierta** (el gancho, insinúa) y dos de pago solo para sus suscriptores, **Sexual** y **Explícita** (`posts.rating`) | Inicio, perfil, el compositor |
| «Morgan» | El agente financiero: el parte de la Amante, el reparto del beneficio neto de la casa y lo que conviene empujar o rotar. Los porcentajes solo los ve y los fija el Director General (`docs/MORGAN.md`) | `/studio/finanzas` · `/admin/finanzas` · `/templo` |
| «Lista de precios» | Paquetes y planes de placer con IVA, con sesión. Sin márgenes ni repartos | `/precios` |
| «El muro de fantasías» · «apodo» | Lo que los Amados cuentan, firmado con su apodo, con su permiso expreso y revisado por moderación | `/fantasias` · Ajustes → Tu apodo |

Lee `MEMORY.md` antes de empezar y actualízalo al terminar.

## Stack

| Capa | Tecnología |
|---|---|
| App | Next.js 16 App Router, React 19, TypeScript 6 estricto, Tailwind v4 |
| Hosting | Vercel (no se sustituye) |
| Datos | PostgreSQL en EasyPanel (`pg`). Sin `DATABASE_URL`: PGlite en memoria con las mismas migraciones y datos ficticios |
| Caché y límites | Redis en EasyPanel (`ioredis`). Sin `REDIS_URL`: límites en memoria |
| Orquestación | n8n (webhooks firmados JWT + HMAC), worker Node en EasyPanel |
| IA | OpenAI (agentes), Higgsfield (medios). Sin clave: adaptador de simulación etiquetado |
| Auth | Google OIDC (PKCE + state + nonce), sesión JWT en cookie `afr_session` |

## Comandos clave

```bash
npm run dev            # desarrollo (simulación si no hay DATABASE_URL)
npm run lint           # eslint
npm run typecheck      # tsc --noEmit
npm test               # vitest: seguridad, datos, experiencias, worker, evals
npm run eval           # solo eval/*.jsonl
npm run build          # next build
npm run db:migrate     # aplica db/migrations a DATABASE_URL (-- --status para listar)
npm run db:seed-demo   # datos ficticios en un Postgres vacío (SEED_DEMO=datos-ficticios)
npm run e2e            # Playwright contra BASE_URL; necesita servidor recién arrancado
npm run screenshots    # capturas de todas las pantallas por rol en artifacts/screens (y la portada viva, con movimiento)
npm run audit:layout   # maquetación: solapes, desbordes, simetría y objetivos táctiles en todas las pantallas y tamaños (BASE_URL, servidor recién arrancado)
npm run auth:check     # acceso con Google y las dos puertas, contra un servidor en modo real (BASE_URL, AUTH_SECRET)
npm run tpv:check      # el TPV virtual (tarjeta y Bizum por Redsys) entero sin banco, contra un servidor en modo real recién sembrado (BASE_URL, AUTH_SECRET, DATABASE_URL, REDSYS_*)
npm run doctor         # diagnóstico del entorno: variables, Postgres, Redis, n8n, despliegue (APP_URL)
npm run vercel:env     # audita las variables del proyecto en Vercel contra lo que lee el código: qué falta, qué está a medias, qué secreto está en claro o en entornos de más (VERCEL_PROJECT_ID, VERCEL_TOKEN). Solo nombres, nunca valores
npm run secrets        # genera AUTH_SECRET, TOKEN_ENCRYPTION_KEY y WEBHOOK_SIGNING_SECRET en tu terminal
npm run n8n:deploy     # despliega n8n/workflows por la API de n8n (N8N_BASE_URL, N8N_API_KEY); -- --verify [--relay] lo comprueba
```

Antes de dar algo por hecho: `lint`, `typecheck`, `test`, `build`, y si toca interfaz, `e2e` + `screenshots` y **mirar las capturas**.

## Dónde está cada cosa

- `src/app/(app)/…` páginas con sesión · `src/app/actions.ts`, `src/app/experience-actions.ts` Server Actions
- `src/lib/auth` sesión, RBAC (`rbac.ts`) y `guard()` · `src/lib/repos` todo el SQL · `src/lib/security` firma, cifrado, filtro, límites
- `src/lib/experiences/catalog.ts` las 33 experiencias (relato, guía, raíz histórica, cuidados) y `UNIVERSE_META` (los textos de cada diosa) · `sparks.ts` chispas
- `src/components/diamond` sistema de diseño Liquid Diamond · `src/app/globals.css` tokens y clases `ld-*`
- `src/components/shell` cabecera, emblema, `SecurityNotice` (aviso de seguridad), `landing-sections.tsx` (la portada después del hero) y la portada viva: `goddess-hero.tsx` + `spark-engine.ts` (diamantes rosa en WebGL2 sobre `public/hero/diosa.*`; solo rosa, ojos de esmeralda)
- `src/lib/redside` Las 33 Redside (`catalog.ts`) y Cupido (`cupid.ts`) · `src/lib/repos/redoor.ts` acceso, propuestas y acuerdos · `src/lib/security/agreement.ts` texto del acuerdo, huella SHA-256, firmas y sello · `src/app/redoor-actions.ts`
- `src/app/(palacio)` el palacio (sin la cabecera ni la barra de la app) · `src/components/palace` puerta, llegada, chambelán, cámara y bóveda · `src/lib/redside/scenes.ts` guion de rol de cada Redside · `palace.ts` salas, chambelán y guías de rodaje · `src/lib/repos/redvault.ts` convenio, permisos de cámara y piezas · `src/lib/security/convention.ts` · `src/app/palace-actions.ts` · `src/lib/auth/portal-pass.ts` pases de segunda identificación (`portal`, `finanzas`)
- `src/lib/finance` catálogo de planes (`services.ts`), barrera contra el encuentro en persona (`inperson.ts`), reparto y liquidación (`settlement.ts`) · `src/lib/repos/finance.ts` · `src/app/finance-actions.ts` · `src/components/finance`
- `src/lib/billing` facturación y cobros: `invoice.ts` (totales, tipo de factura, huella), `issuer.ts` (quién factura: variables de entorno; `demo-issuer.ts` en demostración), `contract.ts` (contrato y mandato SEPA, firma y sello), `iban.ts`, `norma43.ts` (extracto Q43), `after-payment.ts` (avisos y borrador tras un cobro) · `src/lib/integrations/redsys.ts` firma del TPV · `src/lib/repos/invoices.ts`, `payments.ts` · `src/app/invoice-actions.ts` · `src/app/(documento)` hojas para imprimir · `src/components/billing`
- `src/lib/temples/house.ts` compromiso de la casa, logotipo e invitaciones · `src/lib/repos/house.ts` la cuenta del club y su casa · `src/app/house-actions.ts` · `src/app/(templo)` el panel del club (sin la cabecera ni la barra de la app) · `src/components/temples/house-forms.tsx`
- `src/lib/temples/commission.ts` comisión de Templo (la paga la casa) · `src/lib/repos/temple-commissions.ts` · se ve en `/templo`, se paga en `/admin/finanzas`
- `src/lib/ads` publicidad: `catalog.ts` (categorías, sitios, lo que no se admite), `select.ts` (qué anuncio sale), `market.ts` (estudio de mercado con sumas) · `src/lib/repos/ads.ts` · `src/app/ads-actions.ts` · `src/components/ads` (tarjeta, invitación de la casa, formularios) · `src/lib/billing/ladder.ts` la escalera de paquetes
- `src/lib/finance/morgan.ts` reparto y lo que dice Morgan (sin porcentajes) · `src/lib/repos/morgan.ts`, `morgan-facts.ts` · `src/lib/agents/morgan.ts` · `src/app/morgan-actions.ts` · `src/components/morgan` · `src/lib/auth/director.ts` quién es el Director General
- `src/lib/repos/fantasies.ts` · `src/app/fantasy-actions.ts` · `src/components/fantasies` el muro de fantasías y el apodo
- `src/lib/db/personas.ts` los personajes de la demostración · `public/demo` sus imágenes (creadas con IA) · `docs/DEMO_NARRATIVA.md` quién es quién
- `src/lib/studio/source.ts` el archivo del que parte una pieza de contenido (ficha, recortes, guion) · `src/components/studio/source-picker.tsx`
- `src/lib/temples` reglas y puntuación de confianza · `src/lib/repos/temples.ts`, `trust.ts`, `direction.ts` · `src/app/temple-actions.ts` · `/admin/direccion`
- `src/lib/billing/plans.ts` paquetes y precios · `src/lib/repos/billing.ts` membresías, cupo de llamas y solicitudes · `src/app/billing-actions.ts` · `docs/PAYMENTS.md` estado de los cobros
- `src/lib/billing/commissions.ts` comisiones (tope del 10 %, huella y sello) · `src/lib/repos/commissions.ts` recomendaciones y comisiones · `src/app/commission-actions.ts` · `/studio/comisiones`
- `db/migrations` SQL único para Postgres y PGlite · `src/lib/db/seed.ts` datos ficticios
- `worker/` reintentos del outbox y sondeo de medios · `n8n/workflows` flujos importables
- `eval/*.jsonl` casos de evaluación · `tests/` · `scripts/e2e.mjs`, `scripts/screenshots.mjs`

## Estilo de código

- Español en interfaz, comentarios y mensajes de error. Identificadores en inglés.
- SQL solo en `src/lib/repos`. Siempre parámetros (`$1::uuid`), nunca interpolar entrada del usuario.
- Toda mutación pasa por `guard(permiso, límite, ventana)`: sesión + permiso en servidor + límite de frecuencia.
- Todo texto que escribe una persona pasa por `safetyError()` antes de guardarse o enviarse a un modelo.
- Validación con zod en el borde. Un Server Action devuelve `ActionResult`, no lanza.
- Componentes de servidor por defecto; `"use client"` solo con estado o eventos.
- Interfaz sobria: cada bloque de información es un `Fold` (se pliega y despliega). Nada de paneles cargados.
- Rojo Ferrari con latido (`ld-ember`, `ld-heartbeat`) = coincidencia en las vistas de comparación; en la tira de mis
  elecciones, rojo que late = experiencia que aún no has elegido (decisión de la dueña, 2026-12-05). No lo uses de adorno.
- Títulos con luz (`ShineTitle`, `shineClass`): `diosa` lo de la Amante, `amado` lo del Amado (con `Polaris`), `safe` seguridad,
  `plasma` administración y la frase de las cuatro culturas. En páginas compartidas, `toneForRole(viewer.role)`.
- Rojo fuego (`shine-fuego`, tono `fuego`): solo para el nombre «El Portal Rojo». No sale de ningún rol ni se usa en otro título.
- Dentro del palacio (`.palacio`): rojo intenso y oro en el decorado (`--gold`, `pal-key`, `pal-card`, `pal-rule`), títulos de sala en rosa diamante (`shine-diamante`, tono `diamante`). El tono `diamante` no sale del palacio; el oro, solo a `ld-gold`.
- Oro fuera del palacio (`ld-gold`): solo la sección «Vender pautas» de `/admin/publicidad` (decisión del dueño, 2026-12-09). En ningún otro sitio.
- Verde encendido (`ld-info`): solo el botón de información «i», que abre un cuadro de diálogo. No hay otro verde de acción.
- Maquetación: un margen (`--gutter`), un alto de control (`--ctl`) y un ritmo (`--stack`). Antes de dar por buena una pantalla, `npm run audit:layout` sin hallazgos.
- Motores de pago (OpenAI, Higgsfield, Evolution): toda llamada pregunta antes `paidProvidersEnabled` (`src/lib/env.ts`). Con el acceso de demostración abierto no se llama a nadie aunque la clave esté puesta.
- No se promete seguridad absoluta en ningún texto («inhackeable» y parecidos): se dice lo que hace el código.
- Respeta `prefers-reduced-motion` y contraste AA. Foco visible siempre.

## Archivos prohibidos

- `.env`, `.env.*` con valores reales. Los secretos viven en Vercel, EasyPanel Secrets y n8n Credentials.
- Migraciones ya aplicadas (`db/migrations/000N_*.sql`): no se editan, se añade una nueva.
- `n8n/workflows/*.json`: se generan con `scripts/build-n8n-workflows.py`; edita el script.
- `package-lock.json` a mano.

## Líneas rojas del producto

- Sin menores, coacción ni contenido sin consentimiento. El filtro es la primera barrera, no la única.
- La plataforma no pone precio, no reserva y no negocia encuentros. El match muestra afinidad y abre conversación; lo demás lo hablan dos adultos.
- Los agentes de IA proponen; la persona aprueba y envía. Ningún agente escribe a nadie por su cuenta ni se hace pasar por una Amante.
- Nunca se piden contraseñas de redes sociales. Solo OAuth oficial.
- Los deseos de un Amado solo los ve la Amante a la que él encendió una llama, y solo los que coinciden.
- Una Amante sin `age_verified_at` no aparece para nadie más. Toda consulta nueva que liste Amantes debe respetarlo (`listed()` en `repos/social.ts`).
- El relato es para el Amado y la guía para la Amante. Lo decide el servidor (`detailFor`).
- Se paga por usar la plataforma (paquetes de `src/lib/billing/plans.ts`), nunca por un encuentro ni por una práctica. Ninguna de Las 33 Redside tiene tarifa: `intensity` y `commitment` miden exigencia.
- Comisiones: una Amante cobra hasta el 10 % de un paquete que recomendó, solo si el Amado lo confirma y el paquete se activa. Nunca hay comisión sobre un encuentro, ni la plataforma se queda parte de lo que ella cobra por los suyos.
- El Portal Rojo solo se abre con el paquete «El Portal Rojo», el más caro. Hoy los paquetes los activa administración; no hay cobro automático.
- Stripe no: su lista de negocios prohibidos incluye los servicios para adultos y los escorts. No se conecta ningún procesador sin su aceptación por escrito (`docs/PAYMENTS.md`).
- En El Portal Rojo nada vale sin acuerdo firmado por los dos, y cualquiera lo retira cuando quiere. Un acuerdo solo lo leen sus dos partes (ni administración).
- Material íntimo (La Bóveda Roja): nada se graba sin convenio firmado por la Amante y, con otra persona, sin permiso de cámara concedido antes por ella. La pieza es de ella; quien aparece en una pieza puede retirarla siempre. No se construye nada que impida a una persona retirar su imagen. Grabar no se cobra ni se paga.
- Toda página nueva del palacio usa `requirePalace()` y toda acción de dentro comprueba el pase (`hasPortalPass`).
- Planes de placer: solo contenido y servicios a distancia. No hay plan, precio, reserva ni comisión sobre un encuentro en persona; todo texto de un plan o de un pedido pasa `inPersonError()` además de `safetyError()`. La casa nunca pasa del 20 % (`MAX_PLATFORM_FEE_BPS`, y `CHECK` en la base). Dirección no publica planes por una Amante. Los gastos y el objetivo de una Amante solo los lee ella.
- Toda acción del panel de dinero de la Amante comprueba el pase (`hasPass("finanzas", …)`); toda acción de Dirección sobre dinero deja apunte en auditoría y avisa después a la persona afectada.
- Facturación y cobros: los datos fiscales y la cuenta de la sociedad van en variables de entorno, nunca en el repositorio (es público; `tests/invoicing.test.ts` lo vigila). Una factura emitida no se edita ni se borra: se rectifica. El número se da al emitir, en una sola sentencia, sin huecos. El importe de un cobro lo pone siempre el servidor. Un aviso de pago solo vale con la firma del comercio y el importe exacto. El IBAN de una persona se guarda cifrado y solo sale entero en la descarga auditada de Dirección. La app no presenta adeudos ni carga nada por su cuenta. No se enciende el TPV sin la aceptación por escrito del banco para esta actividad, y al pedirla la actividad se describe tal como es.
- Cuenta de club (rol `temple`): no es una persona de la red. `requireViewer()` y `guard()` no la dejan pasar; solo tiene `/templo` y `guardTemple()`. Un club no crea ni usa la cuenta de una Amante, **no le cobra nada ni un porcentaje de lo que gane** (no hay columna ni acción para ello, y `tests/house.test.ts` lo vigila), no ve sus mensajes, deseos, ingresos ni agenda y no escribe en su nombre. Una Amante figura en una casa solo si ella acepta la invitación, decide ella si la casa sale en su perfil y se va cuando quiere; si dice que no o se va, el club no puede volver a invitarla en 30 días. La edad la verifica Dirección, nunca el club.
- Comisión de Templo (`src/lib/temples/commission.ts`, `repos/temple-commissions.ts`): la paga AFRODITAS de su parte, nunca la Amante; hasta el 10 % de la base y nunca más que la parte de la casa en esa operación (`CHECK` en la base). Solo nace de un plan de placer liquidado o de la cuota mensual de una Amante que figuraba en la casa en ese momento; **nunca de un encuentro**. El club ve totales por mes, no el detalle de nadie, y a ella se le dice en su panel. El repositorio no escribe en liquidaciones, pedidos ni cuotas.
- Publicidad: la ve solo el Amado sin paquete (`seesAds`); nunca una cuenta de pago, una Amante, Dirección ni un club. Para elegir un anuncio solo cuentan los intereses que la persona marcó en Ajustes, la sección y el turno: **nunca** sus experiencias, Redside, llamas, mensajes, seguimientos ni suscripciones (`tests/ads.test.ts` lee el código y falla si aparecen). No hay tabla que diga quién vio o pulsó un anuncio: solo sumas por campaña y día. La empresa recibe cifras sumadas, nunca por debajo de 5 cuentas. Toda campaña la activa Dirección; siempre dice «Publicidad», quién paga y por qué se ve. No se anuncian servicios sexuales, contactos ni encuentros, ni juego, préstamos, medicamentos, tabaco o alcohol fuerte (`adTextError`).
- La escalera: la casa ofrece primero El Portal Rojo y después baja. Sus frases solo dicen lo que el paquete incluye en `plans.ts`: sin urgencia inventada, sin cuenta atrás y sin prometer encuentros.
- Morgan y el reparto: **ningún porcentaje del reparto se escribe en el repositorio** (es público): ni en código, ni en migraciones, ni en datos de ejemplo, ni en documentos; viven en `morgan_settings` y los pone el Director General (`tests/morgan.test.ts` lo vigila). Las ganancias totales y el reparto solo los recibe el Director General (`isDirector`); cada Amante, solo lo suyo; el colaborador, totales por mes sin nombres. El reparto sale de la parte de la casa y solo de ingresos de la plataforma (planes de placer, paquetes, publicidad): no toca lo que cobra una Amante y nunca nace de un encuentro. Morgan propone: no cambia precios, no mueve dinero, no escribe a nadie, no cuenta encuentros y no empuja a ninguna práctica. Las 33 experiencias y las Redside no tienen tarifa; solo su versión a distancia, si ella la ofrece como plan.
- Muro de fantasías: una fantasía solo se publica con el «sí» expreso de su autor, con su apodo (nunca el alias), tras pasar `safetyError()`, sin datos de contacto y revisada por moderación. La retira cuando quiere. Solo con sesión: nunca en la portada abierta.
- Colecciones: nada con `rating` `sexual` o `explicito` se publica en abierto (`CHECK` en la base). A quien no está suscrito el servidor no le entrega ni el texto ni la imagen. **No se genera material sexual explícito con IA** ni se rodean los filtros de un generador: ese material lo sube cada Amante, de sí misma y con la edad verificada. Toda imagen de ejemplo dice «Imagen creada con IA» y solo se sirve desde `/demo` (`demoMedia`).
- Estudio de contenido: el archivo que adjunta una Amante **no se sube** (no hay almacén de medios aprobado): solo viaja su ficha, y el texto de un guion. Ninguna pantalla promete que el generador trabaja sobre el archivo.
- Templos: la presencia en un Templo solo la escribe la propia Amante; ninguna puntuación ni panel usa el número de encuentros; un Templo no gestiona personas, turnos ni caja; la petición de ayuda no se rechaza con el filtro.
- Fuera de El Portal Rojo, siempre: sustancias (poppers incluidos), asfixia, sangre, heces, juegos de edad y cualquier escena donde el «no» no cuente (`REDSIDE_EXCLUDED`).
- Sin Supabase, Firebase, Railway, Render ni bases de datos nuevas sin aprobación expresa.
- No se despliega a producción sin autorización.

## Reglas de revisión

1. ¿Cada acción nueva comprueba el permiso en servidor y tiene test de «quien no debe, no puede»?
2. ¿Hay una consulta que devuelva datos de otra persona? Revisa los `WHERE` por `user_id`.
3. ¿El texto nuevo del catálogo pasa `screenText`? (lo comprueba `tests/experiences.test.ts`).
4. ¿Hay migración nueva en vez de una editada? ¿Funciona en PGlite y en PostgreSQL 16? (aquí hay PostgreSQL 16 local: `initdb` como usuario `postgres` en `/var/lib/postgresql/…`, y `npm run e2e` con `ALLOW_DEMO_LOGIN=true` y una sociedad de prueba en `BILLING_ISSUER_*`; ver `TESTING.md`).
5. ¿La pantalla nueva está en `scripts/screenshots.mjs` y se revisó en móvil (390 px) y escritorio?
6. ¿Se declara algo como verificado sin haberlo ejecutado? Entonces no está verificado.

## Maker y Verifier

Dos agentes, dos responsabilidades: `.claude/agents/maker.md` hace el cambio; `.claude/agents/verifier.md`
arranca la app, ejecuta tests y E2E, toma capturas y revisa logs. El Verifier no edita código de producto.
Para trabajo en paralelo, un worktree por agente.

Modelos por trabajo: planificación larga con el modelo más capaz; ediciones masivas con uno intermedio;
calificación de evals con el pequeño; casos difíciles o de respaldo con el de razonamiento alto.

## Skills del proyecto

`.claude/skills/ci-triage`, `pr-review`, `design-qa`, `deploy-check`.
