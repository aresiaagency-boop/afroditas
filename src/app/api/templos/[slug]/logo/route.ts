import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth/session";
import { templeLogo } from "@/lib/repos/house";

/**
 * El logotipo de un Templo. Hace falta sesión. Se sirve con el tipo comprobado al guardarlo (PNG, JPEG o WebP)
 * y sin dejar que el navegador lo interprete como otra cosa.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Sesión requerida" }, { status: 401 });
  const { slug } = await params;
  const logo = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ? await templeLogo(slug, viewer) : null;
  if (!logo) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const etag = `"${logo.sha256.slice(0, 32)}"`;
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers: { ETag: etag } });
  return new NextResponse(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.mime,
      "Content-Length": String(logo.bytes.length),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, max-age=300",
      ETag: etag,
    },
  });
}
