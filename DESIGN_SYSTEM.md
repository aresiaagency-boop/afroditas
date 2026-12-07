# Liquid Diamond · sistema de diseño

Cristal líquido tallado sobre obsidiana, con borde de plasma vivo. Interfaz de joyería: pocas piezas,
mucho aire, un solo gesto fuerte por pantalla.

## Tokens (`src/app/globals.css`)

| Token | Valor | Uso |
|---|---|---|
| `--color-ferrari` | `#FF2800` | Coincidencia, urgencia, lo que late; en la tira de mis elecciones, lo que aún te llama |
| `--color-safe` | `#2BFF9E` | Seguridad: el aviso de seguridad y los títulos `shine-safe`. Nada más |
| `--color-pink` | `#FF1493` | Acción principal, selección |
| `--color-lilac` | `#C8A2FF` | Información en calma, «ella ofrece» |
| `--color-fuchsia` | `#FF00CF` | Tramo del plasma |
| `--color-plasma` | `#D900A8` | Tramo del plasma, sombras de color |
| `--color-diamond` | `#FFF4FC` | Texto (`--ink`), brillos |
| `--color-obsidian` | `#100710` | Fondo |
| `--color-amethyst` | `#24102F` | Superficies elevadas |

Tipografía autoalojada: **Bodoni Moda** (títulos, `.display`, `.display-italic`), **Instrument Sans**
(texto), **Geist Mono** (cifras, `.data`, `.eyebrow`). Radio de gema `1.75rem`; píldora `999px`.
Curva `--ease-liquid: cubic-bezier(0.22, 1, 0.36, 1)`.

Tamaño base: `html { font-size: 112.5% }` (18 px). Todo lo medido en `rem` crece con él; los puntos de corte
(`sm`, `md`, `lg`) no, porque las consultas de medios usan el tamaño inicial del navegador. `.eyebrow` va a `0.74rem`.
En móvil la barra flotante reparte el ancho entre sus elementos y recorta la etiqueta visible; el nombre completo
va en `ariaLabel` de cada `DockItem`.

## Maquetación: una medida para cada cosa

Variables en `:root` (`src/app/globals.css`). Una pantalla nueva no inventa márgenes ni altos: usa estas.

| Variable o clase | Valor | Para qué |
|---|---|---|
| `--gutter` | `1rem` | Margen lateral de toda pantalla, igual a izquierda y derecha. Lo aplican `.ld-main`, `.ld-topbar-in` y `.ld-gutter` (suman el área segura lateral) |
| `--header-h` | `3.5rem` | Alto de la cabecera fija. De ahí sale `scroll-padding-top`: un ancla nunca queda debajo |
| `--ctl` | `2.75rem` | Alto de todo lo que se toca: botones de cualquier tamaño, pestañas, filtros, campos, conmutador, casillas (`.ld-check`). 49,5 px ≥ 44 |
| `--stack` | `0.75rem` | Separación entre piezas iguales apiladas. `.ld-stack` es la pila: pliegues, filas, mensajes |
| `--dock-cell`, `--dock-h`, `--dock-gap`, `--dock-air` | — | La barra inferior. `.ld-main` deja debajo su alto + su separación (o el área segura) + un poco de aire; `.ld-above-dock` pega una barra justo encima (el campo del chat) |
| `.ld-strip` + `data-scroll-strip` | — | Tira que se desliza a sangre (pestañas del panel, historias, colecciones). Lo activo se centra solo |
| `.ld-actions` | — | Fila de botones. En móvil crecen hasta llenar el renglón: los dos bordes quedan alineados aunque partan |
| `.ld-chip[data-wrap]` | — | Chip con una frase entera: parte en líneas en vez de salirse |

Reglas que salen de ahí:

- Cabecera y contenido comparten columna (`max-w-6xl` + `--gutter`) en todos los roles.
- Con menos de 480 px de alto (móvil en horizontal, teclado abierto) la barra inferior se queda en iconos; el nombre sigue para lectores de pantalla.
- En móvil un `Fold` cede relleno lateral (`0.9rem`) a lo que lleva dentro; resumen y cuerpo comparten borde.
- Nombres y alias parten en líneas, no se cortan con puntos. Solo se recorta un extracto que se lee entero al abrirlo (`data-excerpt`).
- Lo que va sobre una imagen a propósito lleva `data-overlay`.
- Foto + nombre de una persona son un solo enlace: un objetivo grande, no dos pequeños.
- `npm run audit:layout` mide todo esto en diez tamaños (ver `TESTING.md`).

