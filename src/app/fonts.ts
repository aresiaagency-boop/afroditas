import localFont from "next/font/local";

/**
 * Precarga de las fuentes que se ven nada más abrir cualquier pantalla.
 *
 * `globals.css` sigue declarando las familias de `@fontsource-variable` con todos sus alfabetos, pero el
 * navegador no descubre esas fuentes hasta que descarga y aplica la hoja de estilos: el texto salía con la
 * fuente del sistema y cambiaba casi un segundo después. Aquí se declaran los mismos archivos del alfabeto
 * latino (el que usa la interfaz) con `next/font`, que los anuncia en el `<head>` para que bajen a la vez
 * que el CSS. Van delante en `--font-sans` y `--font-display`; lo que no cubran (otros alfabetos) lo sigue
 * sirviendo la familia de siempre, bajo demanda.
 *
 * Sin fuente de respaldo ajustada (`adjustFontFallback: false`): se colaría por delante de esas familias.
 */
export const sansLatin = localFont({
  src: "../../node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-sans-latin",
  adjustFontFallback: false,
});

export const displayLatin = localFont({
  src: [
    { path: "../../node_modules/@fontsource-variable/bodoni-moda/files/bodoni-moda-latin-wght-normal.woff2", weight: "400 900", style: "normal" },
    { path: "../../node_modules/@fontsource-variable/bodoni-moda/files/bodoni-moda-latin-wght-italic.woff2", weight: "400 900", style: "italic" },
  ],
  display: "swap",
  variable: "--font-display-latin",
  adjustFontFallback: false,
});

/** La monoespaciada (rótulos pequeños y cifras) también se ve arriba, pero pesa poco en la página: se declara sin precarga. */
export const monoLatin = localFont({
  src: "../../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-mono-latin",
  preload: false,
  adjustFontFallback: false,
});
