# Seguridad

## Principios

1. **Solo adultos, solo consentimiento.** Tolerancia cero con menores, coacción y contenido sin consentimiento.
2. **El servidor decide.** Ningún permiso se confía al cliente; el rol se lee de la base de datos en cada petición.
3. **Mínimo dato.** Se guarda lo necesario; los eventos llevan identificadores, no contenido.
4. **La IA propone, la persona decide.** Ningún agente envía mensajes, publica ni negocia por nadie.
5. **Secretos fuera del repositorio.** Vercel Environment Variables, EasyPanel Secrets, n8n Credentials.

## Controles implementados

| Riesgo | Control | Dónde | Test |
|---|---|---|---|
| Acceso sin sesión o con rol equivocado | `guard(permiso)` en cada acción; redirecciones en `layout` | `src/lib/auth` | `security.test.ts`, E2E |
| Leer datos de otra persona | Todas las consultas filtran por participante o propietario | `src/lib/repos` | `data.test.ts`, `experiences.test.ts` |
| Ver los deseos de un Amado sin su elección | `flamesForAmante` solo devuelve quien encendió la llama y solo lo compartido | `repos/experiences.ts` | `experiences.test.ts` |
| Ver piezas del reservado sin permiso o caducado | `vaultVisibleTo` exige permiso vigente y que no haya bloqueo | `repos/experiences.ts` | `experiences.test.ts`, E2E |
| Dar permiso sobre piezas ajenas o a quien no es match | `grantVault` une propietaria + match en la misma consulta | `repos/experiences.ts` | `experiences.test.ts` |
| Leer la nota privada del otro | `listEncounters` devuelve solo la columna del lector | `repos/experiences.ts` | `experiences.test.ts` |
| Amante sin edad verificada expuesta al público | Invisible para terceros en feed, Explorar, afinidades, perfil y llamas hasta que administración la verifica | `repos/social.ts` (`listed`), `repos/experiences.ts` | `experiences.test.ts` |
| Recibir la guía siendo Amado (o el relato siendo Amante) | `detailFor(rol)` en servidor | `experiences/catalog.ts` | `experiences.test.ts`, E2E |
| Contenido prohibido | `screenText` antes de guardar, publicar o enviar a un modelo | `security/safety.ts` | `eval/safety.jsonl` |
| Abuso y fuerza bruta | Límite por usuario y acción (Redis o memoria) | `security/ratelimit.ts` | `security.test.ts` |
| Webhooks falsos o repetidos | JWT con huella del cuerpo + HMAC, ventana corta, idempotencia | `security/webhook-jwt.ts`, `hmac.ts` | `security.test.ts`, n8n local |
| Robo de tokens de redes | AES-256-GCM en reposo | `security/crypto.ts` | `security.test.ts` |
| CSRF y secuestro de sesión | Cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción; Server Actions y login de demostración con comprobación de origen | `auth/session.ts` | E2E |
| Clickjacking, sniffing | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, HSTS, etiqueta RTA | `next.config.ts` | E2E |
| Inyección SQL | Solo consultas parametrizadas | `src/lib/repos` | revisión |
| Paginación manipulada | Cursor opaco validado (fecha + UUID); uno inválido se ignora y la visibilidad se comprueba en cada página | `security/cursor.ts` | `data.test.ts` |

## Datos íntimos

Las elecciones entre las 33 experiencias son datos relativos a la vida sexual (RGPD, art. 9). Por eso:

- Se guardan solo con consentimiento explícito y separado (`consents.kind = 'intimate_preferences'`), pedido en `/bienvenida`.
- Los deseos de un Amado no aparecen en su perfil ni en búsquedas. Solo viajan a la Amante que él eligió, recortados a la intersección.
- Lo que ofrece una Amante es público dentro de la plataforma, como su carta.
- No salen en eventos, registros ni llamadas a proveedores de IA. Las chispas se calculan sin modelo.
- Se borran al desmarcarlas o al eliminar la cuenta (`ON DELETE CASCADE`).

Pendiente: retirada del consentimiento desde Ajustes con borrado en un paso, y exportación que incluya estas tablas.

## Lo que la plataforma no hace

- No fija precios, no cobra encuentros, no reserva ni confirma citas entre Amantes y Amados.
- No envía mensajes automáticos entre personas ni comunicaciones masivas.
- No genera ni aloja imágenes de personas reales sin su permiso; las piezas del reservado exigen declarar derechos de imagen.
- No recoge contraseñas de terceros.

