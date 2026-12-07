import type { Metadata } from "next";
import { ShineTitle } from "@/components/diamond";
import { ContentStudio } from "@/components/studio/content-studio";
import { requireRole } from "@/lib/auth/session";
import { env, paidProvidersEnabled } from "@/lib/env";
import { getMediaJobs } from "@/lib/repos/studio";
import { requestNow } from "@/lib/now";
import { describeSource } from "@/lib/studio/source";

export const metadata: Metadata = { title: "Contenido" };

export default async function ContentPage() {
  const viewer = await requireRole("professional");
  const jobs = await getMediaJobs(viewer.id);
  return (
    <>
      <ShineTitle tone="diosa" className="text-5xl sm:text-6xl">
        Estudio de <span className="display-italic">contenido</span>
      </ShineTitle>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        Aquí pides portadas, imágenes y vídeos verticales para tu perfil y tus redes. Describes con palabras lo que quieres, o partes de
        una foto, un vídeo o un archivo tuyo, y cuando está listo aparece en tu biblioteca.
      </p>
      <div className="mt-6">
        <ContentStudio
          live={paidProvidersEnabled && !!env.higgsfieldApiKey && !!(env.higgsfieldImageModelPath || env.higgsfieldVideoModelPath)}
          now={requestNow()}
          jobs={jobs.map((j) => ({ id: j.id, kind: j.kind, prompt: j.prompt, provider: j.provider, status: j.status, resultUrl: j.result_url, resultSeed: j.result_seed, error: j.error, createdAt: new Date(j.created_at).toISOString(),
            source: j.source_kind && j.source_name
              ? { kind: j.source_kind, name: j.source_name, summary: describeSource({ kind: j.source_kind, bytes: Number(j.source_bytes ?? 0), width: j.source_width, height: j.source_height, seconds: j.source_seconds }) }
              : null,
          }))}
        />
      </div>
    </>
  );
}
