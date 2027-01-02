"use client";

import { money, type Plot } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey } from "./bff";
import { Field, inputClass, Notice } from "./Field";
import { LoadFailed } from "./LoadFailed";
import { PRIMARY } from "./Site";
import { SignInLink } from "./SignInRequired";
import { useMe } from "./useMe";
import { useProfileContact } from "./usePrefill";
import { usePublic } from "./usePublic";

/** Plots of a land project (WP-0161): the plan as numbered cells, one plot's facts, and a request to reserve it. */

export const PLOT_STATES = ["AVAILABLE", "RESERVED", "SOLD"] as const;
const CELL: Record<Plot["state"], string> = {
  AVAILABLE: "bg-[var(--pt-surface)]",
  RESERVED: "bg-[var(--pt-warn-bg)]",
  SOLD: "bg-[var(--pt-line)] text-[var(--pt-muted)]",
};

export function plotFacts(p: Pick<Plot, "area_sqm" | "price" | "currency">, lang: Lang) {
  return `${Number(p.area_sqm).toLocaleString("en-US")} m² · ${p.price && p.currency ? money(p.price, p.currency) : t(lang, "postPriceAsk")}`;
}

export function PlotsSection({ postId, lang }: { postId: string; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const { data: plots, failed, load } = usePublic<Plot[]>(`posts/${encodeURIComponent(postId)}/plots`);
  const [chosen, setChosen] = useState<string | null>(null);
  const plot = plots?.find((p) => p.id === chosen);
  return (
    <section className="flex flex-col gap-4" aria-labelledby="plots-title" data-testid="plots">
      <h2 id="plots-title" className="text-xl font-semibold">{m("plotsTitle")}</h2>
      {failed && <LoadFailed lang={lang} error={failed.key} onRetry={() => void load()} testId="plots-load-error" />}
      <p className="text-sm text-[var(--pt-muted)]">
        {PLOT_STATES.map((s) => `${m(`plotState_${s}`)} ${plots?.filter((p) => p.state === s).length ?? 0}`).join(" · ")}
      </p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
        {plots?.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={p.id === chosen} onClick={() => setChosen(p.id)} data-state={p.state}
              className={`flex w-full flex-col items-start gap-0.5 rounded-md border px-2 py-2 text-left ${CELL[p.state]} ${
                p.id === chosen ? "border-[var(--pt-brand)] ring-2 ring-[var(--pt-brand)]" : "border-[var(--pt-control)]"}`}>
              <span className="max-w-full break-words font-semibold">{p.number}</span>
              <span className="text-xs">{m(`plotState_${p.state}`)}</span>
            </button>
          </li>
        ))}
      </ul>
      {!plot && <p className="text-sm text-[var(--pt-muted)]">{m("plotChoose")}</p>}
      {plot && (
        <div className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" data-testid="plot">
          <h3 className="text-lg font-semibold">{m("plotLabel")} {plot.number} · {m(`plotState_${plot.state}`)}</h3>
          <p className="tabular-nums">{plotFacts(plot, lang)}</p>
          {plot.state !== "AVAILABLE" ? null
            : me ? <AskForm key={plot.id} plot={plot} lang={lang} onRefused={load} />
            : me === null && <p>{m("plotSignIn")} <SignInLink lang={lang} /></p>}
        </div>
      )}
    </section>
  );
}

function AskForm({ plot, lang, onRefused }: { plot: Plot; lang: Lang; onRefused: () => Promise<void> }) {
  const m = (k: MessageKey) => t(lang, k);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  // WP-0166: the profile already holds these; the buyer sees them and can change them before agreeing to share.
  const contact = useProfileContact();
  useEffect(() => { if (contact) { setName((v) => v || contact.contact_name); setPhone((v) => v || contact.contact_phone); } }, [contact]);
  const [note, setNote] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const send = useCallback(async () => {
    setSending(true);
    const r = await bff("my/plot-requests", { method: "POST", body: {
      plot_id: plot.id, contact_name: name.trim(), contact_phone: phone.trim(), message: note.trim() || null, share_contact: agreed } });
    setSending(false);
    setResult(r.ok ? { kind: "ok", key: "plotAsked" } : { kind: "error", key: r.status === 429 ? "plotTooMany" : errorKey(r.status, r.data) });
    if (r.status === 409) await onRefused();
  }, [plot.id, name, phone, note, agreed, onRefused]);

  if (result?.kind === "ok") return (
    <Notice kind="ok" testId="plot-result">{m("plotAsked")} <a href="/my-plots" className="font-semibold underline">{m("navMyPlots")}</a></Notice>
  );
  return (
    <form className="flex flex-col gap-3" data-testid="plot-ask" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <p className="text-sm text-[var(--pt-muted)]">{m("plotAskNote")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="ask-name" label={`${m("postContactName")} *`}>
          <input id="ask-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} autoComplete="name" />
        </Field>
        <Field id="ask-phone" label={`${m("postContactPhone")} *`} hint={m("phoneHint")}>
          <input id="ask-phone" className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} required type="tel" maxLength={32} autoComplete="tel" />
        </Field>
      </div>
      <Field id="ask-note" label={m("plotMessage")}>
        <textarea id="ask-note" className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--pt-brand)]" />
        <span>{m("plotShareContact")}</span>
      </label>
      {result && <Notice kind="error" testId="plot-result">{m(result.key)}</Notice>}
      <p><button type="submit" disabled={sending} className={PRIMARY}>{m("plotAsk")}</button></p>
    </form>
  );
}
