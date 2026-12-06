import type { Metadata } from "next";
import { DiamondCard, DiamondDashboard, DiamondStat } from "@/components/diamond";
import { ReportButtons, UserButtons } from "@/components/studio/admin-actions";
import { requireRole } from "@/lib/auth/session";
import { integrationStatuses } from "@/lib/integrations/registry";
import { getAdminOverview } from "@/lib/repos/admin";
import { timeAgo } from "@/lib/types";
import { requestNow } from "@/lib/now";

export const metadata: Metadata = { title: "Administración" };

const REASON: Record<string, string> = {
  minor_suspected: "Posible menor de edad",
  coercion: "Indicios de coacción",
  non_consensual: "Sin consentimiento",
  spam: "Spam o estafa",
  impersonation: "Suplantación",
  other: "Otro motivo",
};
const TARGET: Record<string, string> = { post: "Publicación", comment: "Comentario", profile: "Perfil", message: "Mensaje" };
const ROLE: Record<string, string> = { admin: "Administración", professional: "Amante", member: "Amado" };
const URGENT = new Set(["minor_suspected", "coercion", "non_consensual"]);
const STATE_TONE = { conectada: "ok", simulación: "warn", deshabilitada: undefined } as const;

export default async function AdminPage() {
  await requireRole("admin");
  const { counts, reports, users, audit, outbox, ai } = await getAdminOverview();
  const integrations = integrationStatuses();
  const now = requestNow();
  const open = reports.filter((r) => r.status === "open");

  return (
    <>
      <p className="eyebrow">Administración</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">
        Sala de <span className="display-italic plasma-text">control</span>
      </h1>

      <DiamondDashboard className="mt-6">
        <DiamondStat className="md:col-span-3" label="Denuncias abiertas" value={counts?.open_reports ?? 0} detail="Las graves van primero" live={(counts?.open_reports ?? 0) > 0} />
        <DiamondStat className="md:col-span-3" label="Amantes" value={counts?.pros ?? 0} detail={`${counts?.unverified ?? 0} sin verificar`} />
        <DiamondStat className="md:col-span-3" label="Amados" value={counts?.members ?? 0} detail={`${counts?.posts ?? 0} publicaciones activas`} />
        <DiamondStat className="md:col-span-3" label="IA este mes" value={ai?.calls ?? 0} detail={`${ai?.tokens ?? 0} tokens · ${((ai?.cost ?? 0) / 1_000_000).toFixed(2)} USD`} />

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-7" aria-labelledby="mod-h" plasma={open.length ? "live" : "quiet"}>
          <h2 id="mod-h" className="display text-2xl">Moderación</h2>
          {open.length === 0 ? (
            <p className="py-6 text-sm text-[var(--ink-soft)]">No hay denuncias abiertas.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {open.map((r) => (
                <li key={r.id} className="rounded-2xl p-3 ring-1 ring-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {URGENT.has(r.reason) && <span className="ld-chip" data-tone="live">Urgente</span>}
                      {REASON[r.reason] ?? r.reason}
                      <span className="font-normal text-[var(--ink-faint)]">· {TARGET[r.target_type]} · {timeAgo(new Date(r.created_at).toISOString(), now)}</span>
                    </p>
                    <ReportButtons id={r.id} />
                  </div>
                  {r.detail && <p className="mt-1.5 text-sm text-[var(--ink-soft)]">«{r.detail}» — @{r.reporter}</p>}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-[var(--ink-faint)]">
            Posible menor o coacción: retira el contenido, conserva las pruebas y sigue el protocolo de SECURITY.md (aviso a las autoridades competentes).
          </p>
        </DiamondCard>

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-5" aria-labelledby="int-h">
          <h2 id="int-h" className="display text-2xl">Integraciones</h2>
          <ul className="mt-3 grid gap-2.5">
            {integrations.map((i) => (
              <li key={i.key} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold leading-tight">{i.name}</p>
                  <p className="text-xs text-[var(--ink-soft)]">{i.detail}</p>
                </div>
                <span className="ld-chip flex-none capitalize" data-tone={STATE_TONE[i.state]}>{i.state}</span>
              </li>
            ))}
          </ul>
          <p className="data mt-4 text-xs text-[var(--ink-soft)]">
            Eventos n8n: {outbox.length === 0 ? "ninguno todavía" : outbox.map((o) => `${o.n} ${o.status}`).join(" · ")}
          </p>
        </DiamondCard>

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-8" aria-labelledby="users-h">
          <h2 id="users-h" className="display text-2xl">Usuarios</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="eyebrow">
                <tr>
                  <th scope="col" className="py-2 font-medium">Alias</th>
                  <th scope="col" className="py-2 font-medium">Perfil</th>
                  <th scope="col" className="py-2 font-medium">Estado</th>
                  <th scope="col" className="py-2 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-white/10">
                    <td className="py-2.5">
                      <span className="font-semibold">{u.display_name}</span>
                      <span className="block text-xs text-[var(--ink-soft)]">@{u.alias}</span>
                    </td>
                    <td className="py-2.5">{ROLE[u.role]}</td>
                    <td className="py-2.5">
                      <span className="flex flex-wrap gap-1.5">
                        <span className="ld-chip" data-tone={u.status === "active" ? undefined : "warn"}>{u.status === "active" ? "Activa" : "Suspendida"}</span>
                        {u.role === "professional" && <span className="ld-chip" data-tone={u.verified ? "ok" : "warn"}>{u.verified ? "Verificada" : "Sin verificar"}</span>}
                        {u.ultravip && <span className="ld-chip" data-tone="ok">ULTRAVIP</span>}
                      </span>
                    </td>
                    <td className="py-2.5">{u.role !== "admin" && <UserButtons id={u.id} status={u.status} canVerify={u.role === "professional" && !u.verified} ultravip={u.role === "member" ? u.ultravip : undefined} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DiamondCard>

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-4" aria-labelledby="audit-h">
          <h2 id="audit-h" className="display text-2xl">Auditoría</h2>
          <ol className="mt-3 grid gap-3">
            {audit.map((a) => (
              <li key={a.id} className="text-sm">
                <p className="data">
                  {a.action} <span className="text-[var(--ink-faint)]">· {timeAgo(new Date(a.created_at).toISOString(), now)}</span>
                </p>
                <p className="break-words text-[var(--ink-soft)]">
                  {a.actor ? `@${a.actor}` : "sistema"} → {a.target}
                </p>
              </li>
            ))}
          </ol>
        </DiamondCard>
      </DiamondDashboard>
    </>
  );
}
