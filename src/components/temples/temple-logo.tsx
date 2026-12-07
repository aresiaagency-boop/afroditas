/** El logotipo de un Templo, o su inicial si no tiene. La imagen se sirve con sesión desde `/api/templos/[slug]/logo`. */
export function TempleLogo({ slug, name, hasLogo, version, size = 56 }: { slug: string; name: string; hasLogo: boolean; version?: string; size?: number }) {
  const box = { width: size, height: size };
  if (!hasLogo) {
    return (
      <span aria-hidden="true" style={box} className="display inline-grid flex-none place-items-center rounded-2xl bg-white/8 text-2xl ring-1 ring-white/15">
        {name.trim().charAt(0).toUpperCase() || "T"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- imagen servida por una ruta propia con sesión; el optimizador de Next no lleva la cookie
    <img src={`/api/templos/${slug}/logo${version ? `?v=${version.slice(0, 12)}` : ""}`} alt={`Logotipo de ${name}`} width={size} height={size} style={box} className="flex-none rounded-2xl bg-white/5 object-contain ring-1 ring-white/15" loading="lazy" decoding="async" />
  );
}