## Componentes (`src/components/diamond`)

`LiquidDiamondButton` / `LiquidDiamondLink` · `LivingPlasmaBorder` · `DiamondCard` · `GlassModal` ·
`PlasmaInput` / `PlasmaTextarea` / `PlasmaSelect` · `FloatingDock` · `DiamondAvatar` · `DiamondGallery` ·
`LiquidSearch` · `PlasmaToggle` · `GlassNotificationProvider` + `useNotify` · `DiamondDashboard` /
`DiamondStat` · `JewelArt` (portadas generadas) · `Fold` · `ShineTitle` / `shineClass` / `toneForRole` ·
`Polaris` · `IshtarStar` (emblema, en `shell/`) · `SecurityNotice` (aviso de seguridad, en `shell/`).

## Botones

`LiquidDiamondButton` y `LiquidDiamondLink` aceptan `variant`:

| `variant` | Aspecto | Uso |
|---|---|---|
| `primary` | Cristal con borde de plasma vivo | La acción principal de la pantalla |
| `glass` | Cristal en calma con borde de plasma | Acciones secundarias |
| `ghost` | Solo texto | Enlaces discretos |
| `diamond` | Blanco tallado con brillo frío y destello que lo recorre solo. Texto `#14081a` | Llamada principal sobre fondo oscuro (hero) |
| `rose` | Rosa con halo que respira y el mismo destello. Texto blanco | La otra llamada del hero |

`diamond` y `rose` no llevan borde de plasma. En `rose`, bajo el texto hay un velo magenta oscuro y el texto lleva
halo, porque el blanco sobre el tramo claro del degradado no alcanza el contraste AA por sí solo. Los dos conservan
el anillo de foco y, con `forced-colors`, pasan a `ButtonFace` / `ButtonText`.

### Botón de información: `ld-info`

Una «i» sobre un círculo verde encendido (`#19ff8c`, con halo que respira salvo con «reducir movimiento»). Abre siempre
un cuadro de diálogo (`GlassModal`) que explica lo que hay al lado: qué hace, qué no hace y dónde están los datos.
Es el único verde de acción de la app; no se usa para confirmar, ni para estados, ni de adorno. Mide `--ctl`, lleva
`aria-label` con lo que explica y `aria-haspopup="dialog"`. Dentro del cuadro, los títulos de bloque usan `ld-info-h`.

## Títulos con luz: `shine`

```tsx
<ShineTitle tone="amado" className="text-5xl">Llamas</ShineTitle>   // h1 por defecto; `as="h2"` para secciones
<span className={shineClass("safe")}>Tu cuenta solo la abres tú.</span>
```

| Tono | Clase | Para qué |
|---|---|---|
| `diosa` | `.shine.shine-diosa` | Lo de la Amante: el panel y sus pestañas, su vista de Llamas, Las Diosas |
| `amado` | `.shine.shine-amado` + `Polaris` | Lo del Amado: Explorar, Colecciones, su vista de Llamas y de las 33 experiencias |
| `safe` | `.shine.shine-safe` | Seguridad: el aviso y los pliegues del chat que guardan lo íntimo |
| `plasma` | `.shine.shine-plasma` | Administración y la frase «Treinta y tres experiencias traídas de Roma, Egipto, Babilonia y Grecia» |

- En páginas que ven varios roles, el tono sale de quien mira: `toneForRole(viewer.role)`.
- La clase va en un `<span>` dentro del título, no en el título: así el degradado sigue al texto cuando parte en varias líneas.
- Tono `fuego` (`shine-fuego`): rojo incandescente con brasa que respira. Lo lleva únicamente el nombre «El Portal Rojo», en su título y en los enlaces que llevan a él. Con movimiento reducido se queda quieto.
- `Polaris` es la estrella de cuatro puntas del Amado: decorativa (`aria-hidden`), `0.5em`, parpadea despacio.
- `Fold` acepta `shine="<tono>"`: ilumina el título del pliegue y lo sube a `1.25rem` / 650.
- Con `forced-colors` el texto vuelve a `CanvasText`; con movimiento reducido, el brillo se queda quieto.

