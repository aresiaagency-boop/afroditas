export type Visibility = "public" | "followers" | "subscribers";
export type Universe = "venus" | "hathor" | "ishtar" | "aphrodite";

/** La colección de una publicación: abierta (el gancho) o una de las dos de pago, que solo ven los suscriptores. */
export type Rating = "abierto" | "sexual" | "explicito";
export const RATING_LABEL: Record<Rating, string | null> = { abierto: null, sexual: "Colección Sexual", explicito: "Colección Explícita" };

export type FeedPost = {
  id: string;
  kind: "photo" | "reel" | "story";
  caption: string;
  visibility: Visibility;
  /** Se enseña también cuando la publicación está cerrada: dice qué hay detrás, no lo enseña. */
  rating: Rating;
  mediaSeed: string;
  /** Imagen de ejemplo que va con la aplicación, si la publicación tiene una y quien mira puede verla. */
  mediaUrl: string | null;
  createdAt: string;
  author: { alias: string; displayName: string; verified: boolean; city: string };
  reactions: number;
  comments: number;
  reacted: boolean;
  saved: boolean;
  /** false: el espectador no cumple la visibilidad; el servidor no entrega el medio. */
  unlocked: boolean;
};

export type FeedPage = { posts: FeedPost[]; nextCursor: string | null };

export type ProfileCard = {
  userId: string;
  alias: string;
  displayName: string;
  bio: string;
  city: string;
  universe: Universe | null;
  tags: string[];
  languages: string[];
  verified: boolean;
  availableNow: boolean;
  fromCents: number | null;
};

export type Service = {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  priceCents: number;
  currency: string;
};

export function formatMoney(cents: number, currency = "EUR"): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency, maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
}

export function formatDuration(min: number): string {
  if (min >= 1440) return `${Math.round(min / 1440)} días`;
  if (min >= 60) return min % 60 === 0 ? `${min / 60} h` : `${Math.floor(min / 60)} h ${min % 60} min`;
  return `${min} min`;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return "ahora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}
