import type { NextConfig } from "next";
import { SESSION_COOKIE } from "./src/lib/auth/cookies";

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
    "/**": ["./node_modules/@electric-sql/pglite/dist/**", "./db/migrations/**", "./db/simulation/**"],
  },
  // La portada es estática. Quien trae cookie de sesión recibe la variante dinámica, que comprueba la sesión
  // y cambia dos rótulos («Ir al feed»). La decisión se toma en el enrutado, sin arrancar ninguna función para los demás.
  async rewrites() {
    return { beforeFiles: [{ source: "/", has: [{ type: "cookie", key: SESSION_COOKIE }], destination: "/portada" }] };
  },
  // Los medios de la portada no llevan huella en el nombre: un día en el navegador y, pasado ese día,
  // se sirve la copia mientras se comprueba si hay otra. Sin esto cada visita volvía a preguntar por el vídeo.
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // La cámara y el micrófono solo se permiten dentro del palacio de El Portal Rojo, y solo a la propia app.
      { source: "/portal-rojo", headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" }] },
      { source: "/hero/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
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
