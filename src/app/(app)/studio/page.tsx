import type { Metadata } from "next";
import { ShineTitle } from "@/components/diamond";
import { MissionControl } from "@/components/studio/mission-control";
import { requireRole } from "@/lib/auth/session";
import { q1 } from "@/lib/db";
import { isSimulation } from "@/lib/env";
import { getLiveSnapshot } from "@/lib/repos/studio";

export const metadata: Metadata = { title: "Panel de control de Diosas" };

export default async function StudioPage() {
  const viewer = await requireRole("professional");
  const [snapshot, profile] = await Promise.all([
    getLiveSnapshot(viewer.id),
    q1<{ available_now: boolean }>(`SELECT available_now FROM profiles WHERE user_id = $1::uuid`, [viewer.id]),
  ]);
  return (
    <>
      <ShineTitle tone="diosa" className="text-5xl sm:text-6xl">
        Panel de control de <span className="display-italic">Diosas</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Aquí ves de un vistazo quién te escribe, quién te ha encendido una llama, tus citas y tus ganancias. Se actualiza solo cada pocos
        segundos. Toca cada línea para abrirla.
      </p>
      {!viewer.ageVerified && (
        <p role="status" className="ld-chip mt-5 !whitespace-normal !rounded-2xl !px-4 !py-3">
          Tu perfil todavía no lo ve nadie. Antes, el equipo de moderación tiene que comprobar tu edad con un documento. Mientras tanto puedes preparar tus 33 experiencias, tu carta de servicios y tu reservado.
        </p>
      )}
      <div className="mt-6">
        <MissionControl initial={snapshot} availableNow={profile?.available_now ?? false} simulation={isSimulation} />
      </div>
    </>
  );
}
