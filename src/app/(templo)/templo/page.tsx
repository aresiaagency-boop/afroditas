import type { Metadata } from "next";
import { Fold, ShineTitle } from "@/components/diamond";
import { EndMemberButton, HouseForm, HouseTermsForm, InviteForm, LogoForm } from "@/components/temples/house-forms";
import { TempleLogo } from "@/components/temples/temple-logo";
import { requireTemple } from "@/lib/auth/session";
import { myHouse, myTemple } from "@/lib/repos/house";
import { collaboratorMonths } from "@/lib/repos/morgan";
import { houseCommissions } from "@/lib/repos/temple-commissions";
import { TEMPLE_COMMISSION_BPS, TEMPLE_COMMISSION_HOLD_DAYS } from "@/lib/temples/commission";
import { HOUSE_TERMS, HOUSE_TERMS_VERSION, LOGO_MAX_BYTES, REINVITE_AFTER_DAYS } from "@/lib/temples/house";

export const metadata: Metadata = { title: "Tu Templo" };

const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
const cents = (n: number) => (n / 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthFmt = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });
const monthName = (m: string) => monthFmt.format(new Date(`${m}-15T12:00:00Z`));
const STATUS = {
  pending: { label: "Pendiente de Dirección", tone: "warn" },
  affiliated: { label: "En la red", tone: "ok" },
  suspended: { label: "Suspendido", tone: "live" },
} as const;
const MEMBER = {
  invited: { label: "Invitada: aún no ha contestado", tone: "warn" },
  active: { label: "Figura en la casa", tone: "ok" },
  declined: { label: "Dijo que no", tone: undefined },
  ended: { label: "Ya no figura", tone: undefined },
} as const;

