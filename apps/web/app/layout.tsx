import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "PropTech — Location",
  description: "Select a property location in the Lao PDR",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="lo">
      <body>{children}</body>
    </html>
  );
}
