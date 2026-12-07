# Facturación, cobros, contrato y domiciliación

Quien cobra y factura es la sociedad titular de la plataforma (ARES IA SYSTEMS, S.L.). Sus datos fiscales y su
cuenta **no están en este repositorio, que es público**: viven en variables de entorno de Vercel.

## Qué hay construido

| Pieza | Dónde | Estado |
|---|---|---|
| Pagos y facturas de cada persona | `/pagos` | Funciona |
| Contrato de uso (Amado y Amante) con aceptación sellada | `/contrato`, `src/lib/billing/contract.ts` | Funciona. **Borrador: falta revisión jurídica** |
| Orden de domiciliación SEPA (mandato) con IBAN cifrado | `/pagos`, anexo en `/contrato` | Se firma y se revoca. **No se carga nada**: falta el identificador de acreedor |
| Cobro por transferencia con referencia única | `/pagos` → `/admin/facturacion` | Funciona |
| Conciliación con el extracto del banco (Cuaderno 43) | `/admin/facturacion` → «Extracto del banco» | Funciona con ficheros construidos según la norma. **Falta probarlo con un extracto real** |
| Tarjeta y Bizum por el TPV virtual (Redsys) | `/api/payments/redsys/*` | Construido y probado sin banco (`npm run tpv:check`). **Apagado**: faltan las claves del banco |
| Facturas: borrador, emisión, rectificativa, IVA por trimestre | `/admin/facturacion`, `/facturas/[id]` | Funciona |

## Variables de entorno

| Variable | Para qué | Ejemplo de forma |
|---|---|---|
| `BILLING_ISSUER_NAME` | Razón social | `NOMBRE, S.L.` |
| `BILLING_ISSUER_NIF` | NIF de la sociedad | `B00000000` |
| `BILLING_ISSUER_ADDRESS` | Domicilio: calle, código postal y ciudad separados por `\|` | `Calle 1 \| 00000 \| Ciudad` |
| `BILLING_ISSUER_REGISTRY` | Datos registrales (contrato y factura) | `Registro Mercantil de …, hoja …` |
| `BILLING_ISSUER_REPRESENTATIVE` | Quién firma por la sociedad | `Nombre, administrador único` |
| `BILLING_ISSUER_EMAIL` | Contacto de facturación (opcional) | |
| `BILLING_ISSUER_IBAN` | Cuenta donde se reciben las transferencias | |
| `SEPA_CREDITOR_ID` | Identificador de acreedor SEPA. Lo asigna el banco | `ES00000B00000000` |
| `REDSYS_MERCHANT_CODE`, `REDSYS_TERMINAL`, `REDSYS_SECRET_KEY` | Las tres claves del TPV virtual. Las da el banco | |
| `REDSYS_ENV` | `test` (por defecto) o `live` | |
| `REDSYS_BIZUM` | `true` cuando el banco active Bizum en el TPV | |

Sin los tres primeros no se emite ninguna factura. Sin `BILLING_ISSUER_IBAN` nadie ve a qué cuenta pagar.
En demostración (sin `DATABASE_URL`) todo esto se ignora: la app usa una sociedad inventada y una cuenta que no existe.

## Cómo cobra hoy la casa: transferencia con referencia

1. Alguien debe algo: ha pedido un paquete en Membresías, o una Amante le ha aceptado un plan de placer.
2. En `/pagos` pulsa «Pagar por transferencia». El servidor abre un cobro con el **importe total con IVA** y una
   **referencia de 12 caracteres** (`AAMM` + 8 letras y cifras). El importe nunca viene del navegador.
3. La persona hace la transferencia desde su banco con esa referencia en el concepto.
4. Dirección, en `/admin/facturacion`, da el cobro por recibido de una de dos formas:
   - **Extracto del banco:** descarga el Cuaderno 43 de la banca en línea y lo sube. Se casa solo lo que lleva una
     referencia abierta en el concepto **y** el importe exacto. Lo que tenga la referencia y otro importe se lista
     para revisarlo a mano. El fichero no se guarda.
   - **A mano:** «Marcar como cobrado», con la referencia del movimiento.
