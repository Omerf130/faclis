import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import "@/styles/globals.scss";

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
};

export const viewport: Viewport = {
  themeColor: "#080D18",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="he"
      dir="rtl"
      className={heebo.variable}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}