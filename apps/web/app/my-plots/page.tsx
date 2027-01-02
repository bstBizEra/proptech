"use client";

import { formatDate, type MyPlotRequest } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { SignInRequired } from "@/components/SignInRequired";
import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";
import { secondaryAction, StatusChip, WorkspaceShell } from "@/components/WorkspaceShell";

/** Plots I asked for (WP-0161): where each request stands, and taking one back. */
export default function MyPlotsPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const [requests, setRequests] = useState<MyPlotRequest[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const load = useCallback(async () => {
    const r = await bff<MyPlotRequest[]>("my/plot-requests");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setRequests(r.data);
  }, []);
  const signedIn = !!me;
  useEffect(() => { if (signedIn) void load(); }, [signedIn, load]);
  const cancel = async (id: string) => {
    const r = await bff(`my/plot-requests/${id}`, { method: "DELETE" });
    setMessage(r.ok ? { kind: "ok", key: "plotCancelled" } : { kind: "error", key: errorKey(r.status, r.data) });
    await load();
  };

  if (me === null) return <SignInRequired lang={lang} />;
  return (
    <WorkspaceShell lang={lang} title={m("navMyPlots")} subtitle={m("myPlotsHint")} crumbs={[{ label: m("navGroupProperty") }, { label: m("navMyPlots") }]}
      actions={<a href="/projects" className={secondaryAction}>{m("navProjects")}</a>}>
      {message && <Notice kind={message.kind} testId="my-plots-message">{m(message.key)}</Notice>}
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="my-plots-load-error" />}
      {requests?.length === 0 && <p className="text-[var(--pt-muted)]">{m("myPlotsNone")}</p>}
      <ul className="flex flex-col gap-3" data-testid="my-plot-requests">
        {requests?.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words font-semibold">{m("plotLabel")} {r.plot_number}</h2>
              <StatusChip tone={r.status === "ACCEPTED" ? "ok" : "muted"} testId="my-plot-status">{m(`plotRequest_${r.status}`)}</StatusChip>
            </div>
            <p className="break-words text-sm">
              <a href={`/posts/${r.post_id}`} className="font-semibold text-[var(--pt-brand)] underline underline-offset-4">{r.post_title}</a> · {formatDate(r.created_at)}
            </p>
            {(r.status === "SENT" || (r.status === "ACCEPTED" && r.plot_state !== "SOLD")) && (
              <div className="flex flex-wrap gap-2">
                <ConfirmAction label={m("plotCancel")} className={secondaryAction} lang={lang} testId="plot-cancel" ask="plotCancelAsk" yesLabel="plotCancelYes"
                  onConfirm={() => void cancel(r.id)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}
