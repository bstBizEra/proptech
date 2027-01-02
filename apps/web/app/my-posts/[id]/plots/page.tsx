"use client";

import { formatDate, type MyPost, type OwnerPlot } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { PLOT_STATES, plotFacts } from "@/components/Plots";
import { SignInRequired } from "@/components/SignInRequired";
import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";
import { primaryAction, secondaryAction, StatusChip, WorkspaceShell } from "@/components/WorkspaceShell";
import { readPlotLines } from "@/lib/plotLines";

const CURRENCIES = ["LAK", "USD", "THB"];

/** A land project's plots (WP-0161): its owner adds them, changes them, and answers who asks for one. */
export default function ProjectPlotsPage() {
  const { id } = useParams<{ id: string }>();
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const [plots, setPlots] = useState<OwnerPlot[] | null>(null);
  const [title, setTitle] = useState("");
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [gone, setGone] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const [lines, setLines] = useState("");
  const [currency, setCurrency] = useState("LAK");
  const [editing, setEditing] = useState<OwnerPlot | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const read = readPlotLines(lines);

  const load = useCallback(async () => {
    const r = await bff<OwnerPlot[]>(`my/posts/${encodeURIComponent(id)}/plots`);
    const missing = r.status === 404 || r.status === 422;      // 422: the address holds no post id
    setGone(missing);
    setFailed(r.ok || missing ? null : errorKey(r.status, r.data));
    const waiting = (p: OwnerPlot) => Number(p.requests.some((q) => q.status === "SENT"));
    if (r.ok) setPlots(r.data.sort((a, b) => waiting(b) - waiting(a)));      // who waits for an answer comes first
  }, [id]);
  const signedIn = !!me;
  useEffect(() => {
    if (!signedIn) return;
    void load();
    void bff<MyPost[]>("my/posts").then((r) => { if (r.ok) setTitle(r.data.find((p) => p.id === id)?.title ?? ""); });
  }, [signedIn, load, id]);

  const act = async (path: string, method: "POST" | "PUT" | "DELETE", body: unknown, done: MessageKey) => {
    setBusy(true); setMessage(null);
    const r = await bff(path, { method, body });
    setBusy(false);
    setMessage(r.ok ? { kind: "ok", key: done } : { kind: "error", key: errorKey(r.status, r.data) });
    top.current?.scrollIntoView({ block: "nearest" });
    await load();
    return r.ok;
  };
  const add = async () => {
    const body = { plots: read.plots.map((p) => ({ ...p, currency: p.price && currency })) };
    if (await act(`my/posts/${id}/plots`, "POST", body, "plotsAdded")) setLines("");
  };
  const save = async (p: OwnerPlot) => {
    const number = (v: string | null) => (v ?? "").replace(/[\s,]/g, "") || null;
    const price = number(p.price);
    if (await act(`my/plots/${p.id}`, "PUT", { number: p.number.trim(), area_sqm: number(p.area_sqm), price, currency: price && (p.currency ?? "LAK"), state: p.state },
      "plotSaved")) setEditing(null);
  };

  if (me === null) return <SignInRequired lang={lang} />;
  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <WorkspaceShell lang={lang} title={m("plotsManage")} subtitle={title} crumbs={[{ label: m("navMyPosts"), href: "/my-posts" }, { label: m("plotsManage") }]}>
      <div ref={top}>{message && <Notice kind={message.kind} testId="plots-message">{m(message.key)}</Notice>}</div>
      {gone && <Notice kind="error">{m("notFoundHere")}</Notice>}
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="my-plots-load-error" />}

      {plots && (
        <form className={card} data-testid="plots-form" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <h2 className="font-semibold">{m("plotsAdd")}</h2>
          <Field id="plot-lines" label={m("plotsLines")} hint={m("plotsLinesHint")}>
            <textarea id="plot-lines" className={`${inputClass} font-mono`} rows={5} value={lines} onChange={(e) => setLines(e.target.value)} required />
          </Field>
          <Field id="plot-currency" label={m("currencyLabel")}>
            <select id="plot-currency" className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          {read.unread.length > 0 && <Notice kind="error" testId="plots-unread">{m("plotsUnread")} {read.unread.slice(0, 10).join(", ")}</Notice>}
          {read.plots.length > 0 && (
            <div data-testid="plots-preview" className="text-sm">
              <p className="font-medium">{m("plotsPreview")} {read.plots.length}</p>
              <ul className="max-h-40 overflow-y-auto tabular-nums text-[var(--pt-muted)]">
                {read.plots.map((p, i) => <li key={i}>{p.number}: {plotFacts({ ...p, currency: currency as OwnerPlot["currency"] }, lang)}</li>)}
              </ul>
            </div>
          )}
          <p><button type="submit" className={primaryAction} disabled={busy || read.unread.length > 0 || read.plots.length === 0}>{m("plotsAddButton")}</button></p>
        </form>
      )}

      {plots?.length === 0 && <p className="text-[var(--pt-muted)]">{m("plotsNone")}</p>}
      <ul className="flex flex-col gap-3" data-testid="my-plots">
        {plots?.map((p) => (
          <li key={p.id} className={card} data-testid="my-plot">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words font-semibold">{m("plotLabel")} {p.number}</h2>
              <StatusChip tone={p.state === "AVAILABLE" ? "ok" : "muted"} testId="my-plot-state">{m(`plotState_${p.state}`)}</StatusChip>
              <span className="text-sm tabular-nums text-[var(--pt-muted)]">{plotFacts(p, lang)}</span>
              {editing?.id !== p.id && <button type="button" className={`${secondaryAction} ml-auto`} onClick={() => setEditing(p)}>{m("edit")}</button>}
            </div>
            {editing?.id === p.id && (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(editing); }}>
                <div className="grid gap-3 sm:grid-cols-5">
                  <Field id="e-number" label={m("plotNumber")}><input id="e-number" className={inputClass} required maxLength={20} value={editing.number} onChange={(e) => setEditing({ ...editing, number: e.target.value })} /></Field>
                  <Field id="e-area" label={m("postArea")}><input id="e-area" className={inputClass} required inputMode="decimal" value={editing.area_sqm} onChange={(e) => setEditing({ ...editing, area_sqm: e.target.value })} /></Field>
                  <Field id="e-price" label={m("postPrice")}><input id="e-price" className={inputClass} inputMode="decimal" value={editing.price ?? ""} onChange={(e) => setEditing({ ...editing, price: e.target.value })} /></Field>
                  <Field id="e-currency" label={m("currencyLabel")}>
                    <select id="e-currency" className={inputClass} value={editing.currency ?? "LAK"} onChange={(e) => setEditing({ ...editing, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
                  </Field>
                  <Field id="e-state" label={m("plotStateLabel")}>
                    <select id="e-state" className={inputClass} value={editing.state} onChange={(e) => setEditing({ ...editing, state: e.target.value as OwnerPlot["state"] })}>
                      {PLOT_STATES.map((s) => <option key={s} value={s}>{m(`plotState_${s}`)}</option>)}
                    </select>
                  </Field>
                </div>
                {p.requests.length > 0 && <p className="text-sm text-[var(--pt-muted)]">{m("plotStateNote")}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className={primaryAction} disabled={busy}>{m("save")}</button>
                  <button type="button" className={secondaryAction} onClick={() => setEditing(null)}>{m("cancel")}</button>
                  <ConfirmAction label={m("postDelete")} className={secondaryAction} lang={lang} disabled={busy} testId="plot-delete" ask="plotDeleteAsk" yesLabel="postDeleteYes"
                    onConfirm={() => void act(`my/plots/${p.id}`, "DELETE", undefined, "plotDeleted")} />
                </div>
              </form>
            )}
            {p.requests.map((r) => (
              <div key={r.id} className="flex flex-col gap-2 border-t border-[var(--pt-line)] pt-3 text-sm" data-testid="plot-request">
                <p className="break-words">
                  <span className="font-medium">{m(r.status === "ACCEPTED" ? "plotReservedFor" : "plotAskedBy")}</span> {r.contact_name},{" "}
                  <a href={`tel:${r.contact_phone.replace(/[^\d+]/g, "")}`} className="font-semibold text-[var(--pt-brand)] underline underline-offset-4">{r.contact_phone}</a> · {formatDate(r.created_at)}
                </p>
                {r.message && <p className="whitespace-pre-wrap break-words">{r.message}</p>}
                {r.status === "SENT" && (
                  <div className="flex flex-wrap gap-2">
                    {p.state === "AVAILABLE" && <button type="button" className={primaryAction} disabled={busy}
                      onClick={() => void act(`my/plot-requests/${r.id}/decision`, "POST", { decision: "ACCEPT" }, "plotReserved")}>{m("plotAccept")}</button>}
                    <ConfirmAction label={m("plotDecline")} className={secondaryAction} lang={lang} disabled={busy} testId="plot-decline" ask="plotDeclineAsk" yesLabel="plotDeclineYes"
                      onConfirm={() => void act(`my/plot-requests/${r.id}/decision`, "POST", { decision: "DECLINE" }, "plotDeclined")} />
                  </div>
                )}
              </div>
            ))}
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}