## Aviso de seguridad: `SecurityNotice`

Bloque verde que respira (`.ld-safe`), con rótulo «Aviso importante de seguridad», título `shine-safe` y cuatro
puntos numerados. Variante `compact` para pantallas con poco sitio. Está en `/entrar`, `/bienvenida` (compacto),
`/ajustes` (dentro de un `Fold`) y al final de la portada. En simulación añade una línea que aclara que la demostración
entra con perfiles de ejemplo. El texto dice lo que el código hace y no promete seguridad absoluta.

## Portada viva: `GoddessHero`

La estrella de Ishtar estalla en diamantes rosa, los diamantes forman un portal y, dentro, a la diosa.
Es la única animación de página entera: no se repite en ninguna otra pantalla.

**Regla de color:** en la animación solo hay rosa, de magenta profundo a rosa casi blanco. La única excepción son
los dos ojos: esmeraldas verde profundo con un halo que late. Nada de dorados, pieles ni lilas.

- `src/components/shell/spark-engine.ts`: motor en WebGL2, sin React. El vídeo se sube a la tarjeta gráfica como textura
  y cada diamante toma de ahí su brillo; no se leen píxeles en JavaScript. Los diamantes están ordenados en una retícula
  de rombos, tallados con cuatro facetas y tabla, y el tono de la figura lo da su brillo sobre una base rosa de la misma imagen.
- Movimiento: cada diamante gira un poco alrededor de su sitio, huye del puntero y vuelve. `burst()` deshace la figura y
  los diamantes la rehacen; `pulse()` es el empujón suave al acercarse a un botón. Además: destellos de cuatro puntas en
  los diamantes más claros, una onda de luz que sale del centro cada pocos segundos, una respiración lenta de toda la
  figura y un anillo de polvo de diamante que gira siempre alrededor.
- Ojos: `EYES` en `goddess-hero.tsx` guarda dónde están en el vídeo y cuándo se encienden (segundo 7,5). Si cambia el vídeo, hay que volver a medirlos.
- Resolución: el lienzo trabaja a los píxeles reales de la pantalla (tope ×2). Si la tarjeta no puede, baja la resolución
  sola; sin tarjeta gráfica usa una versión más ligera; y si ni así pasa de cinco fotogramas por segundo, se para y vuelve
  la imagen fija (`onGiveUp`).
- `src/components/shell/goddess-hero.tsx`: el vídeo (`public/hero/diosa.webm`, respaldo `.mp4`) nunca se ve directamente.
  Se reproduce una vez y cada 24 s la diosa se deshace y se vuelve a formar. Tocar la escena hace lo mismo. Botón visible «Pausar animación».
- Ritmo lento (dueña, 2026-12-07): `TEMPO = 0.6` y `FPS = 30` en `goddess-hero.tsx`. El vídeo y los diamantes van al 60 %
  de su velocidad, se dibujan 30 fotogramas por segundo y el vídeo solo se sube a la tarjeta cuando cambia de fotograma
  (`requestVideoFrameCallback`). El motor arranca cuando el navegador queda libre (`requestIdleCallback`), después de la página.
  Para cambiar la velocidad se toca `TEMPO`, no las constantes del motor.
- Con `prefers-reduced-motion`, «ahorro de datos» o sin WebGL2 no se descarga el vídeo: queda `public/hero/diosa.jpg`. Fuera de
  pantalla, el motor se detiene.
- La figura se encaja a la altura del escenario, nunca a su ancho: en pantallas anchas no crece. Su centro cae en el ancla
  (`--anchor` en la hoja de estilos y `anchorX` en el motor, el mismo valor: 72 % en ancho, 50 % en estrecho).
- Los diamantes se apagan con una máscara circular alrededor de la diosa: no pisan el texto ni dibujan un rectángulo contra el fondo.
  Por debajo de 80 rem no caben lado a lado: la diosa va arriba y el texto debajo.
- Para cambiar la escena: sustituye los tres archivos de `public/hero/` (mismo encuadre: figura centrada al 68 % del ancho),
  ajusta `REFORM_FROM` (el segundo en que empieza a formarse) y vuelve a medir `EYES`.

## Plegar y desplegar: `Fold`

Regla de la casa: **cada bloque de información es una línea que respira y se abre cuando la tocas.**

