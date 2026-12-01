"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useState, type ReactNode } from "react";

import { Notice } from "../Field";
import { useLang } from "../useLang";
import { AdminGate } from "./AdminGate";

export type AdminMessage = { kind: "error" | "ok"; key: MessageKey } | null;

/** One /admin route (WP-0118): access gate, heading, the decision note, and a result notice that stays in view
 *  while the reviewer scrolls (WP-0116, UI-01). The body gets the language and the notice setter. */
export function AdminPage({ title, children }: {
  title: MessageKey; children: (ctx: { lang: Lang; onMessage: (m: AdminMessage) => void }) => ReactNode;
}) {
  return <AdminGate><Body title={title}>{children}</Body></AdminGate>;
}

function Body({ title, children }: Parameters<typeof AdminPage>[0]) {
  const [lang] = useLang();
  const [message, setMessage] = useState<AdminMessage>(null);
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
      <header>
        <h1 className="text-2xl font-semibold">{t(lang, title)}</h1>
        <p className="text-sm text-[var(--pt-muted)]">{t(lang, "adminNote")}</p>
      </header>
      {message && <div className="sticky top-2 z-10"><Notice kind={message.kind} testId="admin-message">{t(lang, message.key)}</Notice></div>}
      {children({ lang, onMessage: setMessage })}
    </main>
  );
}
