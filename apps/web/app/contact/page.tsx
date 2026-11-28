import type { Metadata } from "next";

import { ContactPage } from "@/components/PublicPages";

export const metadata: Metadata = { title: "Contact us · BizProp+" };

/** Public page (WP-0055). */
export default function Page() {
  return <ContactPage />;
}
