import type { Metadata } from "next";

import { SharedValuationView } from "@/components/property/SharedValuationView";

// The token sits in the URL fragment; keep the page out of search engines all the same (WP-0130).
export const metadata: Metadata = { title: "Shared valuation · BizProp+", robots: { index: false, follow: false } };

/** Public page: a read-only valuation opened from an owner's share link (WP-0130, experience map fix F). */
export default function Page() {
  return <SharedValuationView />;
}
