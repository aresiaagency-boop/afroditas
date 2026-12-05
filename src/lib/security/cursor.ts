/** Cursor opaco de paginación (created_at, id) en base64url. */
export type Cursor = { t: string; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c), "utf8").toString("base64url");
}

export function decodeCursor(raw: string | null | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<Cursor>;
    if (typeof c.t !== "string" || typeof c.id !== "string") return null;
    if (Number.isNaN(Date.parse(c.t)) || !UUID.test(c.id)) return null;
    return { t: c.t, id: c.id };
  } catch {
    return null;
  }
}
