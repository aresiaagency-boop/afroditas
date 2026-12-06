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

## El Portal Rojo: prácticas de alta intensidad y acuerdo firmado

- **Acceso.** Consentimiento propio (`consents.kind = 'redoor'`), aparte del de las 33 experiencias: son datos de la vida sexual (RGPD, art. 9). Un Amado necesita además ULTRAVIP (`users.ultravip_until`, lo concede administración); una Amante, edad verificada. Salir de El Portal Rojo retira el consentimiento, borra las elecciones y cierra las propuestas abiertas.
- **Privacidad.** Dos personas solo se ven en El Portal Rojo si ya tienen match, y cada una ve de la otra únicamente las prácticas que coinciden. Un acuerdo lo leen solo sus dos partes: para cualquier otra cuenta, administración incluida, la página responde 404.
- **Sin insistencia.** Una sola propuesta abierta por pareja y cinco propuestas al día por Amado. La Amante puede decir que no sin dar motivo.
- **Acuerdo.** Texto canónico (`buildAgreement`), huella SHA-256 del texto, firma de cada parte (SHA-256 de huella, cuenta y momento, puesta por el servidor con la sesión abierta) y sello HMAC con la clave del servidor cuando están las dos firmas. La pantalla recalcula todo y avisa si el registro no coincide. En simulación la clave del sello es pública: ahí el sello solo demuestra el mecanismo.
- **Validez.** Es una firma electrónica simple (Reglamento (UE) 910/2014, eIDAS, art. 25): no se le puede negar efecto por ser electrónica y su peso lo valora quien juzgue. No es firma cualificada. El acuerdo deja constancia; no obliga a nadie, es revocable por cualquiera de las dos partes y no sustituye al consentimiento en el momento (en España, Ley Orgánica 10/2022). **Pendiente de revisión por un abogado antes del lanzamiento**, como el resto del producto.
- **Sin precio.** La plataforma no pone tarifa a ninguna práctica ni cobra encuentros. Ponerla la convertiría en intermediaria de servicios sexuales de pago, con el riesgo legal que eso tiene en casi cualquier país. El índice Redside mide exigencia, no dinero.
- **Lo que no entra.** Sustancias (poppers incluidos), asfixia, sangre, heces, juegos de edad y escenas donde el «no» no cuente. Está en `REDSIDE_EXCLUDED` y lo comprueba `tests/redoor.test.ts`.

