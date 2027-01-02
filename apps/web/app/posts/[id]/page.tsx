import type { Metadata } from "next";

import { PostPage } from "@/components/Posts";

export const metadata: Metadata = { title: "Property post · BizProp+" };

/** Public page (WP-0159). */
export default function Page() {
  return <PostPage />;
}
