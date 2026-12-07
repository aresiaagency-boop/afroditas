import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Fold, ShineTitle } from "@/components/diamond";
import { googleConfigured } from "@/lib/auth/google";
import { hasPass } from "@/lib/auth/portal-pass";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Entrar en Tus Finanzas" };

/** La puerta de «Tus Finanzas»: el dinero se ve solo después de volver a identificarse. */
export default async function FinanceGatePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const viewer = await requireRole("professional");
  if (await hasPass("finanzas", viewer.id)) redirect("/studio/finanzas");
  const { error } = await searchParams;
  const google = googleConfigured();
  return (
    <div className="mx-auto max-w-2xl" data-finance-gate>
      <ShineTitle tone="diosa" className="text-5xl sm:text-6xl">
        Tus <span className="display-italic">Finanzas</span>
      </ShineTitle>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Aquí está tu dinero: lo que has ganado, lo que te deben, tus planes, tus pedidos y tus gastos. Por eso tiene su propia puerta: vuelve a identificarte
        para entrar. El pase dura media hora.
      </p>
      {error && (
        <p role="alert" className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn">
          {error}
        </p>
      )}
      <form action="/api/auth/finanzas" method="post" className="mt-6 grid gap-3">
        <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" data-finance-key>
          <span className="relative">{google ? "Volver a identificarme con Google" : "Entrar con mi cuenta"}</span>
        </button>
        {!google && (
          <p className="max-w-xl text-sm text-[var(--ink-faint)]">
            En esta demostración la cuenta de ejemplo no tiene contraseña: el pase se da a la sesión que ya tienes abierta.
          </p>
        )}
      </form>
      <div className="mt-8 grid gap-3">
        <Fold tone="lilac" title="Qué verás dentro" hint="Resumen en vivo, planes, pedidos, movimientos, gastos y guías">
          <ul className="grid max-w-[62ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]">
            <li>Lo ganado este mes, lo que está en espera, lo que ya se te puede pagar y lo cobrado.</li>
            <li>Tus planes de placer: contenido y servicios a distancia que ofreces tú, al precio que pones tú.</li>
            <li>Tus gastos y tu objetivo del mes. Solo los ves tú: dirección no los lee.</li>
          </ul>
        </Fold>
      </div>
    </div>
  );
}
