import type { ReactNode } from "react";

import { StaffShell } from "@/components/staff/StaffShell";

export default function ValuerLayout({ children }: { children: ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
