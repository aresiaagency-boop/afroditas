import type { Metadata } from "next";
import Link from "next/link";
import { Fold, ShineTitle } from "@/components/diamond";
import { AffiliateForm, DeleteEventButton, EventForm, HelpButtons, ReceptionCodeForm, SuspendButton, TempleForm } from "@/components/temples/admin-forms";
import { AffiliationSummary } from "@/components/temples/network";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/now";
import { listAllTemples, listHelpRequests, type AdminTemple } from "@/lib/repos/temples";
import { fmtEvent, fmtLong } from "@/lib/temples/format";
import { EVENT_RANK_LABEL, madridToday, POLICE_LINE } from "@/lib/temples/network";
import { timeAgo } from "@/lib/types";

export const metadata: Metadata = { title: "Dirección · Templos" };

const STATUS: Record<AdminTemple["status"], { label: string; tone?: "ok" | "warn" }> = {
  pending: { label: "Pendiente de afiliar", tone: "warn" },
  affiliated: { label: "Afiliado", tone: "ok" },
  suspended: { label: "Suspendido" },
};

export default async function AdminTemplesPage() {
  await requireRole("admin");
  const [temples, help] = await Promise.all([listAllTemples(), listHelpRequests()]);
  const now = requestNow();
  const open = help.filter((h) => h.status === "open");
  const minDate = `${madridToday()}T00:00`;

  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">
        <Link href="/admin" className="underline-offset-4 hover:underline">
          Administración
        </Link>{" "}
        · Dirección
      </p>
      <ShineTitle tone="plasma" className="mt-3 text-4xl leading-[1.04] sm:text-5xl">
        Templos
      </ShineTitle>
      <p className="mt-4 max-w-xl text-[var(--ink-soft)]">
        Aquí se dan de alta y se cuidan los espacios afiliados: su ficha, su afiliación, su código de recepción y sus eventos. La casa
        gestiona el local, no a las personas: la presencia de una Amante la anuncia y la quita ella, y desde aquí no se puede tocar.
      </p>
      <p className="ld-actions mt-5">
        <Link href="/admin/direccion" className="ld-btn" data-size="sm">
          Panel de dirección
        </Link>
        <Link href="/templos" className="ld-btn" data-variant="ghost" data-size="sm">
          Ver la red
        </Link>
      </p>

      <div className="ld-stack mt-7">
        <Fold open={open.length > 0} tone={open.length ? "ferrari" : "lilac"} title="Peticiones de ayuda" hint={open.length ? "Hay peticiones sin atender: es lo primero" : "Canal confidencial de las Amantes. Ninguna sin atender"} value={open.length}>
          {help.length === 0 ? (
            <p className="text-[var(--ink-soft)]">No ha llegado ninguna petición.</p>
          ) : (
            <ul className="grid gap-3" data-help-inbox>
              {help.map((h) => (
                <li key={h.id} className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10" data-help={h.status}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex min-w-0 flex-wrap items-center gap-2 font-semibold">
                      {h.urgent && (
                        <span className="ld-chip" data-tone="live">
                          Urgente
                        </span>
                      )}
                      <span className="[overflow-wrap:anywhere]">{h.displayName ?? "Cuenta eliminada"}</span>
                      {h.alias && <span className="font-normal text-[var(--ink-faint)] [overflow-wrap:anywhere]">@{h.alias}</span>}
                    </p>
                    <span className="ld-chip" data-tone={h.status === "open" ? "warn" : h.status === "attended" ? "ok" : undefined}>
                      {h.status === "open" ? "Sin atender" : h.status === "attended" ? "Atendida" : "Descartada"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-faint)]">
                    {h.templeName ? `${h.templeName} · ${h.templeCity}` : "Sin Templo indicado"} · {timeAgo(h.createdAt, now)}
                  </p>
                  <p className="mt-2 max-w-[66ch] text-[var(--ink-soft)] [overflow-wrap:anywhere]">«{h.message}»</p>
                  {h.status === "open" && (
                    <div className="mt-3">
                      <HelpButtons requestId={h.id} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 max-w-[66ch] text-xs text-[var(--ink-faint)]">
            No avises al Templo ni a la cuenta señalada. Con indicios de trata o de que alguien no puede irse: conserva las pruebas, sigue el protocolo de
            SECURITY.md y llama a la Policía Nacional, {POLICE_LINE.phone} ({POLICE_LINE.email}). «Atendida» resta puntos al Templo ligado;
            «Descartar», no.
          </p>
        </Fold>

        <Fold tone="pink" title="Dar de alta un Templo" hint="Nace pendiente: no aparece para nadie hasta que se afilia">
          <TempleForm />
        </Fold>
      </div>

      <h2 className="eyebrow mt-9">Templos · {temples.length}</h2>
      <div className="ld-stack mt-3">
        {temples.map((t) => (
          <Fold key={t.id} tone={t.status === "pending" ? "ferrari" : "lilac"} title={<span className="display text-2xl">{t.name}</span>} hint={`${t.city} · ${STATUS[t.status].label}`} value={t.status === "affiliated" ? t.trust.score : "—"}>
            <div className="grid gap-6" data-admin-temple={t.slug} data-status={t.status}>
              <p className="flex flex-wrap gap-2">
                <span className="ld-chip" data-tone={STATUS[t.status].tone}>
                  {STATUS[t.status].label}
                </span>
                <span className="ld-chip">{t.livePresences === 1 ? "1 presencia anunciada" : `${t.livePresences} presencias anunciadas`}</span>
                <span className="ld-chip">{t.stamps === 1 ? "1 sello" : `${t.stamps} sellos`}</span>
                <span className="ld-chip">{t.houseSize === 1 ? "1 Amante en la casa" : `${t.houseSize} Amantes en la casa`}</span>
                {t.ownerAlias && (
                  <span className="ld-chip !whitespace-normal" data-tone={t.houseTerms ? "ok" : "warn"} data-temple-owner={t.ownerAlias}>
                    Cuenta propia: @{t.ownerAlias} · {t.houseTerms ? "compromiso aceptado" : "falta que acepte el compromiso"}
                  </span>
                )}
              </p>

              <section aria-label={`Ficha de ${t.name}`}>
                <h3 className="eyebrow pb-3">Ficha</h3>
                <TempleForm temple={{ id: t.id, name: t.name, city: t.city, zone: t.zone, description: t.description, hours: t.hours, spaces: t.spaces, houseRules: t.houseRules, contact: t.contact }} />
              </section>

              <section aria-label={`Afiliación de ${t.name}`}>
                <h3 className="eyebrow pb-3">Afiliación</h3>
                {t.status === "affiliated" && t.affiliation ? (
                  <>
                    <p className="text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">
                      Código {t.affiliation.version}, aceptado el {fmtLong(t.affiliation.acceptedAt)} por: {t.affiliation.signer}.
                    </p>
                    <p className="mt-2">
                      <span className="ld-chip" data-tone={t.affiliation.intact ? "ok" : "live"}>
                        {t.affiliation.intact ? "Huella comprobada" : "La huella no coincide con el texto de hoy"}
                      </span>
                    </p>
                    <p className="data mt-2 break-all text-xs text-[var(--ink-faint)]" data-admin-hash>
                      {t.affiliation.sha256}
                    </p>
                    <div className="mt-3">
                      <SuspendButton templeId={t.id} name={t.name} />
                    </div>
                  </>
                ) : (
                  <>
                    <p className="pb-3 text-sm text-[var(--ink-soft)]">
                      {t.status === "suspended" ? "Suspendido: no sale en la red. Para que vuelva, su responsable tiene que aceptar el código otra vez." : "Antes de afiliar, apunta quién es el responsable y guarda la ficha."}
                    </p>
                    <AffiliationSummary />
                    <div className="mt-4">
                      <AffiliateForm templeId={t.id} again={t.status === "suspended"} />
                    </div>
                  </>
                )}
              </section>

              <section aria-label={`Código de recepción de ${t.name}`}>
                <h3 className="eyebrow pb-3">Código de recepción</h3>
                <p className="text-sm text-[var(--ink-soft)]">
                  Ahora: <span className="data text-[var(--ink)]" data-reception-code>{t.receptionCode}</span>. Lo dice la recepción al Amado para sellar su pasaporte. Cámbialo si se ha corrido la voz.
                </p>
                <div className="mt-3">
                  <ReceptionCodeForm templeId={t.id} />
                </div>
              </section>

              <section aria-label={`Eventos de ${t.name}`}>
                <h3 className="eyebrow pb-3">Eventos · {t.events.length}</h3>
                {t.events.length > 0 && (
                  <ul className="mb-4 grid gap-2.5">
                    {t.events.map((e) => (
                      <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                        <p className="min-w-0 [overflow-wrap:anywhere]">
                          <strong>{e.title}</strong>
                          <span className="block text-sm text-[var(--ink-soft)]">
                            {fmtEvent(e.startsAt)} · {EVENT_RANK_LABEL[e.minRank]}
                          </span>
                        </p>
                        <DeleteEventButton eventId={e.id} title={e.title} />
                      </li>
                    ))}
                  </ul>
                )}
                <EventForm templeId={t.id} minDate={minDate} />
                <p className="mt-3 text-xs text-[var(--ink-faint)]">Un evento es un anuncio de la casa: sin precio, sin reserva y sin lista de asistentes.</p>
              </section>
            </div>
          </Fold>
        ))}
      </div>
    </div>
  );
}
