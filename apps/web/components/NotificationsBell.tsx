"use client";

import type { NotificationInbox } from "@proptech/api-client";
import { t, type Lang } from "@proptech/i18n";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { bff } from "./bff";

/** Header link to the inbox with the unread count; refreshed on every navigation (no polling loop). */
export function NotificationsBell({ lang, className, current, onUnread, icon }: {
  lang: Lang; className: string; current?: "page"; onUnread?: (n: number) => void; icon?: boolean;
}) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    void bff<NotificationInbox>("notifications").then((r) => {
      const n = r.ok ? r.data.unread : 0;
      setUnread(n);
      onUnread?.(n); // the phone menu button repeats the count while the menu is closed (WP-0112)
    });
  }, [pathname, onUnread]);
  return (
    <a href="/notifications" data-testid="notifications-link" aria-current={current} className={className}>
      {/* The ERP top bar shows a bell (WP-0148); its name stays for screen readers. */}
      {icon ? <>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        <span className="sr-only">{t(lang, "navNotifications")}</span>
      </> : t(lang, "navNotifications")}
      {unread > 0 && (
        <span data-testid="unread-count" aria-label={`${unread} ${t(lang, "unreadNotifications")}`}
          className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${icon
            ? "absolute -right-0.5 -top-0.5 min-w-5 bg-[var(--pt-accent)] px-1.5 text-center text-[var(--pt-deep)]"
            : "ml-1.5 bg-[var(--pt-brand)] text-[var(--pt-brand-ink)]"}`}>
          {unread}
        </span>
      )}
    </a>
  );
}
