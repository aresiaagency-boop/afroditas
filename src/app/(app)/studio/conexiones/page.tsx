import type { Metadata } from "next";
import { DiamondCard, ShineTitle } from "@/components/diamond";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { getSocialConnections } from "@/lib/repos/studio";

export const metadata: Metadata = { title: "Redes conectadas" };

const PROVIDERS: Record<string, { name: string; ready: boolean; note: string }> = {
  instagram: { name: "Instagram", ready: !!env.metaAppId, note: "No admite desnudos ni oferta de servicios sexuales. Publica solo material apto." },
  facebook: { name: "Facebook", ready: !!env.metaAppId, note: "Mismas normas que Instagram." },
  tiktok: { name: "TikTok", ready: !!env.tiktokClientKey, note: "No admite contenido sexual. Úsalo para piezas de marca personal." },
  pinterest: { name: "Pinterest", ready: !!env.pinterestAppId, note: "No admite contenido adulto. Úsalo para moodboards y estilo." },
};
const STATUS: Record<string, { label: string; tone?: string }> = {
  connected: { label: "Conectada", tone: "ok" },
  expired: { label: "Permiso caducado", tone: "warn" },
  revoked: { label: "Permiso revocado", tone: "warn" },
  disconnected: { label: "Sin conectar" },
};

export default async function ConnectionsPage() {
  const viewer = await requireRole("professional");
  const connections = await getSocialConnections(viewer.id);

  return (
    <>
      <ShineTitle tone="diosa" className="text-5xl sm:text-6xl">
        Redes <span className="display-italic">conectadas</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Aquí conectas tus propias cuentas de Instagram, TikTok y otras redes. Se hace con el permiso oficial de cada red: AFRODITAS nunca
        te pide la contraseña. Y solo se publica lo que tú apruebes.
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {connections.map((c) => {
          const p = PROVIDERS[c.provider];
          if (!p) return null;
          return (
            <DiamondCard key={c.provider} as="li" className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="display text-2xl">{p.name}</h2>
                <span className="ld-chip" data-tone={STATUS[c.status]?.tone}>{STATUS[c.status]?.label ?? c.status}</span>
              </div>
              {c.handle && <p className="mt-1 text-[var(--ink-soft)]">@{c.handle}</p>}
              <p className="mt-3 text-sm text-[var(--ink-soft)]">{p.note}</p>
              <button className="ld-btn mt-4" data-size="sm" disabled aria-describedby={`why-${c.provider}`}>
                Conectar {p.name}
              </button>
              <p id={`why-${c.provider}`} className="mt-2 text-xs text-[var(--ink-faint)]">
                {p.ready
                  ? "Casi lista: falta que esta red revise y apruebe los permisos de AFRODITAS. Hasta entonces no se puede conectar."
                  : "Todavía no se puede conectar: falta dar de alta AFRODITAS en esta red."}
              </p>
            </DiamondCard>
          );
        })}
      </ul>
    </>
  );
}
