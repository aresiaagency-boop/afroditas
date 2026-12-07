/**
 * Esqueleto sobrio que se ve al instante al tocar la barra inferior, mientras el servidor prepara la
 * pantalla. No se anima ni promete contenido: un título y unas líneas del tamaño de un pliegue cerrado.
 * `data-skeleton` lo usan las mediciones de `scripts/perf.mjs` para saber cuándo llegó la pantalla de verdad.
 */
export function PageSkeleton({ shape = "list" }: { shape?: "list" | "feed" | "grid" }) {
  const bar = "rounded-full bg-white/[0.07]";
  const block = "rounded-3xl bg-white/[0.045] shadow-[inset_0_0_0_1px_rgb(255_244_252/0.07)]";
  return (
    <div data-skeleton={shape} role="status" aria-busy="true" className={shape === "feed" ? "mx-auto max-w-[34rem]" : shape === "list" ? "mx-auto max-w-3xl" : undefined}>
      <span className="sr-only">Cargando…</span>
      {shape !== "feed" && (
        <>
          <div className={`${bar} h-3 w-32`} />
          <div className={`${bar} mt-4 h-10 w-3/5`} />
          <div className={`${bar} mt-4 h-3 w-4/5`} />
        </>
      )}
      {shape === "feed" && (
        <div className="grid gap-6">
          <div className={`${block} h-24`} />
          <div className={`${block} aspect-[4/5]`} />
        </div>
      )}
      {shape === "list" && (
        <div className="mt-8 grid gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${block} h-14`} />
          ))}
        </div>
      )}
      {shape === "grid" && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${block} aspect-[4/5]`} />
          ))}
        </div>
      )}
    </div>
  );
}
