/**
 * JewelArt — portada procedural determinista (seda + destellos) derivada de una semilla.
 * Es el medio de SIMULACIÓN: sustituye a fotos/vídeos reales mientras no haya
 * almacenamiento de medios conectado. Nunca representa a una persona.
 */
const PALETTE = ["#FF2800", "#FF1493", "#C8A2FF", "#FF00CF", "#D900A8"] as const;

export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Dos decimales bastan en un lienzo de 100 unidades (centésimas de píxel a tamaño normal) y el HTML pesa bastante menos. */
const n = (x: number) => Math.round(x * 100) / 100;

export function JewelArt({
  seed,
  className,
  label,
}: {
  seed: string;
  className?: string;
  /** Texto alternativo; si se omite la imagen es decorativa. */
  label?: string;
}) {
  const h = hashSeed(seed);
  const r = rng(h);
  const id = `j${h.toString(36)}`;
  const pick = () => PALETTE[Math.floor(r() * PALETTE.length)] ?? PALETTE[0];
  const a = pick();
  const b = pick();
  const c = pick();

  const ribbons = Array.from({ length: 4 }, (_, i) => {
    const y0 = 10 + r() * 80;
    const y1 = 10 + r() * 80;
    const c1 = r() * 100;
    const c2 = r() * 100;
    const t = 8 + r() * 22;
    return {
      d: `M -10 ${n(y0)} C 25 ${n(c1)}, 70 ${n(c2)}, 110 ${n(y1)} L 110 ${n(y1 + t)} C 70 ${n(c2 + t * 1.4)}, 25 ${n(c1 + t * 0.6)}, -10 ${n(y0 + t * 1.2)} Z`,
      fill: `url(#${id}-g${i % 3})`,
      opacity: n(0.35 + r() * 0.45),
    };
  });
  const sparks = Array.from({ length: 9 }, () => ({
    x: n(r() * 100),
    y: n(r() * 100),
    s: n(0.35 + r() * 1.1),
    o: n(0.45 + r() * 0.55),
  }));

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role={label ? "img" : "presentation"}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <radialGradient id={`${id}-bg`} cx={`${n(20 + r() * 60)}%`} cy={`${n(10 + r() * 50)}%`} r="95%">
          <stop offset="0%" stopColor={a} stopOpacity="0.55" />
          <stop offset="45%" stopColor="#24102F" />
          <stop offset="100%" stopColor="#100710" />
        </radialGradient>
        {[a, b, c].map((col, i) => (
          <linearGradient key={i} id={`${id}-g${i}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={col} />
            <stop offset="55%" stopColor="#FFF4FC" stopOpacity="0.85" />
            <stop offset="100%" stopColor={[b, c, a][i]} />
          </linearGradient>
        ))}
        <filter id={`${id}-blur`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}-bg)`} />
      <g filter={`url(#${id}-blur)`}>
        {ribbons.map((rb, i) => (
          <path key={i} d={rb.d} fill={rb.fill} opacity={rb.opacity} />
        ))}
      </g>
      {ribbons.slice(0, 2).map((rb, i) => (
        <path key={i} d={rb.d} fill="none" stroke="#FFF4FC" strokeWidth="0.25" opacity="0.5" />
      ))}
      {sparks.map((s, i) => (
        <path
          key={i}
          transform={`translate(${s.x} ${s.y}) scale(${s.s})`}
          d="M0 -3 L0.55 -0.55 L3 0 L0.55 0.55 L0 3 L-0.55 0.55 L-3 0 L-0.55 -0.55 Z"
          fill="#FFF4FC"
          opacity={s.o}
        />
      ))}
    </svg>
  );
}
