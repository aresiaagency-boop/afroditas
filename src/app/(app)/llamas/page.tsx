import { BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DiamondAvatar, Fold } from "@/components/diamond";
import { Constellation } from "@/components/experiences/constellation";
import { AnswerFlameButton, FlameButton } from "@/components/experiences/flame-button";
import { requireViewer } from "@/lib/auth/session";
import { EXPERIENCE_COUNT, getExperience } from "@/lib/experiences/catalog";
import { amantesForAmado, flamesForAmante, getChoices, type AmadoFlame, type AmanteAffinity } from "@/lib/repos/experiences";

export const metadata: Metadata = { title: "Llamas" };

const QUIET_DAYS = 7;

function SharedChips({ ids, max = 6 }: { ids: string[]; max?: number }) {
  if (ids.length === 0) return <p className="text-sm text-[var(--ink-faint)]">Aún no coincidís en ninguna de las 33.</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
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
        Hermes tiene una chispa preparada
      </Link>
    </p>
  );
}

function AmanteRow({ a, mine }: { a: AmanteAffinity; mine: string[] }) {
  return (
    <li className="ld-xp p-4">
      <div className="flex items-center gap-3">
        <Link href={`/perfil/${a.alias}`} className="flex-none">
          <DiamondAvatar seed={a.alias} name={a.displayName} size={52} ring={a.shared.length ? undefined : "none"} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/perfil/${a.alias}`} className="flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline">
            <span className="truncate">{a.displayName}</span>
            {a.verified && <BadgeCheck className="h-4 w-4 flex-none text-[#c8a2ff]" aria-label="Verificada" />}
          </Link>
          <p className="truncate text-sm text-[var(--ink-soft)]">
            {a.city || "Sin ciudad"}
            {a.availableNow && " · Disponible ahora"}
          </p>
        </div>
        <span className={`data flex-none rounded-full px-3 py-1 text-sm ${a.shared.length ? "ld-ember" : "bg-white/5 text-[var(--ink-soft)] ring-1 ring-white/15"}`}>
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

function AmadoRow({ f }: { f: AmadoFlame }) {
  return (
    <li className="ld-xp p-4">
      <div className="flex items-center gap-3">
        <DiamondAvatar seed={f.alias} name={f.displayName} size={48} ring="none" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{f.displayName}</p>
          <p className="text-sm text-[var(--ink-soft)]">
            Coincidís en <span className="data">{f.shared.length}</span> de las que ofreces
          </p>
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
  const mine = await getChoices(viewer.id);

  if (viewer.role === "professional") {
    const flames = await flamesForAmante(viewer.id);
    const pending = flames.filter((f) => f.flame === "lit");
    const matches = flames.filter((f) => f.flame === "match");
    return (
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow">Quién te ha elegido</p>
        <h1 className="display mt-2 text-5xl sm:text-6xl">Llamas</h1>
        <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
          Un Amado enciende su llama cuando le atrae lo que ofreces. Solo ves a quien te ha elegido, y solo lo que coincide con tus 33. Si
          correspondes, hay match y os podéis escribir.
        </p>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link href="/afinidades" className="ld-btn" data-size="sm">
            Mis 33 · {mine.length} encendidas
          </Link>
        </div>
        <div className="mt-6 grid gap-3">
          <Fold open tone="ferrari" title="Te han encendido" hint="Esperan tu respuesta" value={pending.length}>
            {pending.length === 0 ? (
              <p className="py-3 text-[var(--ink-soft)]">Nadie espera respuesta ahora mismo.</p>
            ) : (
              <ul className="grid gap-2.5">{pending.map((f) => <AmadoRow key={f.userId} f={f} />)}</ul>
            )}
          </Fold>
          <Fold tone="pink" title="Match" hint="Ya os escribís" value={matches.length} open={pending.length === 0}>
            {matches.length === 0 ? (
              <p className="py-3 text-[var(--ink-soft)]">Cuando correspondas a una llama, aparecerá aquí.</p>
            ) : (
              <ul className="grid gap-2.5">{matches.map((f) => <AmadoRow key={f.userId} f={f} />)}</ul>
            )}
          </Fold>
        </div>
      </div>
    );
  }

  const all = await amantesForAmado(viewer.id);
  const matches = all.filter((a) => a.flame === "match");
  const lit = all.filter((a) => a.flame === "lit");
  const rest = all.filter((a) => a.flame === "none");
  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Con quién coincides</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Llamas</h1>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Cada gema es una de las 33. Las que laten en rojo las deseas tú y las ofrece ella. Enciende tu llama; si ella corresponde, hay match.
      </p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <Link href="/afinidades" className="ld-btn" data-size="sm">
          Mis 33 · {mine.length} encendidas
        </Link>
      </div>
      {mine.length === 0 && (
        <p className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3" data-tone="warn">
          Aún no has marcado ninguna experiencia. Sin tus 33 no hay coincidencias que mostrar.
        </p>
      )}
      <div className="mt-6 grid gap-3">
        {matches.length > 0 && (
          <Fold open tone="ferrari" title="Match" hint="Ella ha correspondido" value={matches.length}>
            <ul className="grid gap-2.5">{matches.map((a) => <AmanteRow key={a.userId} a={a} mine={mine} />)}</ul>
          </Fold>
        )}
        {lit.length > 0 && (
          <Fold tone="pink" title="Llamas encendidas" hint="Esperan su respuesta" value={lit.length}>
            <ul className="grid gap-2.5">{lit.map((a) => <AmanteRow key={a.userId} a={a} mine={mine} />)}</ul>
          </Fold>
        )}
        <Fold open={matches.length === 0} tone="lilac" title="Afinidades" hint="Ordenadas por lo que compartís" value={rest.length}>
          {rest.length === 0 ? (
            <p className="py-3 text-[var(--ink-soft)]">Has encendido tu llama a todas las Amantes visibles.</p>
          ) : (
            <ul className="grid gap-2.5">{rest.map((a) => <AmanteRow key={a.userId} a={a} mine={mine} />)}</ul>
          )}
        </Fold>
      </div>
    </div>
  );
}
