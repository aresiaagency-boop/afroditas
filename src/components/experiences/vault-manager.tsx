"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { createVaultItemAction, deleteVaultItemAction, grantVaultAction, revokeVaultAction } from "@/app/experience-actions";
import { Fold, JewelArt, LiquidDiamondButton, PlasmaInput, PlasmaSelect, useNotify } from "@/components/diamond";

export type VaultView = {
  id: string;
  kind: "photo" | "video";
  title: string;
  mediaSeed: string;
  grants: Array<{ viewerId: string; displayName: string; expiresAt: string | null; active: boolean }>;
};
type Person = { userId: string; displayName: string };

const SPANS = [
  ["24h", "24 horas"],
  ["7d", "7 días"],
  ["30d", "30 días"],
  ["siempre", "Sin fecha de fin"],
] as const;

const until = (iso: string | null) => (iso ? `hasta el ${new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}` : "sin fecha de fin");

/** Reservado: cada pieza es de la Amante. Ella decide quién la ve y hasta cuándo, y lo retira cuando quiere. */
export function VaultManager({ items, audience }: { items: VaultView[]; audience: Person[] }) {
  return (
    <div className="grid gap-3">
      <NewItem />
      {items.length === 0 ? (
        <p className="py-6 text-center text-[var(--ink-soft)]">Tu reservado está vacío. Crea la primera pieza en «Nueva pieza».</p>
      ) : (
        items.map((item) => <Item key={item.id} item={item} audience={audience} />)
      )}
    </div>
  );
}

function Item({ item, audience }: { item: VaultView; audience: Person[] }) {
  const notify = useNotify();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [viewer, setViewer] = useState(audience[0]?.userId ?? "");
  const [span, setSpan] = useState<string>("7d");
  const active = item.grants.filter((g) => g.active);
  const run = (fn: () => Promise<ActionResult>, okTitle: string) =>
    start(async () => {
      const res = await fn();
      notify(res.ok ? { title: okTitle } : { title: "No se pudo", body: res.error });
      if (res.ok) router.refresh();
    });

  return (
    <Fold
      tone={active.length ? "ferrari" : "lilac"}
      title={item.title}
      hint={active.length ? `La ve${active.length > 1 ? "n" : ""}: ${active.map((g) => g.displayName).join(", ")}` : "Nadie la ve ahora"}
      value={item.kind === "video" ? "Vídeo" : "Foto"}
    >
      <div className="grid gap-5 sm:grid-cols-[9rem_1fr]">
        <JewelArt seed={item.mediaSeed} className="aspect-[4/5] w-full rounded-2xl ring-1 ring-white/15 sm:w-36" label={`Portada generada de ${item.title}`} />
        <div className="grid content-start gap-4">
          <div>
            <p className="eyebrow">Quién la ve</p>
            {item.grants.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--ink-soft)]">Nadie. Da permiso a un match para que aparezca en tu perfil solo para él.</p>
            ) : (
              <ul className="mt-2 grid gap-2">
                {item.grants.map((g) => (
                  <li key={g.viewerId} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/5 px-3.5 py-2 ring-1 ring-white/10">
                    <span className="text-sm">
                      <span className="font-semibold">{g.displayName}</span>{" "}
                      <span className="text-[var(--ink-soft)]">· {g.active ? until(g.expiresAt) : "permiso caducado"}</span>
                    </span>
                    <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending} onClick={() => run(() => revokeVaultAction(item.id, g.viewerId), "Permiso retirado")}>
                      Retirar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {audience.length === 0 ? (
            <p className="text-sm text-[var(--ink-faint)]">Solo puedes dar permiso a Amados con los que tengas match.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <PlasmaSelect id={`a-${item.id}`} label="A quién" value={viewer} onChange={(e) => setViewer(e.target.value)}>
                {audience.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.displayName}
                  </option>
                ))}
              </PlasmaSelect>
              <PlasmaSelect id={`s-${item.id}`} label="Hasta cuándo" value={span} onChange={(e) => setSpan(e.target.value)}>
                {SPANS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </PlasmaSelect>
              <LiquidDiamondButton type="button" variant="primary" disabled={pending || !viewer} onClick={() => run(() => grantVaultAction(item.id, viewer, span), "Permiso concedido")}>
                Dar permiso
              </LiquidDiamondButton>
            </div>
          )}

          <button
            type="button"
            className="ld-btn justify-self-start"
            data-variant="ghost"
            data-size="sm"
            disabled={pending}
            onClick={() => {
              if (window.confirm(`¿Eliminar «${item.title}»? Se retiran también sus permisos.`)) run(() => deleteVaultItemAction(item.id), "Pieza eliminada");
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Eliminar pieza
          </button>
        </div>
      </div>
    </Fold>
  );
}

function NewItem() {
  const notify = useNotify();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createVaultItemAction, null);
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      notify({ title: "Pieza creada", body: "Nadie la ve hasta que des permiso." });
    }
  }, [state, notify]);
  return (
    <Fold tone="pink" title="Nueva pieza" hint="Foto o vídeo que solo verá quien tú digas">
      <form ref={formRef} action={action} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <PlasmaInput id="vault-title" name="title" label="Título" placeholder="Sesión del espejo" maxLength={120} required />
          <PlasmaSelect id="vault-kind" name="kind" label="Formato" defaultValue="photo">
            <option value="photo">Foto</option>
            <option value="video">Vídeo</option>
          </PlasmaSelect>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="rights" className="mt-1 h-4 w-4 accent-[#ff1493]" />
          <span>La pieza es mía y en ella salgo solo yo o adultos que me han dado permiso.</span>
        </label>
        <p className="text-xs text-[var(--ink-faint)]">
          Todavía no se pueden subir archivos: falta conectar el almacenamiento. Por ahora cada pieza lleva una portada de ejemplo. Los
          permisos ya funcionan.
        </p>
        {state && !state.ok && (
          <p role="alert" className="text-sm text-[#ff9ad1]">
            {state.error}
          </p>
        )}
        <LiquidDiamondButton type="submit" variant="primary" size="sm" disabled={pending} className="justify-self-start">
          {pending ? "Creando…" : "Crear pieza"}
        </LiquidDiamondButton>
      </form>
    </Fold>
  );
}
