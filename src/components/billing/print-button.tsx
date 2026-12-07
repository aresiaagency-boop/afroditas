"use client";

/** Abre el diálogo de impresión del navegador: desde ahí se imprime o se guarda como PDF. */
export function PrintButton({ label = "Imprimir o guardar PDF" }: { label?: string }) {
  return (
    <button type="button" className="ld-btn" data-size="sm" onClick={() => window.print()}>
      {label}
    </button>
  );
}