## Limitaciones conocidas

- **Verificación de edad e identidad de las Amantes:** la barrera técnica existe (nadie ve a una Amante sin verificar), pero la verificación es un acto manual de administración, que declara haber comprobado la documentación fuera de la app. Antes de abrir al público hace falta un proveedor de verificación documental y prueba de vida. La marca «Verificada» del seed es ficticia.
- **Filtro de texto:** es una lista de patrones, primera barrera. No sustituye a la moderación humana ni detecta imágenes.
- **Medios:** no hay almacenamiento real todavía; cuando lo haya, URLs firmadas de corta duración, sin listados públicos, y análisis de contenido antes de publicar.
- **Capturas de pantalla:** ningún permiso temporal impide que quien ve una pieza la capture. La interfaz no promete lo contrario.
- **Sin auditoría externa.** No se ha hecho prueba de penetración.

## Antes de lanzar: revisión legal

El marco cambia por país y a veces por ciudad: publicidad de servicios sexuales, responsabilidad de
la plataforma sobre contenidos, verificación de edad para contenido adulto, protección de datos de
categoría especial, obligaciones fiscales de las Amantes. Este repositorio no es asesoramiento
jurídico. Hace falta una revisión con abogado en cada país donde se opere, y condiciones de uso,
política de privacidad y canal de denuncias redactados para ese marco.

## Respuesta a incidentes

1. Argos o una persona abre un caso (`reports`); se emite `MODERATION_CASE_CREATED` o `SECURITY_ALERT`.
2. Administración retira o desestima desde `/admin`; todo queda en `audit_log`.
3. Indicios de menores o trata: retirada inmediata, conservación de evidencias y denuncia a la autoridad competente. No se avisa a la cuenta denunciada.
4. Fuga de secretos: rotar en Vercel, EasyPanel y n8n; `AUTH_SECRET` nuevo invalida todas las sesiones.

## Informar de una vulnerabilidad

Por privado a la administración del proyecto. No abras un issue público con detalles explotables.

## Templos de Placer: espacios afiliados

- **Qué es y qué no.** Un Templo es un local afiliado que pone el sitio, la hostelería y la seguridad. No dirige a nadie. No existen, ni en el esquema ni en el código, turnos, asignaciones, cuenta de servicios, caja, cuotas o multas, ni ninguna columna que una un encuentro con un Templo. Lo comprueba `tests/temples.test.ts` («lo que NO se construye, fijado»).
- **Presencia.** «Estoy en…» lo anuncia y lo quita la propia Amante (`announcePresence`, `removePresence`): son las dos únicas escrituras de `temple_presence` en la app, y la acción las llama con la cuenta de la sesión. Ni administración ni el Templo tienen permiso (`temple.presence` es solo de `professional`). Como mucho 60 días y sin solaparse.
- **Quién ve la red.** Amantes, administración y Amados con paquete vigente de rango Ultra o superior. A los demás, los repositorios les devuelven una lista vacía y la ficha no existe. Solo salen Templos afiliados y, en la presencia, Amantes con edad verificada, activas y sin bloqueo con quien mira.
- **Código de afiliación.** Texto canónico (`buildAffiliation`) con ocho cláusulas; al afiliar se guardan versión, quién lo aceptó, cuándo y su huella SHA-256 junto al Templo. La ficha recalcula la huella. Es constancia de lo aceptado, no prueba de que se cumpla. Afiliar es un acto humano de Dirección, que declara haber comprobado titular y licencia fuera de la app.
- **Código de recepción.** Se guarda en claro para que Dirección pueda dictarlo; solo sale en `/admin/templos`. Un código fijo se puede pasar de boca en boca: por eso hay un sello por Templo y día, ocho intentos cada diez minutos por cuenta y un botón para cambiarlo.
- **Ayuda confidencial.** Solo la escribe una Amante y solo la lee administración. A ella no se le devuelve historial ni se le crea aviso. El texto **no se rechaza** con el filtro de seguridad (quien pide ayuda usa las palabras que el filtro corta): lo que el filtro detecta marca la petición como urgente. El evento hacia n8n no lleva ni la cuenta ni el texto. Una petición sin atender no cambia nada a la vista; solo las atendidas restan puntos al Templo. Pendiente: no hay todavía forma de que moderación le conteste dentro de la app.
- **Conformidad y puntuación.** Cada parte de un encuentro de la Memoria confirma una vez; nadie lee la respuesta del otro. La puntuación de confianza se calcula al leer con proporciones (`src/lib/temples/trust.ts`): ninguna entrada es una cuenta de encuentros. La media de reseñas de un Templo y la conformidad de una ciudad no se enseñan con menos de tres respuestas.
- **Dirección.** `/admin/direccion` solo recibe agregados (`getDirection`): por semana, paquete, ciudad o Templo. Ninguna fila por persona.
- **Pendiente de abogado.** Admitir locales cambia la naturaleza de la plataforma (art. 187 CP; la tercería locativa se ha propuesto dos veces). No se afilia ningún Templo real sin revisión penal y laboral.

