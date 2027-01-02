import type { MetadataRoute } from "next";
import { withBasePath } from "@/lib/asset-path";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Почта Радости — студия печати и подарки",
    short_name: "Почта Радости",
    description:
      "Фотопечать на кружках от 30 минут, текстиль, дипломы, аниме и K-pop подарки в Нальчике (ТРК «Галерея», -1 этаж).",
    id: withBasePath("/"),
    start_url: withBasePath("/"),
    scope: withBasePath("/"),
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#E11D48",
    lang: "ru",
    icons: [
      {
        src: withBasePath("/icons/icon-192.png"),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: withBasePath("/icons/icon-192.png"),
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: withBasePath("/icons/icon-512.png"),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: withBasePath("/icons/icon-512.png"),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: withBasePath("/favicon.ico"),
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
  };
}
