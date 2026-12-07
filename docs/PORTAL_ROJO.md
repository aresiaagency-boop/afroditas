# El Portal Rojo: el palacio

Qué es, cómo se entra, qué hay dentro y qué reglas sostiene el código. En código la sección se sigue llamando `redoor`.

## Cómo se entra

| Paso | Qué pasa | Dónde |
|---|---|---|
| 1 | La sesión normal no basta. `/portal-rojo` sin pase lleva a `/portal-rojo/entrada` | `requirePalace()` en `src/lib/auth/portal-pass.ts` |
| 2 | La puerta: imagen del palacio, el porqué y la llave. Quien no tiene el paquete la ve cerrada | `src/app/(palacio)/portal-rojo/entrada/page.tsx` |
| 3 | Volver a identificarse. Con Google activo, otra vuelta por Google que tiene que devolver la misma cuenta. En demostración, el pase se da a la sesión abierta (la cuenta de ejemplo no tiene contraseña) | `POST /api/auth/portal` |
| 4 | Pase de dos horas en la cookie `afr_portal` (JWT firmado, solo para esa cuenta y esa puerta) | `issuePass("portal", …)` |
| 5 | La llegada: vídeo en primera persona (las puertas de oro se abren, el salón se vuelve rosa, luz roja), una sola vez y con botón «Saltar». Con «reducir movimiento» o «ahorro de datos», solo la luz roja | `src/components/palace/arrival.tsx`, `public/palacio/llegada.*` |

Sin verificar con Google real: no hay base de datos de producción todavía. Google no documenta `prompt=login` ni `max_age`
para forzar la contraseña, así que no se usan: lo que se comprueba es que la vuelta por Google devuelve la misma cuenta.

## Las seis salas

Todo son pliegues (`Fold`), cerrados salvo el que señala el chambelán.

1. **El Vestíbulo**: bienvenida y, para el Amado, lo que abre su llave (tres razones y el precio del paquete, más IVA).
2. **La Galería de las 33 Redside**: las 33 prácticas por diosa. «Detalle» abre el guion de rol (`src/lib/redside/scenes.ts`): personaje de ella, primera frase, cómo se juega y cómo se rueda.
3. **El Gabinete de los Pactos**: propuestas y acuerdos firmados con huella SHA-256 (sin cambios de fondo).
4. **La Cámara**: permiso de cámara, grabación dentro de la app y guía de rodaje.
5. **La Bóveda Roja**: el material. Ella: convenio, piezas, quién las ve y cuánto. Él: lo que ella le ha abierto.
6. **Las Reglas de la Casa**: sin precios por práctica, qué vale un acuerdo y lo que no entra.

El **chambelán** (`palaceGuide()` en `src/lib/redside/palace.ts`) dice el siguiente paso con reglas fijas. No es un modelo de
lenguaje y así se rotula: «asistente automático · propone, tú decides». Casos en `eval/palacio.jsonl`.

## La cámara y La Bóveda Roja: reglas que hace cumplir el servidor

- **Convenio antes que nada.** Una Amante no guarda material sin firmar su convenio con la casa (`src/lib/security/convention.ts`): texto exacto, huella SHA-256, firma y sello HMAC, como los acuerdos.
- **Nadie graba con otra persona sin que lo sepa antes.** El Amado pide la cámara y, al pedirla, acepta aparecer. La Amante la concede por unas horas. El permiso caduca solo y cualquiera de los dos lo cierra.
- **La pieza es de ella.** Él aparece, pero no la ve hasta que ella se la abra, a él y por unos días.
- **Sin paquete no se ve nada**, ni lo regalado: `visibleMedia()` exige El Portal Rojo activo, match vivo y que no haya bloqueo.
- **Solo ella regala.** Él puede pedir una copia de lo que han creado juntos; decide ella.
- **Quien aparece puede retirar.** Ella siempre; él, si sale en la pieza. La pieza deja de verse, se borran sus accesos y se suelta el archivo. Queda el apunte de que existió.
- **Dirección** cambia títulos, oculta con motivo (ella lo lee), restaura y borra, todo con apunte en auditoría. No puede devolver a la vista lo que su dueña retiró.
- **Sin precios.** Ninguna tabla `red_*` tiene columna de dinero. Grabar no se cobra ni se paga.
- La cámara y el micrófono solo están permitidos en `/portal-rojo` (`Permissions-Policy` en `next.config.ts`).

### Lo que no se construyó, y por qué

- **«La Amante no puede borrar su material».** No. El permiso para guardar la imagen íntima de una persona se puede retirar siempre (LO 1/1982, art. 2.3; RGPD, arts. 7.3 y 17), y difundir o retener imágenes íntimas contra la voluntad de quien sale en ellas es el terreno del art. 197.7 del Código Penal. Además, las reglas de Mastercard para contenido adulto (2021) exigen consentimiento documentado de todas las personas que aparecen, revisión antes de publicar y un procedimiento para que cualquiera que aparezca pida la retirada. Ningún procesador aceptaría una casa donde la modelo no puede retirar lo suyo.
- **Pago o comisión por grabar o por práctica.** No. La comisión de la Amante sigue siendo solo por los paquetes de la casa que recomienda.
- **Dirección sube material en nombre de una Amante.** No hay almacén, y cuando lo haya, cada pieza necesitará que ella la apruebe antes de verse.
- **Montaje de las piezas en el Estudio de contenido.** El estudio de hoy genera portadas y clips a partir de un texto; no edita archivos subidos. Llegará con el almacén.

### Lo que falta para que haya vídeo de verdad

Hoy `redStorageConnected()` devuelve `false`: la cámara graba en el dispositivo, se ve allí y se guarda la ficha con su huella
SHA-256; el archivo no sale del teléfono. Para guardar y reproducir hace falta, con aprobación expresa de la dueña:

1. Un almacén privado (compatible con S3, por ejemplo en EasyPanel), sin acceso público, con direcciones firmadas de minutos.
2. Verificación de edad e identidad de **todas** las personas que aparecen (hoy solo la Amante tiene `age_verified_at`).
3. Revisión de cada pieza por dirección antes de que pueda abrirse a nadie.
4. Revisión jurídica del convenio y de la política de retirada.

## La narrativa: de dónde sale

La dueña pidió que el texto se apoye en cómo funciona el deseo. Se ha usado esto, y solo para escribir mejor, no para retener:

- **Modelo de control dual** (Bancroft y Janssen, Instituto Kinsey): la respuesta sexual es un acelerador y un freno. El freno sube con la inseguridad. Por eso el pacto firmado, los límites y la palabra de seguridad van **antes**: sueltan el freno.
- **Jack Morin, «The Erotic Mind»**: atracción más obstáculo; anhelo y espera, lo prohibido, el poder. De ahí la puerta propia, la espera a la respuesta de ella y «tú propones, ella dispone».
- **Deseo que responde** (Basson): el deseo aparece muchas veces después del contexto, no antes. De ahí el recorrido por salas y el guion de rol de cada práctica.

Lo que no se usa: cuentas atrás falsas, rachas, avisos insistentes ni nada que empuje a gastar. Las fechas de cierre de las
piezas son reales y las pone ella.

## Imágenes y vídeo

Generados con Higgsfield el 2026-12-07, sin personas: `public/palacio/puerta.*`, `salon.*` (imagen, 0,75 créditos cada una)
y `llegada.webm|mp4` (MAGI-2, 10 s, 1080p reducido a 720p; el WebM pesa 2,1 MB). El vídeo parte de la misma imagen de la puerta.
