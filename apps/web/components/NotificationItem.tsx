import { notificationHref, notificationKey, type NotificationInbox } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useRouter } from "next/navigation";

import { bff } from "./bff";
import { when } from "./DocumentsPanel";

/** One notification, on its own page and on Home (WP-0167): pressing it marks it read and opens what it is about. */
export function NotificationItem({ n, lang }: { n: NotificationInbox["items"][number]; lang: Lang }) {
  const router = useRouter();
  // Opening still goes to the page the person asked for if marking it read fails; the item stays unread.
  const open = async () => {
    if (!n.read) await bff(`notifications/${n.id}/read`, { method: "POST" });
    router.push(notificationHref(n));
  };
  return (
    <button type="button" data-testid={`notification-${n.kind}-${n.outcome}`} data-read={n.read} data-href={notificationHref(n)} onClick={() => void open()}
      className={`w-full rounded-lg border p-3 text-left ${n.read ? "border-[var(--pt-line)] bg-[var(--pt-surface)]"
        : "border-[var(--pt-brand)] bg-[var(--pt-warn-bg)] font-medium"}`}>
      <span className="block">{t(lang, notificationKey(n) as MessageKey)}</span>
      <span className="block text-xs text-[var(--pt-muted)]">{when(n.created_at, lang)}</span>
    </button>
  );
}
