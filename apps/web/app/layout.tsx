import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";

import { AuthErrorBanner } from "@/components/AuthErrorBanner";
import { AuthStatus } from "@/components/AuthStatus";

import "./globals.css";

export const metadata: Metadata = {
  title: "PropTech — Location",
  description: "Select a property location in the Lao PDR",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="lo">
      <body>
        <header className="border-b border-[var(--pt-line)] bg-[var(--pt-surface)]">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2">
            <a href="/" className="font-semibold">PropTech</a>
            <AuthStatus />
          </nav>
        </header>
        <Suspense fallback={null}><AuthErrorBanner /></Suspense>
        {children}
      </body>
    </html>
  );
}
