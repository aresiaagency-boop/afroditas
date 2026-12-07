import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { JewelArt } from "./jewel-art";

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/* ── LivingPlasmaBorder ─────────────────────────────────────── */
export function LivingPlasmaBorder({
  children,
  className,
  radius,
  quiet,
  style,
}: {
  children: ReactNode;
  className?: string;
  radius?: string;
  /** Borde atenuado para superficies secundarias. */
  quiet?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      className={cx("ld-plasma", className)}
      data-quiet={quiet ? "true" : undefined}
      style={{ ...(radius ? ({ "--r": radius } as CSSProperties) : null), ...style }}
    >
      {children}
    </div>
  );
}

/* ── DiamondCard ────────────────────────────────────────────── */
export function DiamondCard({
  children,
  className,
  plasma = "quiet",
  as: Tag = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  plasma?: "live" | "quiet" | "none";
  as?: "section" | "article" | "div" | "aside" | "li";
} & Omit<ComponentProps<"section">, "className" | "children" | "ref">) {
  return (
    <Tag
      className={cx("ld-card ld-glass min-w-0", plasma !== "none" && "ld-plasma", className)}
      data-quiet={plasma === "quiet" ? "true" : undefined}
      {...rest}
    >
      <span className="ld-facet" aria-hidden="true" />
      <div className="relative min-w-0">{children}</div>
    </Tag>
  );
}

/* ── LiquidDiamondButton ────────────────────────────────────── */
/**
 * `diamond`: plata y hielo, texto oscuro (masculino). `rose`: rosa que resplandece.
 * Las dos llevan un destello que las cruza solo, sin esperar al cursor.
 */
export type ButtonVariant = "primary" | "glass" | "ghost" | "diamond" | "rose";

type BtnBase = {
  variant?: ButtonVariant;
  size?: "md" | "sm" | "icon";
  children: ReactNode;
  className?: string;
};

/** El borde de plasma vivo acompaña a `primary` y `glass`; `diamond` y `rose` traen su propio resplandor. */
function hasPlasmaRing(variant: ButtonVariant) {
  return variant === "primary" || variant === "glass";
}

export function LiquidDiamondButton({
  variant = "glass",
  size = "md",
  className,
  children,
  ...rest
}: BtnBase & Omit<ComponentProps<"button">, "className" | "children">) {
  return (
    <button
      className={cx("ld-btn", hasPlasmaRing(variant) && "ld-plasma", className)}
      data-variant={variant}
      data-size={size}
      data-quiet={variant === "glass" ? "true" : undefined}
      {...rest}
    >
      {variant !== "ghost" && <span className="ld-facet" aria-hidden="true" />}
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

export function LiquidDiamondLink({
  variant = "glass",
  size = "md",
  className,
  children,
  href,
  ...rest
}: BtnBase & { href: string } & Omit<ComponentProps<typeof Link>, "className" | "children" | "href">) {
  return (
    <Link
      href={href}
      className={cx("ld-btn", hasPlasmaRing(variant) && "ld-plasma", className)}
      data-variant={variant}
      data-size={size}
      data-quiet={variant === "glass" ? "true" : undefined}
      {...rest}
    >
      {variant !== "ghost" && <span className="ld-facet" aria-hidden="true" />}
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </Link>
  );
}

/* ── PlasmaInput ────────────────────────────────────────────── */
export function PlasmaInput({
  label,
  hint,
  id,
  className,
  ...rest
}: { label: string; hint?: string; id: string } & ComponentProps<"input">) {
  return (
    <div className={className}>
      <label className="ld-label" htmlFor={id}>
        {label}
      </label>
      <span className="ld-field ld-plasma">
        <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      </span>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 ml-1.5 text-xs text-[var(--ink-faint)]">
          {hint}
        </p>
      )}
    </div>
  );
}

export function PlasmaTextarea({
  label,
  id,
  className,
  ...rest
}: { label: string; id: string } & ComponentProps<"textarea">) {
  return (
    <div className={className}>
      <label className="ld-label" htmlFor={id}>
        {label}
      </label>
      <span className="ld-field ld-plasma">
        <textarea id={id} rows={3} {...rest} />
      </span>
    </div>
  );
}