## El Portal Rojo: prácticas de alta intensidad y acuerdo firmado

- **Acceso.** Consentimiento propio (`consents.kind = 'redoor'`), aparte del de las 33 experiencias: son datos de la vida sexual (RGPD, art. 9). Un Amado necesita además ULTRAVIP (`users.ultravip_until`, lo concede administración); una Amante, edad verificada. Salir de El Portal Rojo retira el consentimiento, borra las elecciones y cierra las propuestas abiertas.
- **Privacidad.** Dos personas solo se ven en El Portal Rojo si ya tienen match, y cada una ve de la otra únicamente las prácticas que coinciden. Un acuerdo lo leen solo sus dos partes: para cualquier otra cuenta, administración incluida, la página responde 404.
- **Sin insistencia.** Una sola propuesta abierta por pareja y cinco propuestas al día por Amado. La Amante puede decir que no sin dar motivo.
- **Acuerdo.** Texto canónico (`buildAgreement`), huella SHA-256 del texto, firma de cada parte (SHA-256 de huella, cuenta y momento, puesta por el servidor con la sesión abierta) y sello HMAC con la clave del servidor cuando están las dos firmas. La pantalla recalcula todo y avisa si el registro no coincide. En simulación la clave del sello es pública: ahí el sello solo demuestra el mecanismo.
- **Validez.** Es una firma electrónica simple (Reglamento (UE) 910/2014, eIDAS, art. 25): no se le puede negar efecto por ser electrónica y su peso lo valora quien juzgue. No es firma cualificada. El acuerdo deja constancia; no obliga a nadie, es revocable por cualquiera de las dos partes y no sustituye al consentimiento en el momento (en España, Ley Orgánica 10/2022). **Pendiente de revisión por un abogado antes del lanzamiento**, como el resto del producto.
- **Sin precio.** La plataforma no pone tarifa a ninguna práctica ni cobra encuentros. Ponerla la convertiría en intermediaria de servicios sexuales de pago, con el riesgo legal que eso tiene en casi cualquier país. El índice Redside mide exigencia, no dinero.
- **Lo que no entra.** Sustancias (poppers incluidos), asfixia, sangre, heces, juegos de edad y escenas donde el «no» no cuente. Está en `REDSIDE_EXCLUDED` y lo comprueba `tests/redoor.test.ts`.

## El palacio de El Portal Rojo (2026-12-07)

- **Segunda identificación.** `afr_portal` (2 h) y `afr_finanzas` (30 min) son JWT HS256 con `sub` y `use`; solo valen para la cuenta y la puerta que los pidió. Se borran al cerrar sesión. Con Google activo, la puerta exige otra vuelta por Google que devuelva la misma cuenta; en una puerta nunca se crea una cuenta.
- **Cámara.** `Permissions-Policy: camera=(self), microphone=(self)` solo en `/portal-rojo`; en el resto sigue `camera=()`.
- **Material íntimo.** Reglas en `src/lib/repos/redvault.ts` y `docs/PORTAL_ROJO.md`. Lo esencial: convenio firmado antes de guardar; permiso de cámara concedido por ella antes de grabar con alguien; acceso por persona y con fecha de fin; sin paquete no se ve nada; quien aparece retira cuando quiere; dirección no puede devolver a la vista lo retirado.
- **Hoy no se guardan archivos de vídeo.** Solo la ficha y la huella SHA-256 calculada en el navegador. No se promete otra cosa en pantalla.
- **Pendiente antes de guardar vídeo real:** almacén privado aprobado, verificación de edad de todas las personas que aparecen, revisión previa de cada pieza y revisión jurídica.

