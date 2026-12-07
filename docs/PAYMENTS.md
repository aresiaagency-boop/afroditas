# Cobros · estado y decisión pendiente

**Hoy (2026-12-07):** se cobra por **transferencia bancaria con referencia única**, y Dirección casa los cobros con
el extracto del banco o a mano. Tarjeta y Bizum (TPV virtual de Redsys) y la domiciliación SEPA están construidos
pero **apagados** hasta que el banco dé las claves y el identificador de acreedor. No hay ningún cargo automático.
El detalle, las variables y lo que hay que pedir al banco: `docs/FACTURACION_Y_COBROS.md`.

## Paquetes

| Paquete | Para | Al mes, sin IVA | Con IVA (21 %) | Llamas al mes | Abre El Portal Rojo |
|---|---|---|---|---|---|
| Oro | Amado | 99 € | 119,79 € | 5 | no |
| Ultra | Amado | 249 € | 301,29 € | 15 | no |
| Macho Alfa | Amado | 590 € | 713,90 € | sin límite | no |
| El Portal Rojo | Amado | 1.490 € | 1.802,90 € | sin límite | sí (es el único) |
| Diosa Gestión | Amante | 190 € | 229,90 € | — | — |

Fuente única: `src/lib/billing/plans.ts`. **Todos los precios son más IVA** (dueña, 2026-12-07). En pantalla va la base
«+ IVA» y, debajo, el total con el impuesto, porque a un consumidor en España hay que enseñarle el precio final.
Las comisiones se calculan sobre la base sin IVA. Si se vende a consumidores de otro país de la UE, el IVA es el de su país.

Lo que la app ya hace cumplir: el cupo mensual de llamas, que sin paquete no se enciende ninguna, y que
El Portal Rojo solo se abre con su paquete. Lo demás de cada lista («tu llama aparece la primera», «perfiles
nuevos antes que nadie», memoria, chispas y Reservado por paquete) está descrito pero **todavía no limitado por paquete**.

## Comisiones de las Amantes

Una Amante cobra **hasta el 10 %** de un paquete que ella recomendó y el Amado contrató. Es una comisión por un
producto de AFRODITAS; nunca por un encuentro. Fuente: `src/lib/billing/commissions.ts` (tope en `MAX_COMMISSION_BPS`
y en la base de datos, `rate_bps <= 1000`).

Cadena de comprobación:

1. **Ella recomienda** (`/studio/comisiones`): solo a un Amado con el que ya tiene match, y un paquete que él no tenga.
2. **Él confirma** (`/membresias`): «sí, fue ella». Sin eso no hay comisión. Confirmar una cierra las demás del mismo paquete.
3. **El paquete se activa** (`setMembership`). Cliente nuevo: 10 % del precio. Subida de paquete: 10 % de la diferencia.
   Renovar o bajar: nada.
4. **Nace la comisión** con huella SHA-256 de sus datos (quién, a quién, paquete, base, porcentaje, importe, momento)
   y sello HMAC del servidor. Espera 14 días; si el paquete se cancela antes, se anula.
5. **La casa la paga** desde `/admin` apuntando la referencia de la transferencia. No se puede pagar antes de plazo,
   dos veces, ni si el registro ya no coincide con su huella.

Pendiente fuera del código: cómo factura cada Amante esa comisión (es un ingreso suyo) y la retención que corresponda.
Hay que verlo con una gestoría antes de pagar la primera.

## Por qué no Stripe

