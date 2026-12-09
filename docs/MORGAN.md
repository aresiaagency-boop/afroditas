# Morgan: el financiero de la casa

Morgan es el agente financiero de la sección Finanzas. Hace tres cosas: le dice a cada Amante cómo va y qué puede
ganar, reparte una parte del beneficio neto de la casa, y le dice a Dirección qué empujar y qué rotar.

**En este documento no hay ningún porcentaje del reparto, a propósito.** El repositorio es público. Los
porcentajes los escribe el Director General en su panel y viven en la base de datos (`morgan_settings`).

## Quién ve qué

| Quién | Dónde | Qué ve |
|---|---|---|
| Amante | `/studio/finanzas` (con su pase) | Su parte de la semana, lo que aún puede ofrecer, lo que el reparto le ha apuntado a ella, y puede preguntar a Morgan |
| Colaborador (cuenta de Templo) | `/templo` | Totales de su grupo por mes. Ni nombres ni operaciones |
| Director General | `/admin/finanzas` | Todo: ingresos, neto, reserva, reparto, a quién se le debe, y los porcentajes |
| Otra cuenta de administración | `/admin/finanzas` | Un aviso: «Reservado al Director General» |

El Director General es la cuenta de administración cuyo correo está en `DIRECTOR_EMAILS` (variable de Vercel).
Sin esa variable no lo es nadie, salvo en la demostración, donde lo es la cuenta de administración de ejemplo.

Toda acción deja apunte en `audit_log`: preguntar a Morgan, guardar el reparto (sin copiar las cifras), encenderlo,
apagarlo y cada pago.

## El reparto

1. **Ingreso de la casa, sin IVA.** Solo tres fuentes: la parte de la casa en los planes de placer liquidados
   (contenido y servicios a distancia), los paquetes cobrados y la publicidad acordada.
2. **Menos costes** directos y de cobro (un porcentaje estimado que fija Dirección) = **beneficio neto**.
3. **Reserva del Director General**, sobre el neto.
4. **El resto** se reparte: a la Amante por su gestión (un porcentaje si llegó sola, otro si llegó por un
   colaborador), a su colaborador, al socio y a la sociedad. Lo que no tenga dueño se queda en la sociedad.

Qué es «gestión de una Amante»: un plan de placer suyo que se liquida, o un paquete que ella recomendó y el Amado
confirmó. La publicidad y los paquetes sin recomendación no son de nadie: no generan parte para ninguna Amante.

Reglas que el código hace cumplir:

- Sale siempre de la parte de la casa. Lo que la Amante cobra por sus planes no se toca (`tests/morgan.test.ts` lo
  compara antes y después).
- Nunca de un encuentro: no hay fuente para ello.
- Apagado no apunta nada. Encendido, solo lo posterior a su fecha. Al apagarlo, lo ya apuntado se respeta.
- La base de datos no admite porcentajes que sumen más del 100 % ni una parte mayor que el ingreso.
- **Desde que Morgan reparte, las dos comisiones antiguas dejan de generarse** (la de recomendar un paquete y la
  de Templo). Lo anterior a esa fecha se respeta y se paga como estaba (decisión del dueño, 2026-12-09).

Colaboradores, hoy: solo las cuentas de Templo, con las Amantes que han aceptado figurar en su casa. No existen
todavía cuentas de colaborador para comerciales u otras personas.

## Lo que Morgan dice

- **A la Amante** (`amanteBrief`): objetivo de la semana (el del mes repartido), su producto más pedido, lo que aún
  no ofrece con lo que le dejaría cada pedido, y lo que el reparto le ha apuntado. Con cifras suyas. No promete,
  no mete prisa, no cuenta encuentros y no la empuja a ninguna práctica.
- **Cuando pregunta** (`askMorgan`): con el acceso de demostración abierto contesta la simulación, rotulada. Con la
  plataforma en real y la clave de OpenAI puesta, contesta el modelo: solo recibe las cifras de ella.
- **A Dirección** (`directionAdvice`): qué se compra más, qué juntar en lotes y qué experiencias o Redside casi
  nadie elige (candidatas a rotar). Con sumas, sin nombres. Es un cálculo con reglas fijas.

Morgan propone. No cambia precios, no mueve dinero y no escribe a nadie.

## Lista de precios (`/precios`)

Con sesión. Paquetes y planes de placer con IVA. Las 33 experiencias y Las 33 Redside **no tienen tarifa**: lo que
puede tener precio es su versión a distancia, si una Amante la ofrece como plan. No enseña márgenes ni repartos.

## Cómo cobra cada participante

| Quién | Cómo | Qué falta cerrar |
|---|---|---|
| Amante | Liquidación de cada plan y su parte del reparto, por transferencia | Alta de autónoma y factura a la sociedad (o autofactura con acuerdo escrito); IVA; retención |
| Colaborador | Su parte, por transferencia contra factura a la sociedad | IVA y retención; y con el abogado, que esto no choca con el art. 187 CP |
| Anunciante | Paga a la sociedad por transferencia y recibe factura | Hoy la factura se emite fuera de la app |
| Director General, socio, sociedad | Lo calcula Morgan; no se paga desde la app | Si es dividendo, nómina o factura lo decide la gestoría |

La plataforma está obligada a informar a Hacienda de lo que cobran quienes venden en ella (DAC7). Nada de esta
tabla es asesoramiento: es la lista de lo que hay que llevar a la gestoría.

## El muro de fantasías (`/fantasias`)

- Lo escribe el Amado, con su **apodo** (distinto de su alias; se pone en Ajustes o en el propio muro).
- Solo vale con su «sí» expreso a publicarlo (queda la fecha). Pasa el filtro de la casa, no admite datos de
  contacto y **lo revisa moderación** antes de salir.
- Lo retira su autor cuando quiere, y desaparece en el acto.
- Solo con sesión. La portada abierta no enseña ninguna fantasía.
- Cada texto aparece como un diamante líquido con plasma, con una animación de nacimiento que se apaga con
  `prefers-reduced-motion`. **No está integrado en la animación WebGL de la diosa de la portada.**

## Lo que no se ha hecho

- Precio por experiencia o por Redside en persona, y comisión de un tercero sobre servicios sexuales: no se
  construyen (intermediación; art. 187 CP).
- Cuentas de colaborador que no sean un Templo.
- Rotación automática del catálogo: Morgan señala candidatas; cambiar `catalog.ts` sigue siendo una decisión de Dirección.
- Morgan con modelo real: escrito pero no probado contra OpenAI (la web está en demostración).
