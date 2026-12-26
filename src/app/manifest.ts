
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BRINLO – Learn, Study, Grow",
    short_name: "BRINLO",
    description:
      "Your AI-powered learning companion. Learn smarter, study better and grow with BRINLO.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#FAFAFC",
    theme_color: "#302B85",
    orientation: "portrait",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