La lista oficial de negocios prohibidos de Stripe incluye los servicios para adultos y nombra a los escorts
(<https://stripe.com/legal/restricted-businesses>). No depende de que la actividad sea legal en España. Cobrar ahí
acaba, normalmente, con la cuenta cerrada y el dinero retenido. La dueña pidió no eludir los controles de los
proveedores; no se conecta.

## Qué procesador

Nadie lo garantiza de antemano: lo decide el departamento de riesgo de cada procesador al ver el negocio.
Lo que sí se puede hacer es pedirlo por escrito a los que trabajan con el sector adulto y operan en la UE.

Candidatos a preguntar (ninguno está confirmado para este tipo de plataforma; las fuentes públicas son
comparativas de terceros, no sus condiciones):

- **Verotel** (Países Bajos), **Segpay Europe** (Irlanda), **CCBill** (entidad europea), **Epoch**: especialistas
  en suscripciones de sitios para adultos. Hay que confirmar si aceptan una plataforma de contacto con acompañantes.
- Intermediarios de «alto riesgo» que anuncian directorios de acompañantes (por ejemplo los que aparecen al buscar
  «escort merchant account»): son páginas comerciales; exigir contrato, entidad adquirente y condiciones por escrito.

Preguntas que hay que hacerles, por escrito:

1. ¿Aceptan una red social de pago para adultos donde acompañantes independientes tienen perfil y los clientes
   pagan una cuota mensual por usar la plataforma? La plataforma no cobra ni intermedia los encuentros.
2. ¿Cobro recurrente mensual con tarjeta, con API y avisos (webhooks) de alta, renovación, impago y baja?
3. ¿Liquidación por transferencia SEPA a una cuenta española (IBAN de CaixaBank, a nombre de ARES IA SYSTEMS)?
   ¿Cada cuánto y con qué mínimo?
4. Comisión, cuota de alta, reserva retenida (porcentaje y meses) y coste por devolución.
5. Requisitos de la web: textos legales, verificación de edad, política de contenidos, registros que piden.

Mientras tanto, lo que sí llega directo a la cuenta de la sociedad sin intermediarios: **transferencia bancaria**
con la referencia que da la app en `/pagos`, y conciliación por extracto. Es lo que hay montado. El TPV virtual del
propio banco (tarjeta y Bizum) es la primera opción a pedir, con su aceptación por escrito para esta actividad.

## Cómo se enchufa cuando haya procesador

Todo el estado vive en `memberships` (migración `0006`). Un procesador solo tiene que hacer dos cosas:

1. **Ida al pago:** una ruta que firme la petición con el importe del cobro guardado en `payments` (como
   `/api/payments/redsys/start`).
2. **Aviso firmado** a una ruta propia (como `/api/payments/redsys/notify`) que compruebe la firma y el importe y llame a
   `settlePayment(código, "tpv", …)`. Esa función activa el paquete o confirma el pedido una sola vez, y después
   `afterSettled()` avisa y prepara el borrador de la factura. Con eso El Portal Rojo y el cupo de llamas se actualizan solos.

Las claves del procesador irán en Vercel, nunca en el repositorio.

## Planes de placer (2026-12-07)

Contenido y servicios **a distancia** que ofrece cada Amante (`src/lib/finance/services.ts`): pieza a medida, sesión de
fotos, audio, carta, rol por mensajes, diario de la semana, guion de fantasía y bóveda abierta. Nunca un encuentro en
persona: los textos pasan `inPersonError()` y las tablas no tienen lugar, hora ni agenda.

| Paso | Quién | Qué pasa |
|---|---|---|
| Publica | Amante, en Tus Finanzas | Elige un tipo del catálogo y pone su precio (5 € a 5.000 €, sin IVA) |
| Pide | Amado con match | Queda congelado el precio, el 20 % de la casa y el IVA |
| Acepta | Amante | — |
| Paga | Amado, en `/pagos` | Transferencia con su referencia. Dirección la casa con el extracto o la confirma a mano (`/admin/facturacion` o `/admin/finanzas`) |
| Entrega | Amante | Por el chat o por Reservado |
| Confirma | Amado | O pasan 7 días sin respuesta |
| Liquida | Sistema | 80 % para ella, 20 % para la casa; huella SHA-256 y sello; 14 días de espera |
| Paga | Dirección, a mano | Marca la liquidación como pagada con su referencia |

El precio lo pone ella y es **más IVA**. El reparto se hace sobre el precio sin IVA. Al cobrarse, la app prepara el
borrador de una factura de la casa al Amado por el total; emitirla es decisión de Dirección. Quién debe facturar a
quién (ella al Amado, o la casa al Amado y ella a la casa) y qué IVA aplica **sigue siendo cosa de la gestoría**.

Para cualquier procesador, esto es una plataforma de contenido para adultos hecha por creadoras: aplican las reglas
de las marcas de tarjeta (consentimiento y edad de quien aparece, revisión y retirada). Sigue sin conectarse ninguno.

## Comisión de Templo (2026-12-07)

Un club con cuenta propia cobra de AFRODITAS el **10 % del precio sin IVA** de los planes de placer que venden en la
plataforma las Amantes de su casa, y el 10 % de su cuota mensual. Sale de la parte de la casa: en un plan de 120 €,
ella sigue cobrando 96 €, el club 12 € y a la casa le quedan 12 €. Nunca hay comisión sobre un encuentro.

Se apunta sola al abrir `/templo` o `/admin/finanzas`, se puede pagar pasados 14 días y la paga Dirección a mano, por
transferencia, contra la factura del club. El club ve totales por mes; el detalle es de Dirección.

