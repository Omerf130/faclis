import type { MetadataRoute } from "next";
import { PWA_ICON_DIR } from "@/lib/pwa/constants";

/** Icon background (approved asset) — independent of in-app theme tokens. */
const SPLASH_BACKGROUND = "#F3EBE3";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Faclis",
    short_name: "Faclis",
    description: "מערכת פרטית לניהול הכנסות, הוצאות, חיסכון והשקעות.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "he",
    background_color: SPLASH_BACKGROUND,
    theme_color: "#080D18",
    orientation: "portrait-primary",
    icons: [
      {
        src: `${PWA_ICON_DIR}/icon-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${PWA_ICON_DIR}/icon-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${PWA_ICON_DIR}/icon-maskable-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: `${PWA_ICON_DIR}/icon-maskable-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}