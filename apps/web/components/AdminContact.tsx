"use client";

import type { Enquiry } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "./bff";
import { when } from "./DocumentsPanel";
import { LoadFailed } from "./LoadFailed";

type Message = { kind: "error" | "ok"; key: MessageKey } | null;

/**
 * Contact messages (WP-0056): what people sent from the Contact us page. Administrators read them and
 * mark each one handled once replied to; every message is deleted 12 months after it arrived.
 */
export function AdminContact({ lang, onMessage }: { lang: Lang; onMessage: (m: Message) => void }) {
  const m = (k: MessageKey) => t(lang, k);
  const [status, setStatus] = useState<"OPEN" | "HANDLED">("OPEN");
  const [items, setItems] = useState<Enquiry[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);

  const load = useCallback(async () => {
    const r = await bff<Enquiry[]>(`admin/contact?status=${status}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setItems(r.data);
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const handled = async (id: string) => {
    onMessage(null);
    const r = await bff(`admin/contact/${id}/handled`, { method: "POST" });
    onMessage(r.ok ? { kind: "ok", key: "decided" } : { kind: "error", key: errorKey(r.status, r.data) });
    await load();
  };

  const tab = (s: "OPEN" | "HANDLED", label: MessageKey) => (
    <button type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
      className={`rounded-md px-3 py-1.5 text-sm font-medium ${status === s ? "bg-[var(--pt-brand-tint)] text-[var(--pt-brand)]" : "border border-[var(--pt-line)]"}`}>
      {m(label)}
    </button>
  );

  return (
    <section aria-labelledby="q-contact" className="flex flex-col gap-3" data-testid="admin-contact">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="q-contact" className="text-lg font-semibold">{m("adminContactTitle")} {items && `(${items.length})`}</h2>
        <div className="flex gap-1">{tab("OPEN", "contactShowOpen")}{tab("HANDLED", "contactShowHandled")}</div>
      </div>
      <p className="text-sm text-[var(--pt-muted)]">{m("adminContactNote")}</p>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="contact-load-error" />}
      {items?.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
      <ul className="flex flex-col gap-3">
        {items?.map((e) => (
          <li key={e.id} className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" data-testid="contact-item">
            <p className="font-semibold">{e.name}{e.organisation && <span className="font-normal text-[var(--pt-muted)]"> · {e.organisation}</span>}</p>
            <p className="text-xs text-[var(--pt-muted)]">
              {m(`contactTopic_${e.topic}` as MessageKey)} · {when(e.received_at, lang)} · {m("contactDeletedOn")} {when(e.expires_at, lang)}
            </p>
            {/* What the sender typed is shown as text only, never as markup or a link. */}
            <p className="mt-2 whitespace-pre-wrap break-words">{e.message}</p>
            <p className="mt-2 text-sm"><span className="font-medium">{m("contactReach")}:</span> <span className="select-all break-all">{e.reach}</span></p>
            {!e.handled_at && (
              <button type="button" className="mt-3 rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)]"
                onClick={() => void handled(e.id)}>{m("contactMarkHandled")}</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
