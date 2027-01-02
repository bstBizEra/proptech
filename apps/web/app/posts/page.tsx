import type { Metadata } from "next";

import { PostsPage } from "@/components/Posts";

export const metadata: Metadata = { title: "Property posts · BizProp+" };

/** Public page (WP-0159). */
export default function Page() {
  return <PostsPage />;
}
