"use client";

import { notificationHref, notificationKey, type NotificationInbox } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { useLang } from "@/components/useLang";

/**
 * Decisions a person was waiting on (WP-0025). Each line is a catalog message; the details live on
 * the page it opens. Opening one marks it read. A refusal opens the list the person can still see.
 */
export default function NotificationsPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const router = useRouter();
  const [box, setBox] = useState<NotificationInbox | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [markFailed, setMarkFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const r = await bff<NotificationInbox>("notifications");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setBox(r.data);                 // a failed load is not an empty inbox
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Opening still goes to the page the person asked for if marking it read fails; the item stays unread.
  const open = async (n: NotificationInbox["items"][number]) => {
    if (!n.read) await bff(`notifications/${n.id}/read`, { method: "POST" });
    router.push(notificationHref(n));
  };
  // A refused "mark all" keeps the list as it was and says why (WP-0094).
  const readAll = async () => {
    setMarkFailed(null);
    const r = await bff("notifications/read-all", { method: "POST" });
    if (!r.ok) { setMarkFailed(errorKey(r.status, r.data)); return; }
    await load();
  };

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{m("notificationsTitle")}</h1>
          <p className="text-sm text-[var(--pt-muted)]">{m("notificationsHint")}</p>
        </div>
        {!!box?.unread && (
          <button type="button" data-testid="mark-all-read" onClick={() => void readAll()}
            className="rounded-md border border-[var(--pt-line)] px-3 py-1.5 text-sm">{m("markAllRead")}</button>
        )}
      </header>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="notifications-load-error" />}
      {markFailed && <Notice kind="error" testId="mark-read-error">{m("notSaved")} {m(markFailed as MessageKey)}</Notice>}
      {box?.items.length === 0 && <p data-testid="no-notifications" className="text-sm">{m("noNotifications")}</p>}
      <ul className="flex flex-col gap-2" data-testid="notifications">
        {box?.items.map((n) => (
          <li key={n.id}>
            <button type="button" data-testid={`notification-${n.kind}-${n.outcome}`} data-read={n.read} data-href={notificationHref(n)} onClick={() => void open(n)}
              className={`w-full rounded-lg border p-3 text-left ${n.read ? "border-[var(--pt-line)] bg-[var(--pt-surface)]"
                : "border-[var(--pt-brand)] bg-[var(--pt-warn-bg)] font-medium"}`}>
              <span className="block">{m(notificationKey(n))}</span>
              <span className="block text-xs text-[var(--pt-muted)]">{when(n.created_at, lang)}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
