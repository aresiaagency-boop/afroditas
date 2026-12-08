"use client";

import { BadgeCheck, Bookmark, Flag, Heart, Lock, MessageCircle, Play } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { addComment, reportTarget, toggleReaction, toggleSave, type ActionResult } from "@/app/actions";
import { loadComments, type CommentView } from "@/app/social-actions";
import { DiamondAvatar, GlassModal, JewelArt, LiquidDiamondButton, useNotify } from "@/components/diamond";
import { RATING_LABEL, timeAgo, type FeedPost } from "@/lib/types";

const VISIBILITY_LABEL = { public: null, followers: "Solo seguidores", subscribers: "Solo suscriptores" } as const;

export function PostCard({ post, now }: { post: FeedPost; now: number }) {
  const notify = useNotify();
  const [reacted, setReacted] = useState(post.reacted);
  const [count, setCount] = useState(post.reactions);
  const [saved, setSaved] = useState(post.saved);
  const [commentCount, setCommentCount] = useState(post.comments);
  const [comments, setComments] = useState<CommentView[] | null>(null);
  const [draft, setDraft] = useState("");
  const [reporting, setReporting] = useState(false);
  const [pending, start] = useTransition();
  const [reportState, reportAction, reportPending] = useActionState<ActionResult | null, FormData>(reportTarget, null);

  const react = () => {
    const next = !reacted;
    setReacted(next);
    setCount((c) => c + (next ? 1 : -1));
    start(async () => {
      const res = await toggleReaction(post.id);
      if (res.ok) {
        setReacted(res.reacted);
        setCount(res.count);
      } else {
        setReacted(!next);
        setCount((c) => c + (next ? -1 : 1));
        notify({ title: "No se pudo reaccionar", body: res.error });
      }
    });
  };

  const save = () => {
    const next = !saved;
    setSaved(next);
    start(async () => {
      const res = await toggleSave(post.id);
      if (res.ok) notify({ title: res.saved ? "Guardado en Favoritos" : "Quitado de Favoritos" });
      else {
        setSaved(!next);
        notify({ title: "No se pudo guardar", body: res.error });
      }
    });
  };

  const openComments = () => {
    if (comments) return setComments(null);
    start(async () => setComments(await loadComments(post.id)));
  };

  const submitComment = () => {
    const body = draft.trim();
    if (!body) return;
    start(async () => {
      const res = await addComment(post.id, body);
      if (!res.ok) return notify({ title: "Comentario no enviado", body: res.error });
      setDraft("");
      if (res.held) return notify({ title: "Comentario en revisión", body: "Incluye un enlace o dato de contacto; lo revisará moderación." });
      setCommentCount((c) => c + 1);
      setComments(await loadComments(post.id));
    });
  };

  const badge = VISIBILITY_LABEL[post.visibility];
  const collection = RATING_LABEL[post.rating];

  return (
    <article className="ld-card ld-glass ld-plasma overflow-hidden" data-quiet="true" aria-label={`Publicación de ${post.author.displayName}`}>
      <header className="relative flex items-center gap-3 p-4">
        {/* Foto y nombre son un solo enlace al perfil: un objetivo grande; el nombre parte en líneas en vez de cortarse. */}
        <Link href={`/perfil/${post.author.alias}`} className="flex min-w-0 flex-1 items-center gap-3">
          <DiamondAvatar seed={post.author.alias} name={post.author.displayName} size={44} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-semibold leading-snug">
              <span className="min-w-0 [overflow-wrap:anywhere]">{post.author.displayName}</span>
              {post.author.verified && <BadgeCheck className="h-4 w-4 flex-none text-[#c8a2ff]" aria-label="Perfil verificado" />}
            </span>
            <span className="block text-sm text-[var(--ink-soft)]">
              {post.author.city} · <time dateTime={post.createdAt}>{timeAgo(post.createdAt, now)}</time>
            </span>
          </span>
        </Link>
        <button className="ld-btn" data-variant="ghost" data-size="icon" aria-label="Denunciar publicación" onClick={() => setReporting(true)}>
          <Flag className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div className="relative">
        {post.mediaUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- imagen de ejemplo servida desde /demo, ya en su tamaño */}
            <img src={post.mediaUrl} alt={`Imagen de la publicación de ${post.author.displayName}`} width={1080} height={1350} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" data-post-media />
            <span className="ld-chip absolute bottom-3 left-3" data-overlay data-ai-label>
              Imagen creada con IA
            </span>
          </>
        ) : (
          <JewelArt
            seed={post.mediaSeed}
            className={`aspect-[4/5] w-full ${post.unlocked ? "" : "scale-110 blur-2xl saturate-50"}`}
            label={post.unlocked ? `Imagen de la publicación de ${post.author.displayName}` : undefined}
          />
        )}
        {post.unlocked && post.kind === "reel" && (
          <span className="ld-chip absolute left-3 top-3" data-overlay>
            <Play className="h-3.5 w-3.5" aria-hidden="true" /> Vídeo
          </span>
        )}
        {post.unlocked && (collection ?? badge) && (
          <span className="ld-chip absolute right-3 top-3" data-tone="ok" data-overlay data-collection={post.rating}>
            {collection ?? badge}
          </span>
        )}
        {!post.unlocked && (
          <div className="absolute inset-0 grid place-items-center bg-[#100710]/45 p-6 text-center" data-overlay>
            <div>
              <Lock className="mx-auto h-8 w-8" aria-hidden="true" />
              <p className="display mt-3 text-2xl" data-collection={post.rating}>
                {collection ?? badge}
              </p>
              <p className="mx-auto mt-1 max-w-[16rem] text-sm text-[var(--ink-soft)]">
                {post.visibility === "followers" ? "Sigue a esta cuenta para ver la publicación." : collection ? "Es de su colección de pago. Suscríbete a esta cuenta para verla." : "Suscríbete a esta cuenta para ver la publicación."}
              </p>
              <Link href={`/perfil/${post.author.alias}`} className="ld-btn ld-plasma mt-4" data-variant="primary" data-size="sm">
                <span className="relative">Ver perfil</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className="relative p-4">
        {/* Los botones no tienen fondo: se sacan hacia fuera lo que mide su relleno, y así el corazón queda en línea con el texto de abajo y el marcador con el borde derecho. */}
        <div className="-ml-4 -mr-3 flex items-center gap-2">
          <button className="ld-btn" data-variant="ghost" data-size="sm" aria-pressed={reacted} onClick={react} disabled={!post.unlocked}>
            <Heart className="h-5 w-5" fill={reacted ? "#ff1493" : "none"} stroke={reacted ? "#ff1493" : "currentColor"} aria-hidden="true" />
            <span className="data">{count}</span>
            <span className="sr-only">{reacted ? "Quitar me gusta" : "Me gusta"}</span>
          </button>
          <button className="ld-btn" data-variant="ghost" data-size="sm" aria-expanded={!!comments} onClick={openComments} disabled={!post.unlocked}>
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            <span className="data">{commentCount}</span>
            <span className="sr-only">Comentarios</span>
          </button>
          <button className="ld-btn ml-auto" data-variant="ghost" data-size="icon" aria-pressed={saved} aria-label={saved ? "Quitar de Favoritos" : "Guardar en Favoritos"} onClick={save} disabled={!post.unlocked}>
            <Bookmark className="h-5 w-5" fill={saved ? "#c8a2ff" : "none"} stroke={saved ? "#c8a2ff" : "currentColor"} aria-hidden="true" />
          </button>
        </div>
        {post.caption && <p className="mt-2 whitespace-pre-line">{post.caption}</p>}

        {comments && (
          <div className="mt-4">
            <div className="ld-hairline" />
            {comments.length === 0 ? (
              <p className="py-4 text-sm text-[var(--ink-soft)]">Nadie ha comentado todavía. Escribe el primero.</p>
            ) : (
              <ul className="grid gap-3 py-4">
                {comments.map((c) => (
                  <li key={c.id} className="text-sm">
                    <Link href={`/perfil/${c.alias}`} className="font-semibold">
                      {c.displayName}
                    </Link>{" "}
                    <span className="text-[var(--ink-soft)]">{c.body}</span>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submitComment();
              }}
            >
              <label htmlFor={`c-${post.id}`} className="sr-only">
                Escribe un comentario
              </label>
              <span className="ld-field ld-plasma flex-1">
                <input id={`c-${post.id}`} value={draft} maxLength={600} onChange={(e) => setDraft(e.target.value)} placeholder="Escribe un comentario" />
              </span>
              <LiquidDiamondButton type="submit" size="sm" disabled={pending || !draft.trim()}>
                Comentar
              </LiquidDiamondButton>
            </form>
          </div>
        )}
      </div>

      <GlassModal open={reporting} onClose={() => setReporting(false)} title="Denunciar publicación">
        {reportState?.ok ? (
          <div>
            <p>Denuncia enviada. El equipo de moderación la revisará; si el motivo es grave, la publicación ya está retirada.</p>
            <LiquidDiamondButton className="mt-5" onClick={() => setReporting(false)}>
              Cerrar
            </LiquidDiamondButton>
          </div>
        ) : (
          <form action={reportAction} className="grid gap-4">
            <input type="hidden" name="targetType" value="post" />
            <input type="hidden" name="targetId" value={post.id} />
            <fieldset className="grid gap-2">
              <legend className="ld-label">Motivo</legend>
              {[
                ["minor_suspected", "Puede aparecer una persona menor de edad"],
                ["coercion", "Indicios de coacción o de un tercero que la controla"],
                ["non_consensual", "Contenido publicado sin consentimiento"],
                ["impersonation", "Suplanta a otra persona"],
                ["spam", "Spam o estafa"],
                ["other", "Otro motivo"],
              ].map(([value, label]) => (
                <label key={value} className="ld-check rounded-xl px-2 hover:bg-white/5">
                  <input type="radio" name="reason" value={value} required className="h-4 w-4 accent-[#ff1493]" />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
            <div>
              <label className="ld-label" htmlFor={`rd-${post.id}`}>
                Detalles (opcional)
              </label>
              <span className="ld-field ld-plasma">
                <textarea id={`rd-${post.id}`} name="detail" rows={2} maxLength={600} />
              </span>
            </div>
            {reportState && !reportState.ok && <p role="alert" className="text-sm text-[#ff9ad1]">{reportState.error}</p>}
            <div className="flex flex-wrap gap-3">
              <LiquidDiamondButton type="submit" variant="primary" disabled={reportPending}>
                Enviar denuncia
              </LiquidDiamondButton>
              <LiquidDiamondButton type="button" variant="ghost" onClick={() => setReporting(false)}>
                Cancelar
              </LiquidDiamondButton>
            </div>
          </form>
        )}
      </GlassModal>
    </article>
  );
}
