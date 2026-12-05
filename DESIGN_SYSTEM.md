# Liquid Diamond · sistema de diseño

Cristal líquido tallado sobre obsidiana, con borde de plasma vivo. Interfaz de joyería: pocas piezas,
mucho aire, un solo gesto fuerte por pantalla.

## Tokens (`src/app/globals.css`)

| Token | Valor | Uso |
|---|---|---|
| `--color-ferrari` | `#FF2800` | Coincidencia, urgencia, lo que late |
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

## Componentes (`src/components/diamond`)

`LiquidDiamondButton` / `LiquidDiamondLink` · `LivingPlasmaBorder` · `DiamondCard` · `GlassModal` ·
`PlasmaInput` / `PlasmaTextarea` / `PlasmaSelect` · `FloatingDock` · `DiamondAvatar` · `DiamondGallery` ·
`LiquidSearch` · `PlasmaToggle` · `GlassNotificationProvider` + `useNotify` · `DiamondDashboard` /
`DiamondStat` · `JewelArt` (portadas generadas) · `Fold` · `IshtarStar` (emblema, en `shell/`).

## Plegar y desplegar: `Fold`

Regla de la casa: **cada bloque de información es una línea que respira y se abre cuando la tocas.**

```tsx
<Fold title="Agenda" hint="Siguiente: sáb, 21:00" value={4} tone="pink">…</Fold>
```

- Es un `<details>` nativo: funciona con teclado y sin JavaScript.
- Cerrado muestra título, una línea de resumen (`hint`) y una cifra (`value`). Con eso debe bastar para decidir si abrirlo.
- El punto `ld-beat` respira despacio; el tono dice el estado: `ferrari` hay algo que te espera, `pink` normal, `lilac` en calma.
- `name` agrupa paneles que se cierran entre sí (acordeón).
- Como mucho un `Fold` abierto por defecto en cada pantalla.

## Las 33: gemas y latido

| Clase | Qué es |
|---|---|
| `.ld-gem[data-state]` | Una gema por experiencia. `shared` rojo Ferrari que late · `theirs` lila, ella ofrece · `mine` contorno rosa, solo tú · `none` apagada |
| `.ld-heartbeat` | Doble latido (sístole-diástole) escalonado por `--i`: las coincidencias no laten a la vez, se propagan |
| `.ld-ember` | Halo Ferrari que respira, para la cifra de coincidencias y las etiquetas compartidas |
| `.ld-xp[data-on]` | Fila de experiencia en `/afinidades`; encendida gana borde de plasma |
| `.ld-xp-toggle[aria-pressed]` | Botón de llama: encender / apagar |
| `.ld-story` | Relato con capitular Bodoni |

El rojo Ferrari con latido significa **coincidencia** y nada más. Si todo late, nada atrae.

`Constellation` muestra siempre las 33, agrupadas por universo, con `role="img"` y la etiqueta
«N coincidencias de 33». `AffinityList` las nombra y añade una leyenda; el estado no depende solo del color:
forma (relleno, contorno, apagada) y texto oculto para lectores de pantalla.

## Movimiento

- Plasma del borde: gira despacio (7–11 s). Latido: 1,5 s, escalonado 70 ms por gema. Respiración: 3,2 s.
- `prefers-reduced-motion: reduce` deja plasma, latido y respiración en reposo; el estado se sigue leyendo por color y forma.
- `forced-colors`: bordes y gemas pasan a colores del sistema.

## Accesibilidad (WCAG 2.2 AA)

- Texto sobre cristal ≥ 4.5:1; `--ink-faint` solo para notas secundarias de tamaño ≥ 14 px.
- Foco visible con anillo rosa de 2 px en todo control.
- Objetivos táctiles ≥ 44 px en el dock y en los botones de llama.
- Cada botón de icono lleva `aria-label`; los conmutadores usan `aria-pressed`.
- Diálogos con foco atrapado y cierre con Escape.

## Voz

Segunda persona, frases cortas, sin exclamaciones. Los botones dicen lo que pasa: «Encender llama»,
«Corresponder», «Dar permiso», «Retirar». Los vacíos invitan: «Tu reservado está vacío. Crea la primera pieza.»
Amante y Amado, siempre con mayúscula inicial.

## Control de calidad visual

`npm run screenshots` recorre todas las pantallas por rol en 390 px y 1440 px, falla con errores de
consola, HTTP ≥ 400 o desborde horizontal, y deja las capturas en `artifacts/screens`. Hay que mirarlas:
el script no ve una jerarquía rota. Procedimiento en `.claude/skills/design-qa`.