```tsx
<Fold title="Agenda" hint="Siguiente: sáb, 21:00" value={4} tone="pink">…</Fold>
```

- Es un `<details>` nativo: funciona con teclado y sin JavaScript.
- Cerrado muestra título, un resumen (`hint`, como mucho dos líneas) y una cifra (`value`). Con eso debe bastar para decidir si abrirlo.
- `shine="diosa" | "amado" | "safe" | "plasma"` ilumina el título (ver «Títulos con luz»).
- El punto `ld-beat` respira despacio; el tono dice el estado: `ferrari` hay algo que te espera, `pink` normal, `lilac` en calma.
- `name` agrupa paneles que se cierran entre sí (acordeón).
- Como mucho un `Fold` abierto por defecto en cada pantalla.

## Las 33 experiencias: gemas y latido

| Clase | Qué es |
|---|---|
| `.ld-gem[data-state]` | Una gema por experiencia. Comparando: `shared` rojo Ferrari que late · `theirs` lila, ella ofrece · `mine` contorno rosa, solo tú · `none` apagada. En mis elecciones: `chosen` plasma rosa que gira sobre sí mismo (3,2 s, sin moverse del sitio) · `calling` rojo Ferrari que late |
| `.ld-heartbeat` | Doble latido (sístole-diástole) escalonado por `--i`: las coincidencias no laten a la vez, se propagan |
| `.ld-ember` | Halo Ferrari que respira, para la cifra de coincidencias y las etiquetas compartidas |
| `.ld-xp[data-on]` | Fila de experiencia en `/afinidades`; encendida gana borde de plasma |
| `.ld-xp-toggle[aria-pressed]` | Botón de llama: encender / apagar |
| `.ld-story` | Relato con capitular Bodoni |

Rojo Ferrari con latido = **coincidencia** en las vistas de comparación; en la tira de mis elecciones, rojo que
late = experiencia que aún no has elegido (decisión de la dueña, 2026-12-05). Fuera de esos dos sitios no se usa.

`Constellation` muestra siempre las 33 experiencias, agrupadas por diosa. Tiene dos modos:

- **Comparación** (`mine` + `theirs`): `role="img"` y la etiqueta «N coincidencias de 33». Late lo que coincide.
- **Mis elecciones** (`own` + `tone`): título «Has escogido N de 33 experiencias» con luz en el tono del rol, la tira
  con esa misma frase como etiqueta, y la leyenda «Rosa que gira: ya son tuyas» · «Rojo que late: te están llamando».

`AffinityList` las nombra y añade una leyenda en llano; con `view="theirs"` (quien mira no es un Amado comparando)
no hay coincidencias ni nada que lata. El estado no depende solo del color: forma (relleno, contorno, apagada)
y texto oculto para lectores de pantalla.

## Gráficas (`src/components/direction/charts.tsx`, clases `dv-*`)

Solo en el panel de Dirección y en los desgloses de la puntuación de confianza. SVG y HTML propios, sin librería.

| Pieza | Regla |
|---|---|
| Color | Una sola serie por gráfica y un solo color: `--dv-series: #A77BF0`, un paso más oscuro del lila de la casa. Pasa el validador de paleta (banda de luminosidad, croma y contraste ≥ 3:1) sobre `#100710`, `#181018` y `#24102F`. No se usa rosa (acción), ni rojo Ferrari (coincidencia), ni verde (seguridad) |
| Texto | Cifras, rótulos y ejes llevan tinta de texto (`--ink`, `--ink-soft`), nunca el color de la serie |
| Evolución | `WeekChart`: línea de 2 px, lavado al 10 % debajo, punto final de 8 px con anillo del color del fondo, retícula y eje de un pelo y sin guiones. Una gráfica por medida (múltiplos pequeños), cada una con su escala: nunca dos ejes |
| Barras | `BarRows`: 16 px de grosor, extremo redondeado (4 px) y arranque recto en la línea base; la cifra va siempre escrita. Con `meter`, cada fila es una proporción sobre 100 con pista del mismo color, más clara |
| Cifra suelta | `.dv-value`: la misma letra que el texto, sin cifras tabulares. Las tabulares, solo en tablas |
| Al pasar o enfocar | La línea lleva una guía vertical que se pega a la semana más cercana y una ayuda con la cifra; con teclado, flechas izquierda y derecha. La ayuda añade detalle, nunca es la única forma de leer un dato |
| Tabla | Cada gráfica tiene «Ver como tabla» con los mismos números |
| `forced-colors` | Serie y ejes pasan a `CanvasText`; la pista, a contorno |

