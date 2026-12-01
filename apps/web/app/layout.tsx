import type { Metadata } from "next";
import { Montserrat, Noto_Sans_Lao } from "next/font/google";
import type { ReactNode } from "react";
import { Suspense } from "react";

import { AuthErrorBanner } from "@/components/AuthErrorBanner";
import { SiteHeader } from "@/components/SiteHeader";

import "./globals.css";

// Brand face for Latin text; Montserrat has no Lao glyphs, so Lao falls through to Noto Sans Lao.
const montserrat = Montserrat({ subsets: ["latin", "latin-ext"], variable: "--font-montserrat", display: "swap" });
const notoLao = Noto_Sans_Lao({ subsets: ["lao"], variable: "--font-noto-lao", display: "swap" });

export const metadata: Metadata = {
  title: "BizProp+",
  description: "Real assets, real opportunities: property records and valuation in the Lao PDR",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="lo" className={`${montserrat.variable} ${notoLao.variable}`}>
      <body>
        <SiteHeader />
        <Suspense fallback={null}><AuthErrorBanner /></Suspense>
        {/* The skip link's target; focusable so the jump moves keyboard focus too, not only the scroll. */}
        <div id="content" tabIndex={-1}>{children}</div>
      </body>
    </html>
  );
}
