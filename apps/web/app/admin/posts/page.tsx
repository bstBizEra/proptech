"use client";

import type { MyPost } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Field, inputClass } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { PostBody } from "@/components/Posts";
import { AdminPage, type AdminMessage } from "@/components/staff/AdminPage";
import { primaryAction, secondaryAction } from "@/components/WorkspaceShell";

const TABS = ["PENDING", "PUBLISHED", "REJECTED"] as const;

/** The approval desk for property posts (WP-0159): nothing goes public, or stays public, without an administrator. */
export default function AdminPostsPage() {
  return <AdminPage title="adminPostsTitle">{(ctx) => <Desk {...ctx} />}</AdminPage>;
}

function Desk({ lang, onMessage }: { lang: Lang; onMessage: (m: AdminMessage) => void }) {
  const m = (k: MessageKey) => t(lang, k);
  const [status, setStatus] = useState<(typeof TABS)[number]>("PENDING");
  const [items, setItems] = useState<MyPost[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);

  const load = useCallback(async () => {
    const r = await bff<MyPost[]>(`admin/posts?status=${status}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    setItems(r.ok ? r.data : null);
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const decide = async (p: MyPost, decision: "APPROVE" | "REJECT", note: string | null) => {
    onMessage(null);
    const r = await bff(`admin/posts/${p.id}/decision`, { method: "POST", body: { version: p.version, decision, note } });
    onMessage(r.ok ? { kind: "ok", key: "decided" } : { kind: "error", key: errorKey(r.status, r.data) });
    await load();
  };

  return (
    <section className="flex flex-col gap-3" aria-label={m("adminPostsTitle")} data-testid="admin-posts">
      <p className="text-sm text-[var(--pt-muted)]">{m("adminPostsNote")}</p>
      <div className="flex flex-wrap gap-1">
        {TABS.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${status === s ? "bg-[var(--pt-brand-tint)] text-[var(--pt-brand)]" : "border border-[var(--pt-line)]"}`}>
            {m(`postStatus_${s}`)}
          </button>
        ))}
      </div>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="admin-posts-load-error" />}
      {items?.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
      <ul className="flex flex-col gap-3">
        {items?.map((p) => (
          <li key={`${p.id}-${p.version}`} className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" data-testid="admin-post">
            <PostBody post={p} lang={lang} />
            <p className="text-xs text-[var(--pt-muted)]">{when(p.updated_at, lang)}{p.expired && ` · ${m("postStatus_EXPIRED")}`}</p>
            {p.status === "REJECTED"
              ? <p className="break-words text-sm"><span className="font-medium">{m("postReviewNote")}:</span> {p.review_note}</p>
              : <Decision post={p} lang={lang} onDecide={(d, n) => void decide(p, d, n)} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Decision({ post, lang, onDecide }: { post: MyPost; lang: Lang; onDecide: (d: "APPROVE" | "REJECT", note: string | null) => void }) {
  const [note, setNote] = useState("");
  const pending = post.status === "PENDING";
  return (
    <form className="flex flex-col gap-3 border-t border-[var(--pt-line)] pt-3" onSubmit={(e) => { e.preventDefault(); onDecide("REJECT", note.trim()); }}>
      {pending && <button type="button" className={`${primaryAction} self-start`} onClick={() => onDecide("APPROVE", null)}>{t(lang, "postApprove")}</button>}
      <Field id={`note-${post.id}`} label={t(lang, "postRejectNote")}>
        <input id={`note-${post.id}`} className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} required minLength={5} maxLength={500} />
      </Field>
      <button type="submit" disabled={note.trim().length < 5} className={`${secondaryAction} self-start disabled:opacity-40`}>{t(lang, pending ? "postReject" : "postTakeDown")}</button>
    </form>
  );
}
