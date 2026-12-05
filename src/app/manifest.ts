import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AFRODITAS",
    short_name: "AFRODITAS",
    description: "Red social privada para adultos.",
    start_url: "/feed",
    display: "standalone",
    background_color: "#100710",
    theme_color: "#100710",
    lang: "es",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
