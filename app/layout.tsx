import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { WhatsAppFloatingButton } from "@/components/whatsapp-floating-button";
import { AnalyticsConsent } from "@/components/analytics-consent";
import { SiteFooter } from "@/components/site-footer";
import { MateMenuProvider } from "@/components/mate-menu-context";
import { getMateMenuCategories } from "@/services/cached-public-catalog";
import { SeasonMark } from "@/components/season-mark";
import { Suspense } from "react";
import { shareImage } from "@/lib/seo/share-image";
import { openGraphBase } from "@/lib/seo/metadata";
import { getSiteUrl } from "@/lib/seo/site-url";
import { christmasSeasonScript } from "@/lib/seasonal/christmas";
import { newYearSeasonScript } from "@/lib/seasonal/new-year";
import "./globals.css";
import "./temporadas.css";
import "./navidad.css";
import "./anio-nuevo.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteDescription =
  "Perfumes importados y árabes, mates, termos, accesorios y regalos. Te ayudamos a elegir según tus gustos, ocasión y presupuesto.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "SFSTORE Importados",
    template: "%s | SFSTORE Importados",
  },
  description: siteDescription,
  keywords: [
    "perfumes importados",
    "perfumes árabes",
    "mates",
    "termos",
    "regalos",
    "SFSTORE Importados",
  ],
  authors: [{ name: "SFSTORE Importados" }],
  creator: "SFSTORE Importados",
  // No og:url or canonical here: pages without metadata of their own (cart, checkout, receipts) would inherit them
  // and claim to be the home page. Public pages set both through pageMetadata().
  openGraph: {
    ...openGraphBase,
    title: "SFSTORE Importados",
    description: siteDescription,
    images: [shareImage],
  },
  twitter: {
    card: "summary",
    title: "SFSTORE Importados",
    description: siteDescription,
    images: [shareImage.url],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es-AR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // The season script below marks this element before React hydrates it.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: christmasSeasonScript() }} />
        <script dangerouslySetInnerHTML={{ __html: newYearSeasonScript() }} />
      </head>
      <body className="min-h-full flex flex-col">
        <SeasonMark />
        <MateMenuProvider categories={await getMateMenuCategories()}>{children}</MateMenuProvider>
        <SiteFooter />
        <WhatsAppFloatingButton />
        <Suspense fallback={null}><AnalyticsConsent /></Suspense>
      </body>
    </html>
  );
}

