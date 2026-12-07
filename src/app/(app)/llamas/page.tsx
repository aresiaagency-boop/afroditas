import { BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DiamondAvatar, Fold, ShineTitle } from "@/components/diamond";
import { Constellation } from "@/components/experiences/constellation";
import { AnswerFlameButton, FlameButton } from "@/components/experiences/flame-button";
import { TrustChip, TrustExplain } from "@/components/temples/trust";
import { requireViewer } from "@/lib/auth/session";
import { EXPERIENCE_COUNT, getExperience } from "@/lib/experiences/catalog";
import { flameAllowance } from "@/lib/repos/billing";
import { amantesForAmado, flamesForAmante, getChoices, type AmadoFlame, type AmanteAffinity } from "@/lib/repos/experiences";
import { amadoTrustForAmante } from "@/lib/repos/trust";
import type { Trust } from "@/lib/temples/trust";

export const metadata: Metadata = { title: "Llamas" };

const QUIET_DAYS = 7;

function SharedChips({ ids, max = 6 }: { ids: string[]; max?: number }) {
  if (ids.length === 0) return <p className="text-sm text-[var(--ink-faint)]">Aún no coincidís en ninguna de las 33 experiencias.</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {ids.slice(0, max).map((id) => (
        <li key={id} className="ld-chip ld-ember">
          {getExperience(id)?.name}
        </li>
      ))}
      {ids.length > max && <li className="ld-chip">+{ids.length - max}</li>}
    </ul>
  );
}

function Quiet({ days, conversationId }: { days: number | null; conversationId: string | null }) {
  if (days === null || days < QUIET_DAYS || !conversationId) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[var(--ink-soft)]">
      Hace {days} días que no os escribís.
      <Link href={`/mensajes/${conversationId}`} className="underline decoration-[#ff2800] underline-offset-4">
        Abre el chat: Hermes (IA) te propone una frase para retomar
      </Link>
    </p>
  );
}

function AmanteRow({ a, mine }: { a: AmanteAffinity; mine: string[] }) {
  return (
    <li className="ld-xp p-3 sm:p-4">
      {/* A 320 px la foto y la cifra se recogen un punto: el nombre necesita el ancho para no partirse a media palabra. */}
      <div className="flex items-center gap-3 max-[22.4rem]:gap-2">
        {/* Foto, nombre y ciudad son un solo enlace al perfil: un objetivo grande, y el nombre parte en líneas en vez de cortarse. */}
        <Link href={`/perfil/${a.alias}`} className="group flex min-w-0 flex-1 items-center gap-3 max-[22.4rem]:gap-2">
          <DiamondAvatar seed={a.alias} name={a.displayName} size={48} ring={a.shared.length ? undefined : "none"} className="max-[22.4rem]:!h-10 max-[22.4rem]:!w-10" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-semibold leading-snug underline-offset-4 group-hover:underline">
              <span className="min-w-0 [overflow-wrap:anywhere]">{a.displayName}</span>
              {a.verified && <BadgeCheck className="h-4 w-4 flex-none text-[#c8a2ff]" aria-label="Verificada" />}
            </span>
            <span className="block text-sm text-[var(--ink-soft)]">
              {a.city || "Sin ciudad"}
              {a.availableNow && " · Disponible ahora"}
            </span>
          </span>
        </Link>
        <span className={`data flex-none rounded-full px-3 py-1 text-sm max-[22.4rem]:px-2 max-[22.4rem]:text-xs ${a.shared.length ? "ld-ember" : "bg-white/5 text-[var(--ink-soft)] ring-1 ring-white/15"}`}>
          {a.shared.length}/{EXPERIENCE_COUNT}
        </span>
      </div>
      <div className="mt-3.5">
        <Constellation mine={mine} theirs={a.offers} />
      </div>
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <SharedChips ids={a.shared} max={4} />
        <FlameButton alias={a.alias} name={a.displayName} state={a.flame} conversationId={a.conversationId} size="sm" />
      </div>
      {a.flame === "match" && <Quiet days={a.quietDays} conversationId={a.conversationId} />}
    </li>
  );
}

function AmadoRow({ f, trust }: { f: AmadoFlame; /** Su puntuación de confianza: solo llega la de quien le encendió una llama. */ trust?: Trust }) {
  return (
    <li className="ld-xp p-3 sm:p-4">
      {/* En móvil el botón baja a su propia línea: el nombre y la frase no se quedan sin sitio. */}
      <div className="flex flex-wrap items-center gap-3">
        <DiamondAvatar seed={f.alias} name={f.displayName} size={48} ring="none" />
        <div className="min-w-[9rem] flex-1">
          <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{f.displayName}</p>
          <p className="text-sm text-[var(--ink-soft)]">
            Coincidís en <span className="data">{f.shared.length}</span> de las que ofreces
          </p>
          {trust && (
            <p className="mt-1.5">
              <TrustChip trust={trust} />
            </p>
          )}
        </div>
        {f.flame === "match" ? (
          <Link href={f.conversationId ? `/mensajes/${f.conversationId}` : "/mensajes"} className="ld-btn ld-ember" data-size="sm">
            Escribirle
          </Link>
        ) : (
          <AnswerFlameButton memberId={f.userId} name={f.displayName} />
        )}
      </div>
      <div className="mt-3.5">
        <SharedChips ids={f.shared} />
      </div>
      {f.flame === "match" && <Quiet days={f.quietDays} conversationId={f.conversationId} />}
    </li>
  );
}