5. Al cobrarse: el paquete se activa 30 días o el pedido pasa a «cobrado»; quien pagó y la Amante reciben un aviso;
   queda apunte en la auditoría; y se prepara el **borrador de la factura**.

Las tres entradas de dinero (a mano, extracto, TPV) pasan por `settlePayment()`, que aplica el efecto una sola vez
aunque lleguen dos avisos a la vez. Si el pedido se canceló mientras llegaba el dinero, el cobro queda apuntado y
Dirección ve que hay que devolverlo.

## Facturas

- Un **borrador** no tiene número. Al **emitirse** recibe el siguiente de su serie y año (`A-2026-000001`) en la misma
  sentencia SQL que lo marca como emitido: si no se emite, el contador no avanza. No quedan huecos.
- Una factura emitida **no se edita ni se borra**. Se corrige con una **rectificativa** (serie `R`), en negativo, que
  cita a la original. Una sola por factura.
- Hasta **400 € con IVA** puede ser **simplificada**, sin datos del destinatario. Por encima, o si la persona quiere
  factura completa, hacen falta su nombre, NIF y domicilio (los da en `/pagos`). Sin ellos no se emite.
- Cada factura guarda una **huella SHA-256 encadenada** con la anterior de su serie. Si alguien toca el registro
  fuera de la aplicación, la pantalla lo dice.
- Los datos del emisor y del destinatario se **copian** en la factura al emitirla.
- Cada persona ve solo sus facturas emitidas. Dirección las ve todas, con el IVA repercutido por trimestre.

**Lo que esto no es:** un sistema VERI\*FACTU certificado. No envía registros a la Agencia Tributaria ni pone el
código QR. La fecha en que será obligatorio para la sociedad hay que confirmarla con la gestoría; cuando toque, o
se certifica este registro o se factura con un programa que ya lo esté.

**Pendiente de la gestoría:** quién factura los planes de placer (hoy el borrador lo emite la casa al Amado por el
total) y con qué IVA; el IVA de clientes de otros países de la UE; y si el objeto social y el epígrafe de la
sociedad cubren esta actividad.

## Contrato y domiciliación

- El contrato tiene dos versiones (Amado y Amante). Se acepta en `/pagos` con dos casillas. Queda guardada la huella
  SHA-256 del texto exacto, la fecha, una firma y un sello HMAC del servidor. Es una firma electrónica simple.
- La orden de domiciliación es su anexo: no se firma sin contrato. Lleva el texto habitual del adeudo directo SEPA
  básico, con el derecho a devolución en ocho semanas. Se revoca cuando se quiera.
- El **IBAN se guarda cifrado** (AES-256-GCM, `TOKEN_ENCRYPTION_KEY`). En pantalla solo salen las cuatro últimas
  cifras. Entero solo sale en la descarga CSV de Dirección para preparar la remesa, y cada descarga queda en la auditoría.
- La app **no presenta adeudos**: no genera el fichero de la remesa ni carga nada. Eso se hará en la banca en línea
  cuando el banco dé el identificador de acreedor.

## Qué hay contratado con el banco y qué falta

Hoy la sociedad tiene con CaixaBank una **cuenta corriente de empresa** y la **banca en línea**. Con eso se
reciben transferencias. No hay TPV virtual, ni Bizum para empresas, ni emisión de adeudos, ni API.

