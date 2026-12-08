import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fold, ShineTitle } from "@/components/diamond";
import { PortalPathView } from "@/components/portal/portal-path";
import { ProfileForm } from "@/components/studio/profile-form";
import { requireRole } from "@/lib/auth/session";
import { getOwnProfile, portalPathFacts } from "@/lib/repos/profile";
import { MIN_STORY_CHARS, portalPath } from "@/lib/redside/path";

export const metadata: Metadata = { title: "Tu perfil" };

/** El perfil que escribe la propia Amante: su nombre, su frase, su presentación y su historia. */
export default async function StudioProfilePage() {
  const viewer = await requireRole("professional");
  const [profile, facts] = await Promise.all([getOwnProfile(viewer.id), portalPathFacts(viewer.id)]);
  if (!profile) notFound();
  const path = portalPath(facts);
  const missing = [!profile.bio && "presentación", !profile.motto && "tu frase", profile.story.length < MIN_STORY_CHARS && "tu historia", profile.tags.length === 0 && "etiquetas"].filter(Boolean);

  return (
    <div data-studio-profile>
      <ShineTitle tone="diosa" className="text-5xl sm:text-6xl">
        Tu <span className="display-italic">perfil</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Esto es lo que lee quien llega a ti. Escríbelo con tu voz: nadie más lo toca. Tu nombre real y tu correo no aparecen en ningún sitio.
      </p>
      <p className="ld-actions mt-4">
        <Link href={`/perfil/${viewer.alias}`} className="ld-btn" data-size="sm">
          Ver cómo queda
        </Link>
      </p>

      <div className="mt-6 grid gap-3">
        <Fold open tone="pink" title="Lo que cuentas de ti" hint={missing.length ? `Te falta: ${missing.join(", ")}` : "Completo"}>
          <ProfileForm
            storyGoal={MIN_STORY_CHARS}
            values={{
              displayName: profile.displayName, bio: profile.bio, motto: profile.motto, story: profile.story, city: profile.city, universe: profile.universe ?? "",
              tags: profile.tags.join(", "), languages: profile.languages.join(", "),
            }}
          />
        </Fold>
        <Fold tone="ferrari" title={<>Tu camino en <span className="shine shine-fuego">El Portal Rojo</span></>} hint={path.next ? `Siguiente: ${path.next.title}` : "Lo tienes todo en marcha"} value={`${path.done} de ${path.total}`}>
          <PortalPathView path={path} />
        </Fold>
      </div>
    </div>
  );
}
