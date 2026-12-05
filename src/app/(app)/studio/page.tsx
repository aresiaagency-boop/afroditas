import type { Metadata } from "next";
import { MissionControl } from "@/components/studio/mission-control";
import { requireRole } from "@/lib/auth/session";
import { q1 } from "@/lib/db";
import { isSimulation } from "@/lib/env";
import { getLiveSnapshot } from "@/lib/repos/studio";

export const metadata: Metadata = { title: "Mission Control" };

export default async function StudioPage() {
  const viewer = await requireRole("professional");
  const [snapshot, profile] = await Promise.all([
    getLiveSnapshot(viewer.id),
    q1<{ available_now: boolean }>(`SELECT available_now FROM profiles WHERE user_id = $1::uuid`, [viewer.id]),
  ]);
  return (
    <>
      <h1 className="display text-5xl sm:text-6xl">
        Mission <span className="display-italic plasma-text">Control</span>
      </h1>
      <p className="mt-2 max-w-2xl text-[var(--ink-soft)]">Contactos, mensajes, agenda y ganancias de tu cuenta, actualizados cada pocos segundos.</p>
      {!viewer.ageVerified && (
        <p role="status" className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3">
          Tu perfil todavía no es visible para nadie. Moderación tiene que verificar tu edad con documentación; mientras tanto puedes preparar tus 33, tu carta y tu reservado.
        </p>
      )}
      <div className="mt-6">
        <MissionControl initial={snapshot} availableNow={profile?.available_now ?? false} simulation={isSimulation} />
      </div>
    </>
  );
}
