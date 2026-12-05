"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { confirmAdult } from "@/app/actions";
import { GlassModal, LiquidDiamondButton } from "@/components/diamond";
import { IshtarStar } from "./ishtar-star";

/** Declaración de mayoría de edad. No sustituye a la verificación independiente de las profesionales. */
export function AgeGate({ open }: { open: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <GlassModal open={open} onClose={() => {}} title="Solo para adultos" dismissible={false}>
      <div className="mb-4 flex items-center gap-4">
        <IshtarStar size={76} />
        <p className="eyebrow leading-relaxed">
          AFRODITAS
          <br />
          Ishtar · El deseo intenso
        </p>
      </div>
      <p className="text-[var(--ink-soft)]">
        AFRODITAS muestra contenido erótico y sexual explícito, y perfiles de Amantes que ofrecen experiencias eróticas y de compañía. Para entrar
        debes tener 18 años o más y ser mayor de edad en tu país.
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <LiquidDiamondButton
          variant="primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await confirmAdult();
              router.refresh();
            })
          }
        >
          Tengo 18 años o más
        </LiquidDiamondButton>
        <a className="ld-btn" data-variant="ghost" href="https://www.google.com" rel="noreferrer">
          Salir
        </a>
      </div>
      <p className="mt-5 text-xs text-[var(--ink-faint)]">
        Al entrar aceptas que este sitio está etiquetado como contenido restringido a adultos (RTA).
      </p>
    </GlassModal>
  );
}
