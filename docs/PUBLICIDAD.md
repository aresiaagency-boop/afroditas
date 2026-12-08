# Publicidad, escalera de paquetes y colecciones

Tres piezas que trabajan juntas para lo mismo: **llevar a cada Amado a El Portal Rojo** y, si no es su momento,
a un paquete, del más alto al más bajo (decisión de la dueña, 2026-12-08).

| Pieza | Para quién | Dónde |
|---|---|---|
| La escalera (invitación de la casa) | Todo Amado que no tiene El Portal Rojo | Inicio, Membresías |
| Publicidad de marcas | Solo Amados **sin paquete** (modo gratis) | Inicio, Explorar |
| Colecciones de una Amante | Abierta para todos; Sexual y Explícita para sus suscriptores | Inicio, perfil |

## 1. La escalera: siempre El Portal Rojo primero

`src/lib/billing/ladder.ts` · `src/components/ads/house-invite.tsx`

- `LADDER` ordena los paquetes del Amado de arriba abajo: El Portal Rojo → Macho Alfa → Ultra → Oro.
- `ladderFor(paquete)` devuelve lo que la casa ofrece: arriba, siempre El Portal Rojo; debajo, los peldaños que
  quedan por encima del suyo, de mayor a menor. Con El Portal Rojo no se ofrece nada.
- En **Inicio**: en modo gratis, la tarjeta completa va detrás de la primera publicación, antes que cualquier
  anuncio. Con un paquete, una sola línea («Tu siguiente puerta») detrás de la tercera.
- En **Membresías** los paquetes salen en ese mismo orden.
- Las frases (`LADDER_PITCH`) solo dicen lo que el paquete incluye en `plans.ts`. Sin cuenta atrás, sin «solo hoy»,
  sin promesa de encuentros. `tests/ads.test.ts` lo vigila.

Para las **Amantes** el incentivo es su camino en El Portal Rojo (`src/lib/redside/path.ts`): ocho pasos, cuatro
niveles y la comisión de 149 € por recomendar el paquete.

## 2. Publicidad en el modo gratis

`db/migrations/0017_publicidad.sql` · `src/lib/ads/*` · `src/lib/repos/ads.ts` · `src/app/ads-actions.ts`

### Quién la ve

Solo un Amado sin paquete activo (`seesAds`). Con cualquier paquete, ninguna. Una Amante, Dirección o la cuenta
de un club no la ven nunca.

### Cómo se elige un anuncio

`pickAd` (función pura) recibe tres cosas y ninguna más:

1. **Intereses que la persona marcó ella misma** en Ajustes → Publicidad (`ad_interests`). Lista cerrada de diez
   categorías, máximo cinco, vacía por defecto. «Boutique erótica y lencería» no se puede marcar.
2. **La sección** en la que está (publicidad por contexto: en Explorar acompañan hoteles, gastronomía, viajes y ocio).
3. **El turno**: a igualdad, la campaña que menos se ha enseñado.

No se usan, ni el código puede leerlas desde ahí, sus 33 experiencias, sus Redside, sus llamas, sus mensajes,
a quién sigue ni a quién está suscrito. Motivo: son datos sobre la vida sexual (RGPD art. 9) y el Reglamento de
Servicios Digitales prohíbe perfilar publicidad con ellos (art. 26.3). Un test lee el código y falla si aparecen.

Cada anuncio dice «Publicidad», quién lo paga, **por qué lo ves** y cómo dejar de verla.

### Qué se guarda

- `ad_stats`: veces enseñado y pulsado, **por campaña y día**. No existe ninguna tabla que diga quién vio o pulsó.
- El enlace del anuncio pasa por `/api/ads/[id]/go`, que suma la pulsación y redirige al enlace guardado en la
  base (la ruta no acepta un destino por parámetro). Se abre con `noreferrer`.

### Qué recibe la empresa

Cifras sumadas. Nunca datos de una persona. Ninguna cifra de público por debajo de 5 cuentas (`MIN_AUDIENCE`).

### Cómo entra una campaña

1. La empresa la pide en **`/anunciate`** (pública, sin cuenta). Pasa el filtro de la casa, el de publicidad
   (`adTextError`), el del enlace (`adUrlError`), un límite de 3 solicitudes por hora y origen, y un campo trampa.
2. Dirección la ve en **`/admin/publicidad`**, la activa con precio acordado, días (hasta 90) y tope, o la rechaza
   con una frase. Puede pausarla, reanudarla o terminarla. Todo deja apunte en auditoría.
3. Nada se enseña sin ese paso. La base no admite una campaña activa sin fechas ni revisión.

### Qué no se anuncia

Servicios sexuales, contactos, citas ni encuentros; juego y apuestas; préstamos, criptomonedas e inversiones;
medicamentos, potenciadores y promesas de salud; tabaco, vapeo, cannabis y alcohol de alta graduación; armas;
política; promesas absolutas. El filtro es la primera barrera; la segunda es la persona que revisa.

### El estudio de mercado

`src/lib/ads/market.ts`, en `/admin/publicidad`. Con sumas: cuentas en modo gratis, intereses marcados por
categoría y respuesta de los últimos 30 días. Dice dónde conviene poner cada marca y cuál es la mejor apuesta.

**Es un cálculo con reglas fijas, no un modelo de lenguaje**, y la pantalla lo dice. Conectarlo a OpenAI para que
redacte propuestas de texto es un paso posterior: solo viajarían las sumas, nunca datos de personas, y exige
`paidProvidersEnabled`.

### Lo que falta

- **Cobro y factura a la empresa**: se acuerda y se cobra fuera de la app. La facturación de la app es para cuentas
  de la red; un anunciante no tiene cuenta. Hablarlo con la gestoría.
- **Imagen en el anuncio**: hoy es solo texto. Subir imágenes de terceros exige el almacén de medios y revisión.
- **Condiciones para anunciantes** por escrito (qué se admite, cómo se mide, cómo se cancela).
- La cuenta de impresiones sube cada vez que se pinta la pantalla: sirve para comparar campañas, no para auditar.

## 3. Colecciones: el gancho y lo de pago

`db/migrations/0018_colecciones.sql` · `posts.rating`

| Colección | `rating` | Quién la ve |
|---|---|---|
| Abierta (el gancho) | `abierto` | Según «Quién la ve». Insinúa, no enseña |
| Colección Sexual | `sexual` | Solo sus suscriptores |
| Colección Explícita | `explicito` | Solo sus suscriptores |

- La regla está en la base: `CHECK (rating = 'abierto' OR visibility = 'subscribers')`. Nada sexual ni explícito
  se publica en abierto, ni saltándose la aplicación.
- Quien no está suscrito ve que la colección existe (el rótulo), pero el servidor no le entrega texto ni imagen.
- **En la demostración** cada Amante tiene las tres: el gancho con su imagen de diosa, la Colección Sexual con una
  imagen sugerente (las dos creadas con IA y rotuladas así) y la Colección Explícita **sin imagen**.

### Por qué la Colección Explícita no lleva imagen en la demostración

No se ha generado material sexual explícito y no se va a generar: los generadores de imagen y vídeo lo prohíben
en sus condiciones y no se van a rodear sus filtros. Ese material lo sube cada Amante, de sí misma, con su edad
verificada. Para que pueda hacerlo falta el almacén privado de medios (aprobado: Vercel Blob privado; sin construir).