/** El panel de la cuenta de un club: su ficha, su logotipo, su compromiso y las Amantes que han aceptado figurar en su casa. */
export default async function TemplePanelPage() {
  const viewer = await requireTemple();
  const [temple, house, months, shares] = await Promise.all([myTemple(viewer.id), myHouse(viewer.id), houseCommissions(viewer.id), collaboratorMonths(viewer.id)]);
  const owed = months.reduce((s, m) => s + m.pendingCents, 0);
  const active = house.filter((m) => m.status === "active");
  const invited = house.filter((m) => m.status === "invited");
  const past = house.filter((m) => m.status === "declined" || m.status === "ended");
  const steps = [
    { done: !!temple, text: "Dar de alta la ficha del club" },
    { done: !!temple?.terms, text: "Aceptar el compromiso de la casa" },
    { done: temple?.status === "affiliated", text: "Que Dirección compruebe titular y licencia y afilie el club" },
  ];

  return (
    <div data-temple-panel={temple?.status ?? "nuevo"}>
      <p className="eyebrow">Cuenta de Templo</p>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        {temple && <TempleLogo slug={temple.slug} name={temple.name} hasLogo={!!temple.logo} version={temple.logo?.sha256} size={72} />}
        <ShineTitle tone="plasma" className="min-w-0 text-5xl [overflow-wrap:anywhere] sm:text-6xl">
          {temple ? temple.name : <>Tu <span className="display-italic">Templo</span></>}
        </ShineTitle>
      </div>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Aquí llevas la ficha de tu club dentro de la red. Tú respondes del local y de lo que publicas; AFRODITAS solo presta la red social. Cada Amante
        tiene su propia cuenta y decide ella si figura en tu casa.
      </p>
      {temple && (
        <p className="mt-4">
          <span className="ld-chip" data-tone={STATUS[temple.status].tone} data-temple-status>
            {STATUS[temple.status].label}
          </span>
        </p>
      )}

      <div className="mt-6 grid gap-3">
        <Fold open={temple?.status !== "affiliated"} tone={temple?.status === "affiliated" ? "lilac" : "ferrari"} title="Para entrar en la red" hint="Tres pasos" value={`${steps.filter((s) => s.done).length} de 3`}>
          <ol className="grid gap-2">
            {steps.map((s, i) => (
              <li key={s.text} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5 ring-1 ring-white/10" data-step={s.done ? "hecho" : "falta"}>
                <span>
                  {i + 1}. {s.text}
                </span>
                <span className="ld-chip" data-tone={s.done ? "ok" : "warn"}>
                  {s.done ? "Hecho" : "Falta"}
                </span>
              </li>
            ))}
          </ol>
          {temple?.status === "suspended" && <p className="mt-3 text-[#ff9ad1]">Dirección ha suspendido la afiliación: el club no sale en la red. Escribe a Dirección para saber el motivo.</p>}
        </Fold>

        <Fold open={!temple} tone="lilac" title="La ficha del club" hint={temple ? `${temple.city}${temple.zone ? ` · ${temple.zone}` : ""}` : "Empieza por aquí"}>
          <HouseForm
            created={!!temple}
            values={{
              name: temple?.name ?? "", legalName: temple?.legalName ?? "", city: temple?.city ?? "", zone: temple?.zone ?? "", address: temple?.address ?? "", phone: temple?.phone ?? "",
              website: temple?.website ?? "", hours: temple?.hours ?? "", description: temple?.description ?? "", spaces: (temple?.spaces ?? []).join(", "), houseRules: temple?.houseRules ?? "",
            }}
          />
          <p className="mt-4 text-sm text-[var(--ink-faint)]">
            El nombre, la dirección, el teléfono, la web y el horario se enseñan en la ficha del club y en el perfil de las Amantes que quieran mostrarlos.
          </p>
        </Fold>

        {temple && (
          <>
            <Fold tone="lilac" title="Logotipo" hint={temple.logo ? "Puesto" : "Sin logotipo"}>
              <div className="flex flex-wrap items-start gap-5">
                <TempleLogo slug={temple.slug} name={temple.name} hasLogo={!!temple.logo} version={temple.logo?.sha256} size={96} />
                <div className="min-w-0 flex-1 basis-64">
                  <LogoForm hasLogo={!!temple.logo} />
                  <p className="mt-3 text-sm text-[var(--ink-faint)]">
                    PNG, JPEG o WebP, cuadrado mejor, de {Math.round(LOGO_MAX_BYTES / 1024)} KB como mucho. Sube solo un logotipo que tengas derecho a usar.
                  </p>
                </div>
              </div>
            </Fold>

            <Fold open={!temple.terms} tone={temple.terms ? "lilac" : "ferrari"} title="Compromiso de la casa" hint={temple.terms ? `Aceptado el ${day.format(new Date(temple.terms.acceptedAt))}` : "Pendiente de aceptar"}>
              <ol className="grid max-w-[68ch] list-decimal gap-2 pl-5 text-[var(--ink-soft)]" data-house-terms={HOUSE_TERMS_VERSION}>
                {HOUSE_TERMS.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ol>
              {temple.terms ? (
                <p className="mt-4 text-sm text-[var(--ink-faint)] [overflow-wrap:anywhere]" data-terms-accepted>
                  Aceptado por {temple.terms.signer}. Huella SHA-256 del texto: {temple.terms.sha256}. {temple.terms.intact ? "Comprobada." : "No coincide con el texto de hoy: hay que aceptarlo de nuevo."}
                </p>
              ) : (
                <div className="mt-5">
                  <HouseTermsForm signer={temple.legalName} />
                </div>
              )}
            </Fold>

            <Fold open={active.length + invited.length > 0} tone="lilac" title="Amantes de la casa" hint={active.length ? "Las que han aceptado figurar" : "Aún no figura ninguna"} value={active.length || undefined}>
              {active.length + invited.length === 0 ? (
                <p className="text-[var(--ink-soft)]">Invita a una Amante por su alias. Ella lo ve en su panel y decide.</p>
              ) : (
                <ul className="grid gap-2">
                  {[...active, ...invited].map((m) => (
                    <li key={m.id} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-house-member={m.status} data-alias={m.alias}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="min-w-0 [overflow-wrap:anywhere]">
                          <span className="font-semibold">{m.displayName}</span> <span className="text-[var(--ink-faint)]">· @{m.alias}</span>
                        </p>
                        <span className="ld-chip !whitespace-normal" data-tone={MEMBER[m.status].tone}>
                          {MEMBER[m.status].label}
                        </span>
                      </div>
                      {m.status === "active" && !m.verified && <p className="mt-1 text-sm text-[var(--ink-soft)]">AFRODITAS aún no ha verificado su edad: hasta entonces no sale en la ficha del club ni en ningún otro sitio.</p>}
                      <div className="ld-actions mt-3">
                        <EndMemberButton id={m.id} invited={m.status === "invited"} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-5">
                {temple.terms ? <InviteForm /> : <p className="text-[var(--ink-soft)]">Para invitar, acepta primero el compromiso de la casa.</p>}
              </div>
              <p className="mt-4 max-w-[68ch] text-sm text-[var(--ink-faint)]">
                Solo se invita a quien ya tiene su cuenta de Amante. Si dice que no o deja la casa, no podrás volver a invitarla hasta pasados {REINVITE_AFTER_DAYS} días.
              </p>
              {past.length > 0 && (
                <ul className="mt-4 grid gap-1 text-sm text-[var(--ink-faint)]" aria-label="Anteriores">
                  {past.map((m) => (
                    <li key={m.id} data-house-member={m.status}>
                      @{m.alias} · {m.status === "declined" ? "dijo que no" : m.endedBy === "pro" ? "dejó la casa" : "retirada por el club"}
                    </li>
                  ))}
                </ul>
              )}
            </Fold>

            <Fold tone="lilac" title="Comisión de la casa" hint="La paga AFRODITAS de su parte. A ninguna Amante se le descuenta nada" value={owed ? `${cents(owed)} €` : undefined}>
              <p className="max-w-[68ch] text-[var(--ink-soft)]">
                AFRODITAS te paga el {TEMPLE_COMMISSION_BPS / 100} % del precio sin IVA de los planes de placer (contenido a distancia) que venden en la plataforma las Amantes
                de tu casa, y el {TEMPLE_COMMISSION_BPS / 100} % de su cuota mensual. Sale de la parte de AFRODITAS: lo que cobra cada Amante no cambia. No hay comisión sobre
                encuentros. Aquí ves el total de cada mes, no el detalle de nadie.
              </p>
              {months.length === 0 ? (
                <p className="mt-4 text-[var(--ink-soft)]">Todavía no hay ninguna comisión apuntada.</p>
              ) : (
                <ul className="mt-4 grid gap-2" data-house-commissions>
                  {months.map((m) => (
                    <li key={m.month} className="rounded-2xl p-3.5 ring-1 ring-white/10" data-commission-month={m.month}>
                      <p className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-semibold">{monthName(m.month)}</span>
                        <span className="text-sm text-[var(--ink-faint)]">{m.operations === 1 ? "1 operación" : `${m.operations} operaciones`}</span>
                      </p>
                      <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                        <div className="flex items-baseline justify-between gap-3 sm:block">
                          <dt className="text-[var(--ink-faint)]">Por cobrar</dt>
                          <dd className="data">{cents(m.pendingCents)} €</dd>
                        </div>
                        <div className="flex items-baseline justify-between gap-3 sm:block">
                          <dt className="text-[var(--ink-faint)]">Cobrado</dt>
                          <dd className="data">{cents(m.paidCents)} €</dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 max-w-[68ch] text-sm text-[var(--ink-faint)]">
                Una comisión se paga pasados {TEMPLE_COMMISSION_HOLD_DAYS} días, por transferencia a la cuenta del club, contra tu factura. Si un plan se devuelve, su comisión se anula.
              </p>
            </Fold>

            {shares.length > 0 && (
              <Fold tone="lilac" title="Tu parte como colaborador" hint="Del reparto de la casa. Totales de tu grupo por mes" value={`${cents(shares.reduce((s, m) => s + m.pendingCents, 0))} €`}>
                <p className="max-w-[68ch] text-[var(--ink-soft)]">
                  Desde que la casa reparte parte de lo que ingresa, tu parte por las Amantes de tu casa se apunta aquí en lugar de la comisión anterior. Sale de AFRODITAS,
                  solo de lo que ellas venden en la plataforma (contenido a distancia y paquetes que recomiendan). Nunca de un encuentro, y a ellas no se les descuenta nada.
                </p>
                <ul className="mt-4 grid gap-2" data-collab-shares>
                  {shares.map((m) => (
                    <li key={m.month} className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl p-3.5 ring-1 ring-white/10">
                      <span className="font-semibold">{monthName(m.month)}</span>
                      <span className="data text-sm">
                        {cents(m.pendingCents)} € por cobrar · {cents(m.paidCents)} € cobrados
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 max-w-[68ch] text-sm text-[var(--ink-faint)]">
                  Se cobra por transferencia a la cuenta del club, contra tu factura a la sociedad. El IVA y las retenciones, con tu gestoría.
                </p>
              </Fold>
            )}

            {temple.status === "affiliated" && (
              <Fold tone="lilac" title="Código de recepción" hint="Para sellar el pasaporte de los Amados">
                <p className="data text-2xl" data-reception-code>
                  {temple.receptionCode}
                </p>
                <p className="mt-2 max-w-[62ch] text-sm text-[var(--ink-soft)]">Díselo en recepción a quien quiera sellar su visita. Si se filtra, pide a Dirección que lo cambie.</p>
              </Fold>
            )}

            <Fold tone="lilac" title="Lo que esta cuenta no hace" hint="Y no se puede activar">
              <ul className="grid max-w-[68ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]">
                <li>No crea ni maneja la cuenta de ninguna Amante. Cada una entra con su propia identidad.</li>
                <li>No cobra nada a una Amante, ni un porcentaje de lo que gane. Lo que gana el club se lo paga AFRODITAS de su parte.</li>
                <li>No ve mensajes, deseos, acuerdos ni agenda de nadie, ni el detalle de sus ingresos, y no contesta en nombre de nadie.</li>
                <li>No comprueba la edad de nadie: eso lo hace AFRODITAS.</li>
              </ul>
            </Fold>
          </>
        )}
      </div>
    </div>
  );
}
