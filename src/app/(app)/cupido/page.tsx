import type { Metadata } from "next";
import Link from "next/link";
import { ShineTitle } from "@/components/diamond";
import { AgreementExplainer } from "@/components/redoor/agreement-explainer";
import { CupidPanel } from "@/components/redoor/cupid-panel";
import { requireRole } from "@/lib/auth/session";
import { redoorAccess } from "@/lib/repos/redoor";

export const metadata: Metadata = { title: "Cupido" };

export default async function CupidPage() {
  const viewer = await requireRole("member");
  const access = await redoorAccess(viewer.id);

  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Cupido · asistente de IA</p>
      <ShineTitle tone="amado" className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        Dale forma a tu idea
      </ShineTitle>
      <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
        Escribe lo que te ronda la cabeza y marca hasta dónde quieres llegar. Cupido te ayuda a enfocarla: te propone tres formas de llevarla
        a cabo, las preguntas que conviene hacerse y un borrador para abrir la conversación.
      </p>
      <p className="mt-2 max-w-xl text-sm text-[var(--ink-faint)]">
        Cupido es una IA: propone y tú decides. No escribe a nadie, no guarda tu idea y no habla de precios ni de citas. Según la práctica,
        antes de hacerla hace falta un acuerdo firmado por los dos.
      </p>

      <div className="mt-8">
        <CupidPanel ultravip={!!access?.open} />
      </div>

      <div className="mt-8 grid gap-3">
        <AgreementExplainer />
      </div>

      <p className="mt-6 flex flex-wrap gap-2.5">
        <Link href="/afinidades" className="ld-btn" data-variant="ghost" data-size="sm">
          Las 33 experiencias
        </Link>
        <Link href="/portal-rojo" className="ld-btn" data-variant="ghost" data-size="sm">
          <span className="shine shine-fuego">El Portal Rojo</span>
        </Link>
      </p>
    </div>
  );
}
