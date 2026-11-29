import type { Metadata } from "next";

import { ProjectsPage } from "@/components/PublicPages";

export const metadata: Metadata = { title: "Projects · BizProp+" };

/** Public page (WP-0055). */
export default function Page() {
  return <ProjectsPage />;
}