export function PlasmaSelect({
  label,
  id,
  className,
  children,
  ...rest
}: { label: string; id: string } & ComponentProps<"select">) {
  return (
    <div className={className}>
      <label className="ld-label" htmlFor={id}>
        {label}
      </label>
      <span className="ld-field ld-plasma">
        <select id={id} {...rest}>
          {children}
        </select>
      </span>
    </div>
  );
}

/* ── DiamondAvatar ──────────────────────────────────────────── */
export function DiamondAvatar({
  seed,
  name,
  size = 48,
  ring = "plasma",
  className,
}: {
  seed: string;
  name: string;
  size?: number;
  ring?: "plasma" | "none";
  className?: string;
}) {
  const initial = name.trim().charAt(0).toUpperCase();
  return (
    <span
      className={cx("ld-avatar", ring === "plasma" && "ld-plasma", className)}
      data-ring={ring}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Avatar de ${name}`}
    >
      <span className="ld-avatar-inner relative grid place-items-center">
        <JewelArt seed={`avatar:${seed}`} className="absolute inset-0 h-full w-full" />
        <span
          className="display-italic relative text-white"
          style={{ fontSize: size * 0.42, textShadow: "0 1px 6px rgb(0 0 0 / .7)" }}
          aria-hidden="true"
        >
          {initial}
        </span>
      </span>
    </span>
  );
}

/* ── DiamondGallery ─────────────────────────────────────────── */
export function DiamondGallery({
  items,
}: {
  items: Array<{ id: string; seed: string; label: string; href?: string; badge?: string }>;
}) {
  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-[var(--ink-soft)]">
        Aún no hay publicaciones en esta galería.
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:gap-3">
      {items.map((it) => {
        // El rótulo va debajo de la miniatura, no encima: en tres columnas de móvil un chip sobre la imagen se cortaba.
        const tile = (
          <span className="group block">
            <span className="relative block aspect-[4/5] overflow-hidden rounded-2xl ring-1 ring-white/15">
              <JewelArt
                seed={it.seed}
                label={it.label}
                className="h-full w-full transition-transform duration-700 ease-[var(--ease-liquid)] group-hover:scale-[1.07]"
              />
            </span>
            {it.badge && <span className="mt-1.5 block text-xs font-semibold leading-snug text-[var(--ink-soft)] [overflow-wrap:anywhere]">{it.badge}</span>}
          </span>
        );
        return (
          <li key={it.id}>
            {it.href ? (
              <Link href={it.href} aria-label={it.label}>
                {tile}
              </Link>
            ) : (
              tile
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ── LiquidSearch ───────────────────────────────────────────── */
export function LiquidSearch({
  action,
  defaultValue,
  placeholder = "Alias, ciudad o etiqueta",
  name = "q",
}: {
  action: string;
  defaultValue?: string;
  placeholder?: string;
  name?: string;
}) {
  return (
    <form action={action} role="search" className="ld-field ld-plasma flex items-center !rounded-full" style={{ "--r": "999px" } as CSSProperties}>
      <label htmlFor="liquid-search" className="sr-only">
        Buscar
      </label>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-[1.05rem] h-5 w-5 flex-none text-[var(--ink-soft)]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.2-3.2" />
      </svg>
      <input
        id="liquid-search"
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="min-w-0 flex-1 pl-3"
      />
    </form>
  );
}

/* ── DiamondDashboard ───────────────────────────────────────── */
export function DiamondDashboard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("grid gap-4 md:grid-cols-6 lg:grid-cols-12", className)}>{children}</div>;
}

export function DiamondStat({
  label,
  value,
  detail,
  className,
  live,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  className?: string;
  live?: boolean;
}) {
  return (
    <DiamondCard className={cx("p-5", className)} plasma={live ? "live" : "quiet"} as="div">
      <p className="eyebrow flex items-center gap-2">
        {live && <span className="ld-pulse" aria-hidden="true" />}
        {label}
      </p>
      <p className="data mt-3 text-4xl font-semibold leading-none">{value}</p>
      {detail && <p className="mt-2 text-sm text-[var(--ink-soft)]">{detail}</p>}
    </DiamondCard>
  );
}

export function SimBadge({ children = "Simulación" }: { children?: ReactNode }) {
  return (
    <span className="ld-chip" data-tone="warn" title="Dato de demostración: no procede de un servicio real">
      {children}
    </span>
  );
}

/* ── Títulos con luz propia ─────────────────────────────────── */
/**
 * El tono dice para quién es la pantalla: `diosa` (Amantes), `amado` (Amados),
 * `safe` (seguridad) y `plasma` (administración y la frase de la casa).
 */
/** `fuego` es rojo incandescente y solo lo lleva el nombre de El Portal Rojo. `diamante` es rosa diamante de plasma: los títulos de las salas del palacio. */
export type ShineTone = "diosa" | "amado" | "safe" | "plasma" | "fuego" | "diamante";

export function shineClass(tone: ShineTone) {
  return `shine shine-${tone}`;
}

/** En las pantallas compartidas el título toma el tono de quien mira. */
export function toneForRole(role: "admin" | "professional" | "member"): ShineTone {
  return role === "professional" ? "diosa" : role === "member" ? "amado" : "plasma";
}

/** Estrella polar de cuatro puntas que titila. Decorativa: va junto a los títulos del Amado. */
export function Polaris({ className }: { className?: string }) {
  return (
    <svg className={cx("polaris", className)} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      <path d="M0 -50 L7 -7 L50 0 L7 7 L0 50 L-7 7 L-50 0 L-7 -7 Z" fill="#fff" />
    </svg>
  );
}

/**
 * Título iluminado. El degradado va en un tramo en línea para que siga al texto
 * aunque parta en varias líneas; con tono `amado` añade la estrella polar.
 */
export function ShineTitle({
  tone,
  as: Tag = "h1",
  star = tone === "amado",
  className,
  children,
  ...rest
}: {
  tone: ShineTone;
  as?: "h1" | "h2" | "h3" | "p";
  /** Estrella polar al final. Por defecto, solo en el tono `amado`. */
  star?: boolean;
  className?: string;
  children: ReactNode;
} & Omit<ComponentProps<"h1">, "className" | "children" | "ref">) {
  return (
    <Tag className={cx("display", className)} {...rest}>
      <span className={shineClass(tone)}>{children}</span>
      {star && <Polaris />}
    </Tag>
  );
}

/* ── Fold ───────────────────────────────────────────────────── */
/**
 * Panel plegable. Cerrado ocupa una línea: punto que respira, título, pista y cifra.
 * Es un <details> nativo: funciona sin JavaScript y con teclado.
 */
export function Fold({
  title,
  hint,
  value,
  open,
  tone,
  shine,
  name,
  className,
  children,
}: {
  title: ReactNode;
  /** Una línea que resume el contenido cuando está cerrado. */
  hint?: ReactNode;
  /** Cifra o estado a la derecha. */
  value?: ReactNode;
  open?: boolean;
  tone?: "pink" | "ferrari" | "lilac";
  /** Título más grande y con luz propia, en el tono indicado. */
  shine?: ShineTone;
  /** Los paneles con el mismo nombre se cierran entre sí. */
  name?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={cx("ld-fold", className)} open={open} data-tone={tone} data-shine={shine} name={name}>
      <summary>
        <span className="ld-beat" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="ld-fold-title">{shine ? <span className={shineClass(shine)}>{title}</span> : title}</span>
          {hint && <span className="ld-fold-hint">{hint}</span>}
        </span>
        {value != null && <span className="ld-fold-value data">{value}</span>}
        <ChevronDown className="ld-fold-chev" aria-hidden="true" />
      </summary>
      <div className="ld-fold-body">{children}</div>
    </details>
  );
}

export { cx };