## Tus Finanzas y planes de placer (2026-12-07)

- **Solo a distancia.** `inPersonError()` rechaza títulos, descripciones y notas que hablen de verse; las tablas `pleasure_*` no tienen lugar, hora ni agenda (test). Es la primera barrera: Dirección pausa o borra cualquier plan.
- **Dinero con prueba.** El reparto se congela en el pedido; la liquidación lleva huella SHA-256 y sello HMAC; una liquidación manipulada no se paga (test). La base impide por `CHECK` que la casa pase del 20 %.
- **Segunda identificación** para el panel de la Amante (pase de 30 minutos).
- **Privacidad.** Gastos y objetivo: solo ella. La nota del Amado al pedir: solo ella. Dirección ve importes y estados.
- **Dirección actúa en el acto**, pero cada acción queda en `audit_log` y la persona afectada recibe un aviso después.
- **Probado en PostgreSQL 16.15 real** (local): 11 migraciones y 134 comprobaciones de extremo a extremo. `npm run auth:check`: 15 de 15 con Google activo. El intercambio final con Google, sin probar.

## Facturación, cobros y domiciliación (2026-12-07)

- **Datos de la sociedad.** NIF, domicilio, datos registrales y cuenta salen de variables de entorno. El repositorio es público y un test falla si aparece en él un NIF de sociedad o un IBAN español válido que no sea de ejemplo.
- **Importe.** Lo pone siempre el servidor a partir de lo que la persona debe (`payablesOf`). Ninguna ruta acepta un importe del navegador.
- **Un cobro, un efecto.** Las tres entradas (a mano, extracto, TPV) pasan por `settlePayment()`: primero marca el cobro como cobrado en una sentencia condicionada y solo quien gana aplica el efecto. Un aviso repetido no cobra ni factura dos veces.
- **Aviso del TPV.** `/api/payments/redsys/notify` no tiene sesión: solo vale la firma HMAC-SHA256 con la clave del comercio (comparación en tiempo constante), el código de comercio propio y el importe exacto. Sin claves configuradas, la ruta responde 404.
- **Ida al TPV.** Exige sesión, origen propio, límite de frecuencia y que el cobro sea de quien lo lleva. Al banco se le manda una descripción genérica, sin el nombre de nadie ni de lo comprado.
- **Extracto del banco.** El fichero se lee en memoria y no se guarda. Solo se casa una referencia abierta con el importe exacto; lo dudoso queda para una persona.
- **IBAN de las personas.** Cifrado con AES-256-GCM. En pantalla, las cuatro últimas cifras. El texto de la orden guarda una huella del IBAN, no el número. Entero solo sale en la descarga CSV de Dirección, con límite de frecuencia y apunte en auditoría.
- **Contrato y orden.** Huella SHA-256 del texto, firma y sello HMAC del servidor; una orden alterada fuera de la aplicación deja de estar «intacta». Es firma electrónica simple.
- **Facturas.** Una emitida no se edita ni se borra (la base lo impide con `CHECK`); se rectifica. Huella encadenada por serie. Cada persona lee solo las suyas; para cualquier otra, la factura responde 404.
- **Lo que no hace.** No presenta adeudos ni carga nada en la cuenta de nadie. No guarda números de tarjeta: el pago ocurre en la pasarela del banco. No es un sistema VERI\*FACTU.
- **Pendiente.** Revisión jurídica del contrato; aceptación por escrito del banco antes de encender el TPV; prueba con un extracto real.

## Cuenta de club y casa (2026-12-07)

