import { useId } from "react";

/**
 * Logotipo AFRODITAS: la estrella de ocho puntas de Ishtar, «El Deseo Intenso».
 * Cuerpo de cristal líquido; una llama de plasma (rojo Ferrari → rosa) recorre
 * su contorno y arde a su paso. Con `prefers-reduced-motion` la llama queda fija.
 *
 * Geometría (viewBox ±100): cuatro puntas cardinales estrechas detrás, cuatro
 * diagonales anchas delante y un disco central de tres anillos.
 */
const OUTLINE =
  "M0 -90 L12.57 -33.43 L63.64 -63.64 L33.43 -12.57 L90 0 L33.43 12.57 L63.64 63.64 L12.57 33.43 " +
  "L0 90 L-12.57 33.43 L-63.64 63.64 L-33.43 12.57 L-90 0 L-33.43 -12.57 L-63.64 -63.64 L-12.57 -33.43 Z";
const CARDINAL = "M0 -90 L14 -27 L-14 -27 Z";
const DIAGONAL = "M0 -90 L18.38 -18.38 L0 -8 L-18.38 -18.38 Z";

export function IshtarStar({
  size = 32,
  title,
  flame = true,
  className,
}: {
  size?: number;
  /** Nombre accesible; si se omite, el logotipo es decorativo. */
  title?: string;
  flame?: boolean;
  className?: string;
}) {
  const id = `is${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const big = size >= 72;
  return (
    <svg
      viewBox="-100 -100 200 200"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : "presentation"}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ overflow: "visible" }}
    >
      <defs>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF4FC" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#C8A2FF" stopOpacity="0.5" />
          <stop offset="1" stopColor="#FF1493" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id={`${id}-deep`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF4FC" stopOpacity="0.5" />
          <stop offset="1" stopColor="#24102F" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id={`${id}-fire`} gradientUnits="userSpaceOnUse" x1="-90" y1="90" x2="90" y2="-90">
          <stop offset="0" stopColor="#FF2800" />
          <stop offset="0.55" stopColor="#FF1493" />
          <stop offset="1" stopColor="#FF2800" />
        </linearGradient>
        <radialGradient id={`${id}-core`} cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.5" stopColor="#FF1493" />
          <stop offset="1" stopColor="#FF2800" />
        </radialGradient>
        <filter id={`${id}-glow`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation={big ? 5 : 7} />
        </filter>
      </defs>

      {/* Brasa: el contorno entero respira en rojo. */}
      <path d={OUTLINE} fill="none" stroke={`url(#${id}-fire)`} strokeWidth="9" strokeLinejoin="round" filter={`url(#${id}-glow)`} className="ishtar-ember" />

      {/* Cuerpo de cristal líquido */}
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d={CARDINAL} transform={`rotate(${a})`} fill={`url(#${id}-deep)`} stroke="#FFF4FC" strokeOpacity="0.8" strokeWidth="1.6" strokeLinejoin="round" />
      ))}
      {[45, 135, 225, 315].map((a) => (
        <path key={a} d={DIAGONAL} transform={`rotate(${a})`} fill={`url(#${id}-glass)`} stroke="#FFF4FC" strokeOpacity="0.9" strokeWidth="1.6" strokeLinejoin="round" />
      ))}
      {/* Tallas interiores de cada punta (solo en tamaños que las dejan leer) */}
      {big &&
        [0, 90, 180, 270].map((a) => (
          <g key={a} transform={`rotate(${a})`} fill="none" stroke="#FFF4FC" strokeOpacity="0.7" strokeWidth="1.3" strokeLinejoin="round">
            <path d="M-9 -38 L0 -76 L9 -38" />
            <path d="M-5 -40 L0 -60 L5 -40" />
          </g>
        ))}
      {big &&
        [45, 135, 225, 315].map((a) => (
          <g key={a} transform={`rotate(${a})`} fill="none" stroke="#100710" strokeOpacity="0.55" strokeWidth="1.3" strokeLinejoin="round">
            <path d="M-13 -30 L0 -76 L13 -30" />
            <path d="M-8 -32 L0 -60 L8 -32" />
          </g>
        ))}

      {/* Disco central: tres anillos */}
      <circle r="27" fill="#100710" stroke="#FFF4FC" strokeOpacity="0.9" strokeWidth="1.6" />
      <circle r="18" fill="none" stroke={`url(#${id}-fire)`} strokeWidth={big ? 3 : 5} />
      <circle r="8.5" fill={`url(#${id}-core)`} />
      <ellipse cx="-3" cy="-4" rx="3" ry="2" fill="#FFFFFF" opacity="0.85" />

      {/* Llama de plasma que recorre el contorno */}
      {flame && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={OUTLINE} pathLength={100} stroke={`url(#${id}-fire)`} strokeWidth="11" filter={`url(#${id}-glow)`} className="ishtar-flame" />
          <path d={OUTLINE} pathLength={100} stroke={`url(#${id}-fire)`} strokeWidth="4.5" className="ishtar-flame" />
          <path d={OUTLINE} pathLength={100} stroke="#FFF4FC" strokeWidth="1.6" className="ishtar-flame ishtar-flame-core" />
          <path d={OUTLINE} pathLength={100} stroke={`url(#${id}-fire)`} strokeWidth="9" filter={`url(#${id}-glow)`} className="ishtar-flame ishtar-flame-b" />
          <path d={OUTLINE} pathLength={100} stroke={`url(#${id}-fire)`} strokeWidth="3.5" className="ishtar-flame ishtar-flame-b" />
        </g>
      )}
    </svg>
  );
}
