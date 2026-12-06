# Cobros · estado y decisión pendiente

**Hoy (2026-12-06):** los paquetes y sus precios están en la app (`/membresias`), pero el cobro automático
no está conectado. Quien quiere un paquete lo pide; la casa confirma el pago por su cuenta y lo activa 30 días
desde `/admin`. El dinero no pasa por la app.

## Paquetes

| Paquete | Para | Precio al mes | Llamas al mes | Abre El Portal Rojo |
|---|---|---|---|---|
| Oro | Amado | 99 € | 5 | no |
| Ultra | Amado | 249 € | 15 | no |
| Macho Alfa | Amado | 590 € | sin límite | no |
| El Portal Rojo | Amado | 1.490 € | sin límite | sí (es el único) |
| Diosa Gestión | Amante | 190 € | — | — |

Fuente única: `src/lib/billing/plans.ts`. Falta que la dueña confirme si estos importes llevan el IVA incluido:
un precio enseñado a un consumidor en España tiene que ser el precio final.

Lo que la app ya hace cumplir: el cupo mensual de llamas, que sin paquete no se enciende ninguna, y que
El Portal Rojo solo se abre con su paquete. Lo demás de cada lista («tu llama aparece la primera», «perfiles
nuevos antes que nadie», memoria, chispas y Reservado por paquete) está descrito pero **todavía no limitado por paquete**.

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

Mientras tanto, lo que sí llega directo a CaixaBank sin intermediarios: **transferencia bancaria** con el alias
del Amado como concepto, y activación manual. Es lo que hay montado.

## Cómo se enchufa cuando haya procesador

Todo el estado vive en `memberships` (migración `0006`). Un procesador solo tiene que hacer dos cosas:

1. **Enlace de pago** por paquete y cuenta: en `/membresias`, el botón «Pedir» pasa a llevar al formulario del procesador.
2. **Aviso firmado** a una ruta nueva (`/api/billing/<procesador>`), verificado como los de n8n (`src/lib/security/hmac.ts`),
   que llame a `setMembership(userId, plan, días, "<procesador>", referencia)` en cada cobro y a `cancelMembership(userId)`
   en baja o impago. Con eso El Portal Rojo y el cupo de llamas se actualizan solos.

Las claves del procesador irán en Vercel, nunca en el repositorio.