export default async function FlamesPage() {
  const viewer = await requireViewer();
  if (viewer.role === "admin") redirect("/admin");

  if (viewer.role === "professional") {
    const [mine, flames, trust] = await Promise.all([getChoices(viewer.id), flamesForAmante(viewer.id), amadoTrustForAmante(viewer.id)]);
    const pending = flames.filter((f) => f.flame === "lit");
    const matches = flames.filter((f) => f.flame === "match");
    return (
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow">Quién te ha elegido</p>
        <ShineTitle tone="diosa" className="mt-2 text-5xl sm:text-6xl">
          Llamas
        </ShineTitle>
        <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
          Llama: es el «me gustas» de un Amado. Aquí ves solo a quien te la ha encendido, y de lo que él desea solo lo que coincide con lo
          que tú ofreces. Si le correspondes, hay match y podéis escribiros.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/afinidades" className="ld-btn" data-size="sm">
            Mis 33 experiencias · {mine.length} {mine.length === 1 ? "elegida" : "elegidas"}
          </Link>
          <Link href="/templos" className="ld-btn" data-variant="ghost" data-size="sm">
            Templos
          </Link>
          <Link href="/portal-rojo" className="ld-btn" data-variant="ghost" data-size="sm">
            <span className="shine shine-fuego">El Portal Rojo</span>
          </Link>
        </div>
        <div className="ld-stack mt-6">
          <Fold open tone="ferrari" title="Te han encendido" hint="Amados que esperan tu respuesta" value={pending.length}>
            {pending.length === 0 ? (
              <p className="py-3 text-[var(--ink-soft)]">Ahora mismo nadie espera tu respuesta.</p>
            ) : (
              <ul className="ld-stack">{pending.map((f) => <AmadoRow key={f.userId} f={f} trust={trust.get(f.userId)} />)}</ul>
            )}
          </Fold>
          <Fold tone="pink" title="Match" hint="Le correspondiste: ya podéis escribiros" value={matches.length} open={pending.length === 0}>
            {matches.length === 0 ? (
              <p className="py-3 text-[var(--ink-soft)]">Cuando correspondas a una llama, esa persona aparecerá aquí y se abrirá vuestro chat.</p>
            ) : (
              <ul className="ld-stack">{matches.map((f) => <AmadoRow key={f.userId} f={f} trust={trust.get(f.userId)} />)}</ul>
            )}
          </Fold>
          <Fold tone="lilac" title="Qué es la confianza de un Amado" hint="La cifra que ves junto a cada uno, y cómo se calcula">
            <TrustExplain kind="amado" />
          </Fold>
        </div>
      </div>
    );
  }

  const [mine, all, allowance] = await Promise.all([getChoices(viewer.id), amantesForAmado(viewer.id), flameAllowance(viewer.id)]);
  const matches = all.filter((a) => a.flame === "match");
  const lit = all.filter((a) => a.flame === "lit");
  const rest = all.filter((a) => a.flame === "none");
  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Con quién coincides</p>
      <ShineTitle tone="amado" className="mt-2 text-5xl sm:text-6xl">
        Llamas
      </ShineTitle>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Llama: es tu «me gustas». Enciéndela en la Amante que te atraiga. Si ella corresponde, hay match y podéis escribiros. En cada
        Amante ves 33 gemas, una por experiencia: las que laten en rojo las deseas tú y las ofrece ella.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/afinidades" className="ld-btn" data-size="sm">
          Mis 33 experiencias · {mine.length} {mine.length === 1 ? "elegida" : "elegidas"}
        </Link>
        <Link href="/membresias" className="ld-btn" data-variant="ghost" data-size="sm">
          {allowance.plan ? (allowance.left === null ? `${allowance.plan.name} · llamas sin límite` : `${allowance.plan.name} · te quedan ${allowance.left} llamas`) : "Sin paquete · ver membresías"}
        </Link>
        <Link href="/cupido" className="ld-btn" data-variant="ghost" data-size="sm">
          Cupido
        </Link>
        <Link href="/templos" className="ld-btn" data-variant="ghost" data-size="sm">
          Templos
        </Link>
        <Link href="/portal-rojo" className="ld-btn" data-variant="ghost" data-size="sm">
          <span className="shine shine-fuego">El Portal Rojo</span>
        </Link>
      </div>
      {mine.length === 0 && (
        <p className="ld-chip mt-5" data-wrap data-tone="warn">
          Aún no has marcado ninguna experiencia. Marca las que deseas en «Mis 33 experiencias» y aquí verás con quién coincides.
        </p>
      )}
      <div className="ld-stack mt-6">
        {matches.length > 0 && (
          <Fold open tone="ferrari" title="Match" hint="Ella ha correspondido: ya podéis escribiros" value={matches.length}>
            <ul className="ld-stack">{matches.map((a) => <AmanteRow key={a.userId} a={a} mine={mine} />)}</ul>
          </Fold>
        )}
        {lit.length > 0 && (
          <Fold tone="pink" title="Llamas encendidas" hint="Ya le has dicho «me gustas». Falta que ella responda" value={lit.length}>
            <ul className="ld-stack">{lit.map((a) => <AmanteRow key={a.userId} a={a} mine={mine} />)}</ul>
          </Fold>
        )}
        <Fold open={matches.length === 0} tone="lilac" title="Afinidades" hint="Aún sin tu llama. Primero, con las que más coincides" value={rest.length}>
          {rest.length === 0 ? (
            <p className="py-3 text-[var(--ink-soft)]">Ya has encendido tu llama a todas las Amantes que puedes ver.</p>
          ) : (
            <ul className="ld-stack">{rest.map((a) => <AmanteRow key={a.userId} a={a} mine={mine} />)}</ul>
          )}
        </Fold>
      </div>
    </div>
  );
}
