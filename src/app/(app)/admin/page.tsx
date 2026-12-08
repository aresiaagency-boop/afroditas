import type { Metadata } from "next";
import Link from "next/link";
import { DiamondCard, DiamondDashboard, DiamondStat } from "@/components/diamond";
import { PlanRequestButtons, ReportButtons, UserButtons } from "@/components/studio/admin-actions";
import { formatEuros, getPlan, withVat } from "@/lib/billing/plans";
import { requireRole } from "@/lib/auth/session";
import { integrationStatuses } from "@/lib/integrations/registry";
import { getAdminOverview } from "@/lib/repos/admin";
import { listOpenRequests } from "@/lib/repos/billing";
import { listAllCommissions } from "@/lib/repos/commissions";
import { PayCommissionButton } from "@/components/billing/commission-forms";
import { RedMediaButtons } from "@/components/palace/admin-vault";
import { listAllRedMedia } from "@/lib/repos/redvault";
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
  const [planRequests, commissions, redMedia] = await Promise.all([listOpenRequests(), listAllCommissions(), listAllRedMedia()]);
  const now = requestNow();
  const open = reports.filter((r) => r.status === "open");

  return (
    <>
      <p className="eyebrow">Administración</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">
        Sala de <span className="display-italic plasma-text">control</span>
      </h1>
      <p className="ld-actions mt-5">
        <Link href="/admin/direccion" className="ld-btn" data-size="sm">
          Dirección · cómo va la plataforma
        </Link>
        <Link href="/admin/finanzas" className="ld-btn" data-size="sm">
          Finanzas · planes, cobros y pagos
        </Link>
        <Link href="/admin/facturacion" className="ld-btn" data-size="sm">
          Facturación · cobros, facturas e IVA
        </Link>
        <Link href="/admin/templos" className="ld-btn" data-size="sm">
          Templos · alta, afiliación y ayuda
        </Link>
        <Link href="/admin/publicidad" className="ld-btn" data-size="sm">
          Publicidad · campañas y mercado
        </Link>
      </p>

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
                    <p className="flex min-w-0 flex-wrap items-center gap-2 font-semibold">
                      {URGENT.has(r.reason) && <span className="ld-chip" data-tone="live">Urgente</span>}
                      {REASON[r.reason] ?? r.reason}
                      <span className="font-normal text-[var(--ink-faint)]">· {TARGET[r.target_type]} · {timeAgo(new Date(r.created_at).toISOString(), now)}</span>
                    </p>
                    <ReportButtons id={r.id} />
                  </div>
                  {r.detail && <p className="mt-1.5 text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">«{r.detail}» — @{r.reporter}</p>}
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
          <ul className="ld-stack mt-3">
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

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-12" aria-labelledby="plans-h" plasma={planRequests.length ? "live" : "quiet"}>
          <h2 id="plans-h" className="display text-2xl">Solicitudes de paquete</h2>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Quien pide un paquete espera aquí. Actívalo cuando hayas confirmado el pago; dura 30 días.
          </p>
          {planRequests.length === 0 ? (
            <p className="py-4 text-sm text-[var(--ink-soft)]">No hay solicitudes abiertas.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {planRequests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 ring-1 ring-white/10">
                  <p className="min-w-0">
                    <span className="font-semibold [overflow-wrap:anywhere]">{r.displayName}</span>{" "}
                    <span className="text-[var(--ink-faint)] [overflow-wrap:anywhere]">@{r.alias}</span>
                    <span className="block text-sm text-[var(--ink-soft)]">
                      {r.plan.name} · {formatEuros(r.plan.monthlyCents)} + IVA al mes ({formatEuros(withVat(r.plan.monthlyCents))} con IVA)
                    </span>
                  </p>
                  <PlanRequestButtons requestId={r.id} userId={r.userId} plan={r.plan.id} />
                </li>
              ))}
            </ul>
          )}
        </DiamondCard>

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-12" aria-labelledby="com-h" plasma={commissions.some((c) => c.status === "payable") ? "live" : "quiet"}>
          <h2 id="com-h" className="display text-2xl">Comisiones de las Amantes</h2>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Hasta el 10 % del paquete que una Amante recomendó y el Amado confirmó. Solo se paga lo comprobado y con el plazo de espera cumplido.
          </p>
          {commissions.length === 0 ? (
            <p className="py-4 text-sm text-[var(--ink-soft)]">Todavía no hay comisiones.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {commissions.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 ring-1 ring-white/10" data-commission={c.status}>
                  <p className="min-w-0">
                    <span className="data font-semibold">{formatEuros(c.amountCents)}</span> para <span className="font-semibold [overflow-wrap:anywhere]">{c.proName}</span>{" "}
                    <span className="text-[var(--ink-faint)] [overflow-wrap:anywhere]">@{c.proAlias}</span>
                    <span className="block text-sm text-[var(--ink-soft)]">
                      {c.plan.name} de @{c.memberAlias} · {(c.rateBps / 100).toLocaleString("es-ES")} % de {formatEuros(c.baseCents)} ·{" "}
                      {c.intact ? "huella comprobada" : "EL REGISTRO NO COINCIDE CON SU HUELLA"}
                    </span>
                  </p>
                  {c.status === "payable" ? (
                    <PayCommissionButton commissionId={c.id} label={`${formatEuros(c.amountCents)} a ${c.proName}`} />
                  ) : (
                    <span className="ld-chip" data-tone={c.status === "paid" ? "ok" : c.status === "verified" ? "warn" : undefined}>
                      {c.status === "paid" ? "Pagada" : c.status === "verified" ? "En plazo de espera" : "Anulada"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DiamondCard>

        <DiamondCard className="p-5 md:col-span-6" aria-labelledby="vault-h">
          <h2 id="vault-h" className="display text-2xl">La Bóveda Roja</h2>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Material de El Portal Rojo. Puedes cambiar un título, ocultar una pieza (con motivo) o borrarla. Lo que su dueña retiró no se puede devolver a la vista. Hoy
            solo hay fichas: la casa aún no guarda archivos.
          </p>
          {redMedia.length === 0 ? (
            <p className="py-4 text-sm text-[var(--ink-soft)]">Todavía no hay piezas.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {redMedia.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 ring-1 ring-white/10" data-red-media={m.status}>
                  <p className="min-w-0">
                    <span className="font-semibold [overflow-wrap:anywhere]">{m.title}</span>
                    <span className="block text-sm text-[var(--ink-soft)]">
                      de @{m.proAlias}
                      {m.withAlias ? ` con @${m.withAlias}` : ""} · {Math.floor(m.durationS / 60)}:{String(m.durationS % 60).padStart(2, "0")} ·{" "}
                      {m.status === "active" ? `la ${m.viewers === 1 ? "ve 1 persona" : `ven ${m.viewers} personas`}` : m.status === "hidden" ? `oculta: ${m.hiddenReason}` : "retirada por quien aparece"}
                    </span>
                  </p>
                  <RedMediaButtons id={m.id} title={m.title} status={m.status} />
                </li>
              ))}
            </ul>
          )}
        </DiamondCard>

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-8" aria-labelledby="users-h">
          <h2 id="users-h" className="display text-2xl">Usuarios</h2>
          {/* Lista en vez de tabla: en móvil cada persona ocupa dos líneas (quién y qué es; estado y acciones) y nada obliga a deslizar de lado. */}
          <div className="eyebrow mt-3 hidden grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1.3fr)] gap-x-3 pb-2 md:grid" aria-hidden="true">
            <span>Alias</span>
            <span>Perfil</span>
            <span>Estado</span>
            <span className="text-right">Acciones</span>
          </div>
          <ul className="max-md:mt-1">
            {users.map((u) => (
              <li
                key={u.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t border-white/10 py-3 text-sm max-md:first:border-t-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1.3fr)]"
              >
                <p className="min-w-0">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{u.display_name}</span>
                  <span className="block text-xs text-[var(--ink-soft)] [overflow-wrap:anywhere]">@{u.alias}</span>
                </p>
                <p className="max-md:text-right">
                  <span className="sr-only">Perfil: </span>
                  {ROLE[u.role]}
                </p>
                {/* Móvil: estado y acciones en la segunda línea, de borde a borde; si no caben juntos, las acciones bajan. Desde `md` son dos columnas más. */}
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 md:contents">
                  <p className="flex min-w-0 flex-wrap gap-2">
                    <span className="sr-only">Estado: </span>
                    <span className="ld-chip" data-tone={u.status === "active" ? undefined : "warn"}>{u.status === "active" ? "Activa" : "Suspendida"}</span>
                    {u.role === "professional" && <span className="ld-chip" data-tone={u.verified ? "ok" : "warn"}>{u.verified ? "Verificada" : "Sin verificar"}</span>}
                    {u.plan && <span className="ld-chip" data-tone="ok">{getPlan(u.plan)?.name ?? u.plan}</span>}
                  </p>
                  <div className="ml-auto md:justify-self-end">{u.role !== "admin" && <UserButtons id={u.id} status={u.status} canVerify={u.role === "professional" && !u.verified} role={u.role} plan={u.plan} />}</div>
                </div>
              </li>
            ))}
          </ul>
        </DiamondCard>

        <DiamondCard className="p-5 md:col-span-6 lg:col-span-4" aria-labelledby="audit-h">
          <h2 id="audit-h" className="display text-2xl">Auditoría</h2>
          <ol className="mt-3 grid gap-3">
            {audit.map((a) => (
              <li key={a.id} className="text-sm">
                <p className="data [overflow-wrap:anywhere]">
                  {a.action} <span className="text-[var(--ink-faint)]">· {timeAgo(new Date(a.created_at).toISOString(), now)}</span>
                </p>
                <p className="text-[var(--ink-soft)] [overflow-wrap:anywhere]">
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
