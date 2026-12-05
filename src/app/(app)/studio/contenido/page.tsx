import type { Metadata } from "next";
import { ContentStudio } from "@/components/studio/content-studio";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { getMediaJobs } from "@/lib/repos/studio";
import { requestNow } from "@/lib/now";

export const metadata: Metadata = { title: "Contenido" };

export default async function ContentPage() {
  const viewer = await requireRole("professional");
  const jobs = await getMediaJobs(viewer.id);
  return (
    <>
      <h1 className="display text-5xl sm:text-6xl">
        Estudio de <span className="display-italic plasma-text">contenido</span>
      </h1>
      <p className="mt-2 max-w-2xl text-[var(--ink-soft)]">Portadas, imágenes artísticas y vídeos verticales para tu perfil y tus redes.</p>
      <div className="mt-6">
        <ContentStudio
          live={!!env.higgsfieldApiKey && !!(env.higgsfieldImageModelPath || env.higgsfieldVideoModelPath)}
          now={requestNow()}
          jobs={jobs.map((j) => ({ id: j.id, kind: j.kind, prompt: j.prompt, provider: j.provider, status: j.status, resultUrl: j.result_url, resultSeed: j.result_seed, error: j.error, createdAt: new Date(j.created_at).toISOString() }))}
        />
      </div>
    </>
  );
}