Para añadir una serie o un color: `DESIGN_SYSTEM.md` primero, y el color pasa antes por el validador de paleta.

## Movimiento

- Plasma del borde: gira despacio (7–11 s). Latido: 1,5 s, escalonado 70 ms por gema. Respiración: 3,2 s.
- Brillo de los títulos: 6 s. Gema elegida: una vuelta cada 3,2 s (ángulo registrado con `@property --gem-a`). Destello de los botones `diamond` y `rose`: 4,6 s.
- `prefers-reduced-motion: reduce` deja plasma, latido, respiración, brillo y destellos en reposo; el estado se sigue leyendo por color y forma.
- `forced-colors`: bordes y gemas pasan a colores del sistema (`chosen` rellena, `calling` solo contorno), los títulos con luz vuelven al color de texto y el aviso de seguridad y los botones nuevos usan colores del sistema.

## Accesibilidad (WCAG 2.2 AA)

- Texto sobre cristal ≥ 4.5:1; `--ink-faint` solo para notas secundarias de tamaño ≥ 14 px.
- Foco visible con anillo rosa de 2 px en todo control.
- Objetivos táctiles ≥ 44 px en todo control (`--ctl`), con 8 px o más entre vecinos.
- Cada botón de icono lleva `aria-label`; los conmutadores usan `aria-pressed`.
- Diálogos con foco atrapado y cierre con Escape.

## Voz

Segunda persona, frases cortas, sin exclamaciones. Los botones dicen lo que pasa: «Encender llama»,
«Corresponder», «Dar permiso», «Retirar». Los vacíos invitan: «Tu reservado está vacío. Crea la primera pieza.»
Amante y Amado, siempre con mayúscula inicial.

Se escribe para quien llega de nuevas: una idea por frase, palabras de la calle, y cada cosa explicada la primera vez
que aparece. Nombres fijos: «Las 33 experiencias» (nunca «Las 33» a secas), «Las Diosas» (las Amantes en conjunto y la
página `/diosas`), «Panel de control de Diosas» (el panel de la Amante, `/studio`). En Las Diosas se separa lo
documentado de la leyenda: la leyenda empieza por «Cuentan que…» o «Dicen que…».

## Control de calidad visual

`npm run screenshots` recorre todas las pantallas por rol en 390 px y 1440 px, falla con errores de
consola, HTTP ≥ 400 o desborde horizontal, y deja las capturas en `artifacts/screens`. Hay que mirarlas:
el script no ve una jerarquía rota. Procedimiento en `.claude/skills/design-qa`.

## El palacio de El Portal Rojo

- Otra casa: grupo de rutas `(palacio)`, sin la cabecera ni la barra de la app. Cabecera propia `PalaceBar` (`pal-bar`) con la marca en rojo fuego y «Salir del palacio».
- Paleta solo dentro de `.palacio`: `--gold #f3cf7a`, `--gold-hi #fff1c4`, `--gold-deep #b07a1e`, `--crimson #c1001f`, fondo `#0d0204`. `--glass-fill` y `--glass-edge` se redefinen ahí: todo pliegue es terciopelo con filo de oro.
- `pal-key`: el único botón de oro macizo (la llave de la puerta y las acciones mayores). `pal-card`: tarjeta interior. `pal-rule`: filete de oro con rombo.
- Títulos de sala: `Fold shine="diamante"` (rosa diamante de plasma, late despacio). El nombre «El Portal Rojo» sigue en `fuego`. Pliegues anidados sin luz propia, para que la jerarquía se lea.
- La puerta (`palace.module.css`, `.gate`): imagen a sangre, velo oscuro donde va el texto. En ancho la imagen ocupa el 74 % superior y el texto va sobre los escalones.
- La llegada (`.arrival`): vídeo a pantalla completa, botón «Saltar», y al terminar un destello rojo de 1,1 s. Respeta `prefers-reduced-motion` y «ahorro de datos».
- La cámara (`.viewfinder`): visor 16:9 que nunca desborda; estado «Grabando» con reloj.