- **Un rol aparte.** La cuenta de un club tiene el rol `temple`. No es una persona de la red: `requireViewer()` la manda a su panel, `guard()` la rechaza en todas las acciones de la app y las rutas que no usan `guard()` leen la sesión con `getPerson()`. Su único permiso es `temple.own`. No tiene perfil que se pueda abrir.
- **Solo su Templo.** Toda sentencia de `src/lib/repos/house.ts` que escribe lleva `owner_id = cuenta`. Una cuenta, un Templo (índice único).
- **Lo que no puede hacer, porque no existe.** Crear o usar la cuenta de una Amante; cobrarle algo o un porcentaje (no hay columna de importes ni acción); leer mensajes, deseos, acuerdos, ingresos, pedidos, agenda o peticiones de ayuda. Un test recorre las sentencias SQL del repositorio y la migración para comprobarlo.
- **Consentimiento de ella.** El club invita por alias; solo la invitada acepta (`pro_id = sesión`). Ella decide si la casa sale en su perfil y se va con un botón, sin coste ni motivo. Tras un «no» o una salida, el club no puede volver a invitarla en 30 días, y tiene un máximo de invitaciones abiertas.
- **Edad.** En la casa pública solo salen Amantes activas y verificadas por Dirección. El club no verifica a nadie.
- **Responsabilidad.** La cuenta acepta un compromiso de ocho cláusulas (versión, firmante, fecha y huella SHA-256). Dirección no puede afiliar un Templo con cuenta propia que no lo haya aceptado. Los datos de contacto los publica el club y responde de ellos.
- **Logotipo.** Solo PNG, JPEG o WebP, comprobado por sus primeros bytes (un SVG no entra), de 200 KB como mucho, guardado en la base. Se sirve con sesión, con el tipo comprobado, `nosniff` y una política que no ejecuta nada.
- **Web y teléfono.** La web tiene que empezar por `https://` (también lo exige la base); se enseña como texto, no como enlace.
- **Pendiente de abogado.** Admitir clubes con cuenta acerca la plataforma al local. El compromiso y el código de afiliación prohíben el porcentaje y el control sobre las Amantes; hay que revisarlos antes de admitir clubes reales.

## Estudio de contenido: archivo adjunto (2026-12-07)

- **El archivo no se sube.** El campo de archivo no tiene nombre de formulario y la acción no lee ningún archivo: solo llega la ficha (nombre, tipo, tamaño, medidas, duración y huella). El E2E comprueba que no sale ningún envío grande.
- **Lo que decide el servidor.** Qué es el archivo se calcula en servidor a partir del nombre y el tipo. El nombre y el texto de un guion pasan el filtro de la casa antes de guardarse o de ir al generador.
- **Vistas previas.** Los recortes y las portadas son direcciones `blob:` locales, que se sueltan al quitar el archivo o enviar la pieza.

## Comisión de Templo (2026-12-07)

- **Quién paga.** AFRODITAS, de su parte. La liquidación de la Amante no se toca: el repositorio de comisiones solo escribe en su propia tabla (un test lo comprueba) y la base rechaza una comisión mayor que la parte de la casa en esa operación o por encima del 10 %.
- **De qué nace.** De un plan de placer liquidado (contenido a distancia) o de la cuota mensual de una Amante que figuraba en la casa en ese momento: había aceptado antes y no se había ido. Lo vendido antes de entrar o después de salir no cuenta. No existe el origen «encuentro» (la base lo rechaza).
- **Qué ve el club.** Totales por mes: por cobrar, cobrado y número de operaciones. Ni nombres ni operaciones sueltas. A cada Amante se le dice en su panel que la casa cobra esa comisión, que a ella no se le descuenta nada y que, si es la única de la casa, el total deja deducir sus ventas de planes.
- **Pago.** Solo Dirección (`commission.pay`), pasados 14 días, con referencia y apunte en auditoría. Si el plan se devuelve antes, la comisión pendiente se anula.
- **Pendiente.** Abogado (art. 187 CP) y gestoría (factura del club, IVA).

## Motores de pago y demostración (2026-12-07)

- **Qué pasaba.** El estudio de contenido y los agentes llamaban al proveedor real en cuanto había clave, sin mirar si la web estaba en demostración. Las cuentas de ejemplo están abiertas a cualquiera: con la clave y el modelo puestos, un visitante habría gastado el saldo.
- **Qué hace ahora.** `paidProvidersEnabled` es falso mientras el acceso de demostración esté abierto (simulación o `ALLOW_DEMO_LOGIN`). Higgsfield, OpenAI y Evolution lo comprueban antes de cualquier llamada y responden con el adaptador de simulación. Administración lo dice: «Clave puesta, pero apagado mientras el acceso de demostración esté abierto».
- **Variables de Vercel.** `npm run vercel:env` las audita por nombre, entorno y tipo; no pide valores ni cambia nada. Marca como riesgo un secreto en claro o una clave de pago fuera de producción.

