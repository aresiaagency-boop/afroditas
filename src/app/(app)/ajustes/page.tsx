import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions";
import { DiamondAvatar, DiamondCard } from "@/components/diamond";
import { SettingsPanel } from "@/components/social/settings-panel";
import { requireViewer } from "@/lib/auth/session";
import { q1 } from "@/lib/db";

export const metadata: Metadata = { title: "Ajustes" };

const ROLE = { admin: "Administración", professional: "Profesional", member: "Miembro" } as const;

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const profile = await q1<{ is_private: boolean }>(`SELECT is_private FROM profiles WHERE user_id = $1::uuid`, [viewer.id]);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="display text-5xl">Ajustes</h1>
      <DiamondCard className="mt-6 p-5" plasma="live">
        <div className="flex items-center gap-4">
          <DiamondAvatar seed={viewer.alias} name={viewer.displayName} size={64} />
          <div className="min-w-0">
            <p className="display truncate text-2xl">{viewer.displayName}</p>
            <p className="text-[var(--ink-soft)]">
              @{viewer.alias} · {ROLE[viewer.role]}
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="ld-chip" data-tone={viewer.ageVerified ? "ok" : "warn"}>
            {viewer.ageVerified ? "Edad verificada" : "Mayoría de edad declarada, sin verificación documental"}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/perfil/${viewer.alias}`} className="ld-btn" data-size="sm">Ver mi perfil</Link>
          <Link href="/heritage" className="ld-btn" data-size="sm">Heritage</Link>
          <Link href="/notificaciones" className="ld-btn" data-size="sm">Notificaciones</Link>
        </div>
      </DiamondCard>
      <div className="mt-5">
        <SettingsPanel isPrivate={profile?.is_private ?? false} canBePrivate={viewer.role === "member"} />
      </div>
      <form action={logout} className="mt-6">
        <button className="ld-btn" type="submit">
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}
