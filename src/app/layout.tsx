import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import "@/styles/globals.scss";
import { PwaInstallProvider } from "@/components/pwa/PwaInstallContext";
import { PWA_ICON_DIR } from "@/lib/pwa/constants";
import { THEME_BOOT_SCRIPT } from "@/lib/user/theme";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-heebo",
});

export const metadata: Metadata = {
  title: {
    default: "Faclis — ניהול פיננסי אישי",
    template: "%s | Faclis",
  },
  description: "מערכת פרטית לניהול הכנסות, הוצאות, חיסכון והשקעות — לכל משתמש מרחב פיננסי עצמאי.",
  applicationName: "Faclis",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: `${PWA_ICON_DIR}/favicon.ico`, sizes: "any" }],
    apple: [{ url: `${PWA_ICON_DIR}/apple-touch-icon.png`, sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Faclis",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#080D18",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="he"
      dir="rtl"
      className={heebo.variable}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <PwaInstallProvider>{children}</PwaInstallProvider>
      </body>
    </html>
  );
}