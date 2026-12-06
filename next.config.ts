import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Contenido para adultos: etiqueta RTA para filtros parentales.
  { key: "Rating", value: "RTA-5042-1996-1400-1577-RTA" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PGlite (modo simulación) y pg cargan binarios/wasm propios: no empaquetar.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@electric-sql/pglite/dist/**", "./db/migrations/**"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // «Heritage» pasó a llamarse «Las Diosas»: los enlaces antiguos siguen llegando.
  async redirects() {
    return [{ source: "/heritage", destination: "/diosas", permanent: true },
      // El Portal Rojo se llamó Redoor durante su construcción.
      { source: "/redoor", destination: "/portal-rojo", permanent: true },
      { source: "/redoor/:path*", destination: "/portal-rojo/:path*", permanent: true }];
  },
};

export default nextConfig;
