"use client";

import type { NotificationInbox } from "@proptech/api-client";
import { t, type Lang } from "@proptech/i18n";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { bff } from "./bff";

/** Header link to the inbox with the unread count; refreshed on every navigation (no polling loop). */
export function NotificationsBell({ lang, className, current, onUnread }: {
  lang: Lang; className: string; current?: "page"; onUnread?: (n: number) => void;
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
      {t(lang, "navNotifications")}
      {unread > 0 && (
        <span data-testid="unread-count" aria-label={`${unread} ${t(lang, "unreadNotifications")}`}
          className="ml-1.5 rounded-full bg-[var(--pt-brand)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--pt-brand-ink)]">
          {unread}
        </span>
      )}
    </a>
  );
}
