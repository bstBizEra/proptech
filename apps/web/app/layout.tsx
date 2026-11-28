import type { Metadata } from "next";
import { Montserrat, Noto_Sans_Lao } from "next/font/google";
import type { ReactNode } from "react";
import { Suspense } from "react";

import { AuthErrorBanner } from "@/components/AuthErrorBanner";
import { AuthStatus } from "@/components/AuthStatus";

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
        <header className="border-b border-[var(--pt-line)] bg-[var(--pt-surface)]">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
            <a href="/" className="flex items-center gap-2 rounded-md py-1 pr-1">
              {/* In dark mode the mark sits on a white tile, as the kit's app icon does: its slate bar and white cut-lines need a light ground. */}
              <img src="/brand/bizprop-mark.svg" alt="" width={44} height={30}
                className="h-[30px] w-auto dark:box-content dark:rounded-md dark:bg-white dark:px-1.5 dark:py-1" />
              <span className="font-[family-name:var(--font-montserrat)] text-lg font-bold tracking-tight">
                <span className="text-[var(--pt-brand)]">Biz</span><span className="text-[var(--pt-green-ink)]">Prop</span><span className="text-[var(--pt-accent)]">+</span>
              </span>
            </a>
            <AuthStatus />
          </nav>
        </header>
        <Suspense fallback={null}><AuthErrorBanner /></Suspense>
        {children}
      </body>
    </html>
  );
}
