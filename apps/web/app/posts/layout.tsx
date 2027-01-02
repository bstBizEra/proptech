import type { ReactNode } from "react";

import { WorkspaceLayout } from "@/components/WorkspaceShell";

export default function Layout({ children }: { children: ReactNode }) {
  return <WorkspaceLayout>{children}</WorkspaceLayout>;
}
