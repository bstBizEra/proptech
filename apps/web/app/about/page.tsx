import type { Metadata } from "next";

import { AboutPage } from "@/components/PublicPages";

export const metadata: Metadata = { title: "About us · BizProp+" };

/** Public page (WP-0055). */
export default function Page() {
  return <AboutPage />;
}
