"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { reviewFantasyAction, setNicknameAction, shareFantasyAction, withdrawFantasyAction } from "@/app/fantasy-actions";
import { PlasmaInput, PlasmaTextarea, useNotify } from "@/components/diamond";

/** El apodo con el que un Amado sale en el muro. No es su alias. */
export function NicknameForm({ nickname }: { nickname: string | null }) {
  const notify = useNotify();
  const [value, setValue] = useState(nickname ?? "");
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" data-nickname-form>
      <PlasmaInput id="nickname" label="Tu apodo" hint="De 3 a 24 letras o números, sin espacios. Es lo único tuyo que se ve en el muro." maxLength={24} value={value} onChange={(e) => setValue(e.target.value)} />
      <button
        type="button"
        className="ld-btn sm:mb-6"
        data-size="sm"
        disabled={pending || value.trim().length < 3 || value.trim() === nickname}
        onClick={() =>
          start(async () => {
            const res = await setNicknameAction(value);
            notify(res.ok ? { title: "Apodo guardado" } : { title: "No se pudo guardar", body: res.error });
          })
        }
      >
        Guardar apodo
      </button>
    </div>
  );
}

export function ShareFantasyForm({ hasNickname }: { hasNickname: boolean }) {
  const notify = useNotify();
  const [body, setBody] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-3" data-fantasy-form>
      <PlasmaTextarea id="fantasy" label="Tu fantasía" rows={4} maxLength={280} value={body} onChange={(e) => setBody(e.target.value)} />
      <label className="flex min-h-[var(--ctl)] cursor-pointer items-start gap-3 text-sm text-[var(--ink-soft)]">
        <input type="checkbox" className="mt-1 h-5 w-5 flex-none accent-[#ff1493]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Sí: quiero que la casa publique este texto con mi apodo en el muro, donde lo leen las personas con cuenta. Puedo retirarlo cuando quiera.</span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-[#ff9ad1]">
          {error}
        </p>
      )}
      <p>
        <button
          type="button"
          className="ld-btn"
          data-size="sm"
          disabled={pending || !hasNickname || !consent || body.trim().length < 10}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await shareFantasyAction(body, consent);
              if (res.ok) {
                setBody("");
                setConsent(false);
                notify({ title: "Enviada a revisión", body: "La casa la mira antes de publicarla." });
              } else setError(res.error);
            })
          }
        >
          {pending ? "Enviando…" : "Enviar al muro"}
        </button>
      </p>
      {!hasNickname && <p className="text-sm text-[var(--ink-faint)]">Elige antes tu apodo, aquí arriba.</p>}
    </div>
  );
}

export function WithdrawFantasy({ id }: { id: string }) {
  const notify = useNotify();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ld-btn"
      data-variant="ghost"
      data-size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await withdrawFantasyAction(id);
          notify(res.ok ? { title: "Retirada", body: "Ya no la ve nadie." } : { title: "No se pudo", body: res.error });
        })
      }
    >
      Retirar
    </button>
  );
}

export function ReviewFantasy({ id }: { id: string }) {
  const notify = useNotify();
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const run = (publish: boolean) =>
    start(async () => {
      const res: ActionResult = await reviewFantasyAction(id, publish, note);
      notify(res.ok ? { title: publish ? "Publicada en el muro" : "No se publica" } : { title: "No se pudo", body: res.error });
    });
  return (
    <div className="mt-3 grid gap-2">
      <p>
        <button type="button" className="ld-btn" data-size="sm" disabled={pending} onClick={() => run(true)}>
          Publicar
        </button>
      </p>
      <PlasmaInput id={`fan-note-${id}`} label="Si no se publica, por qué" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <p>
        <button type="button" className="ld-btn" data-variant="ghost" data-size="sm" disabled={pending || note.trim().length < 4} onClick={() => run(false)}>
          No publicar
        </button>
      </p>
    </div>
  );
}
