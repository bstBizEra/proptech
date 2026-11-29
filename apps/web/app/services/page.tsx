import type { Metadata } from "next";

import { ServicesPage } from "@/components/PublicPages";

export const metadata: Metadata = { title: "Services · BizProp+" };

/** Public page (WP-0055). */
export default function Page() {
  return <ServicesPage />;
}