| Lo que se busca | Qué hay que contratar | Qué da el banco | Dónde se pone |
|---|---|---|---|
| Casar transferencias sin teclear | Extracto en fichero **Cuaderno 43 (Q43)** en la banca en línea | El fichero descargable | Se sube en `/admin/facturacion` |
| Domiciliar cuotas | **Emisión de adeudos directos SEPA (Core)** | El **identificador de acreedor** | `SEPA_CREDITOR_ID` |
| Tarjeta y Bizum | **TPV virtual (comercio electrónico)** con **Bizum** como medio de pago | Código de comercio, terminal y clave | `REDSYS_*` |

### API o MCP de CaixaBank

- **No hay MCP** de CaixaBank.
- CaixaBank tiene un portal de API de banca abierta (PSD2). Está pensado para **entidades con licencia** de servicios
  de pago, no para que una empresa lea su propia cuenta. No sirve aquí sin pasar por un proveedor con licencia.
- **Bizum para empresas no tiene API propia**: es un medio de pago dentro del TPV virtual del banco (Redsys).
  En la petición a Redsys se pide con `DS_MERCHANT_PAYMETHODS = "z"`. Está implementado así.

### Riesgo que hay que resolver por escrito

Las condiciones de Bizum y las políticas de admisión de los bancos suelen excluir los comercios de **contenido
sexual explícito**. El banco puede negar el TPV o cerrarlo después. Por eso:

1. Al pedirlo se describe la actividad **tal como es**. No se disfraza.
2. Se pide la **aceptación por escrito** antes de poner las claves.
3. Si el banco dice que no, se sigue con transferencia y domiciliación, y se pregunta a un procesador que trabaje
   con el sector adulto (`docs/PAYMENTS.md`). Stripe sigue descartado.

### Cómo pedirlo

A la persona gestora de empresas de la oficina, por escrito (correo o el muro de la banca en línea):

> Somos [razón social], NIF [NIF], clientes con cuenta corriente de empresa en su oficina. Explotamos una
> plataforma en línea de red social para personas adultas. Los ingresos son cuotas mensuales de suscripción y la
> venta de contenido digital para adultos creado por usuarias mayores de edad verificadas. La plataforma no
> intermedia, no reserva y no cobra encuentros entre personas.
>
> Queremos contratar:
> 1. Extracto de la cuenta en fichero Cuaderno 43 (Q43), descargable desde la banca en línea.
> 2. Emisión de adeudos directos SEPA (esquema básico), con nuestro identificador de acreedor.
> 3. TPV virtual de comercio electrónico con integración por redirección, con Bizum como medio de pago.
>
> Antes de contratar el punto 3, les pedimos que confirmen por escrito que su política de admisión acepta esta
> actividad, tanto para tarjeta como para Bizum. Indíquennos también las tarifas de cada servicio y la
> documentación que necesitan.

## Cómo se comprueba

```bash
npm test                # tests/invoicing.test.ts: numeración, huella, rectificativas, cobros, contrato, mandato, Redsys, Q43
```

```bash
npm run e2e             # el recorrido: contrato → orden → transferencia → extracto → borrador → factura → rectificativa
```

```bash
npm run tpv:check       # el TPV entero sin banco, en modo real, con la clave pública de pruebas de Redsys
```

La firma de Redsys está contrastada con la librería `redsys-easy` (15 casos de 15) y con dos vectores fijos en
`eval/facturacion.jsonl`.

## El día que el banco dé las claves del TPV

1. Pon `REDSYS_MERCHANT_CODE`, `REDSYS_TERMINAL` y `REDSYS_SECRET_KEY` en Vercel, con `REDSYS_ENV=test`.
2. Publica. En `/admin/facturacion` → «Estado», «Tarjeta» pasa a activo.
3. Haz un pago de prueba con las tarjetas de prueba del banco. Comprueba que el cobro se cierra solo.
4. Cuando el banco confirme Bizum, pon `REDSYS_BIZUM=true`.
5. Pide el paso a real, cambia la clave por la de producción y pon `REDSYS_ENV=live`.

La URL de aviso que hay que dar al banco si la pide: `APP_URL` + `/api/payments/redsys/notify`.
