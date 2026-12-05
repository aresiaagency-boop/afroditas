"use server";

import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { getComments } from "@/lib/repos/social";

export type CommentView = { id: string; body: string; alias: string; displayName: string; createdAt: string };

export async function loadComments(postId: string): Promise<CommentView[]> {
  const viewer = await getViewer();
  if (!viewer || !z.uuid().safeParse(postId).success) return [];
  const rows = await getComments(postId, viewer);
  return rows.map((r) => ({ id: r.id, body: r.body, alias: r.alias, displayName: r.display_name, createdAt: new Date(r.created_at).toISOString() }));
}
