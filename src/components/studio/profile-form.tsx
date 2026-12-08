"use client";

import { useActionState, useState } from "react";
import type { ActionResult } from "@/app/actions";
import { saveMyProfileAction } from "@/app/profile-actions";
import { PlasmaInput, PlasmaSelect, PlasmaTextarea, useNotify } from "@/components/diamond";

export type ProfileValues = { displayName: string; bio: string; motto: string; story: string; city: string; universe: string; tags: string; languages: string };

/** El perfil que escribe la propia Amante. Campos con estado propio: si el servidor rechaza algo, lo escrito no se pierde. */
export function ProfileForm({ values, storyGoal }: { values: ProfileValues; storyGoal: number }) {
  const notify = useNotify();
  const [v, setV] = useState(values);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const res = await saveMyProfileAction(prev, form);
    if (res.ok) notify({ title: "Perfil guardado", body: "Así te ven desde ahora." });
    return res;
  }, null);
  const set = (key: keyof ProfileValues) => (e: { target: { value: string } }) => setV((d) => ({ ...d, [key]: e.target.value }));
  const left = storyGoal - v.story.trim().length;
  return (
    <form action={action} className="grid gap-3.5 sm:grid-cols-2">
      <PlasmaInput id="pf-name" name="displayName" label="Nombre visible" maxLength={40} value={v.displayName} onChange={set("displayName")} required />
      <PlasmaInput id="pf-city" name="city" label="Ciudad" maxLength={60} value={v.city} onChange={set("city")} />
      <PlasmaInput className="sm:col-span-2" id="pf-motto" name="motto" label="Tu frase" hint="Una línea que te defina. Sale bajo tu nombre." maxLength={120} value={v.motto} onChange={set("motto")} />
      <PlasmaTextarea className="sm:col-span-2" id="pf-bio" name="bio" label="Presentación" rows={3} maxLength={280} value={v.bio} onChange={set("bio")} />
      <div className="sm:col-span-2">
        <PlasmaTextarea id="pf-story" name="story" label="Tu historia" rows={9} maxLength={2000} value={v.story} onChange={set("story")} />
        <p className="mt-1.5 ml-1.5 text-xs text-[var(--ink-faint)]" data-story-count>
          De dónde vienes, cómo eres y qué te gusta, con tus palabras. {left > 0 ? `Te faltan ${left} letras para que cuente como historia.` : `${v.story.trim().length} letras.`}
        </p>
      </div>
      <PlasmaSelect id="pf-universe" name="universe" label="Tu diosa" value={v.universe} onChange={set("universe")}>
        <option value="">Sin elegir</option>
        <option value="venus">Venus</option>
        <option value="hathor">Hathor</option>
        <option value="ishtar">Ishtar</option>
        <option value="aphrodite">Aphrodite</option>
      </PlasmaSelect>
      <PlasmaInput id="pf-langs" name="languages" label="Idiomas, separados por comas" maxLength={200} value={v.languages} onChange={set("languages")} />
      <PlasmaInput className="sm:col-span-2" id="pf-tags" name="tags" label="Etiquetas, separadas por comas" hint="Hasta ocho. Lo que mejor te describe." maxLength={200} value={v.tags} onChange={set("tags")} />
      <div className="grid gap-3 sm:col-span-2">
        {state && !state.ok && (
          <p role="alert" className="text-sm text-[#ff9ad1]">
            {state.error}
          </p>
        )}
        <button type="submit" className="ld-btn ld-plasma justify-self-start" data-variant="primary" disabled={pending}>
          <span className="relative">{pending ? "Guardando…" : "Guardar mi perfil"}</span>
        </button>
      </div>
    </form>
  );
}
