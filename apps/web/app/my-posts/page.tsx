"use client";

import { formatDate, type AdminUnit, type MyPost } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useRef, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { UnitSelect } from "@/components/LocationPicker";
import { POST_TYPES, PostFacts, PURPOSES, useUnits } from "@/components/Posts";
import { plain, usePrefillAsset, useProfileContact } from "@/components/usePrefill";
import { SignInRequired } from "@/components/SignInRequired";
import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";
import { primaryAction, secondaryAction, StatusChip, WorkspaceShell } from "@/components/WorkspaceShell";

const EMPTY = { purpose: "SALE", property_type: "LAND", title: "", body: "", place: "", area_sqm: "", price: "", currency: "LAK", price_per: "TOTAL",
  contact_name: "", contact_phone: "", video_link: "" };
type Form = typeof EMPTY;

const perFor = (purpose: string) => (purpose === "RENT" ? ["MONTH", "YEAR"] : ["TOTAL", "SQM"]);

/** My posts (WP-0159): write, change, renew and delete one's own property posts, and see where each one stands. */
export default function MyPostsPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const [posts, setPosts] = useState<MyPost[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [province, setProvince] = useState<AdminUnit | null>(null);
  const [district, setDistrict] = useState<AdminUnit | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [sending, setSending] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const { provinces, districts } = useUnits(province?.id);

  const load = useCallback(async () => {
    const r = await bff<MyPost[]>("my/posts");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setPosts(r.data);
  }, []);
  const signedIn = !!me;
  // WP-0166: what bProp already knows is filled in, in view and open to change; only what is still empty is filled.
  const contact = useProfileContact();
  const asset = usePrefillAsset();
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (contact) setForm((f) => ({ ...f, contact_name: f.contact_name || contact.contact_name, contact_phone: f.contact_phone || contact.contact_phone }));
  }, [contact]);
  useEffect(() => {
    if (!asset) return;
    setForm((f) => ({ ...f, property_type: asset.asset_type, place: asset.village?.name_lo ?? asset.village?.name_en ?? "",
      area_sqm: plain(asset.deed_area_sqm), price: plain(asset.asking_price), currency: asset.asking_currency ?? "LAK" }));
    setProvince(asset.province); setDistrict(asset.district); setFilled(true);
  }, [asset]);
  useEffect(() => { if (signedIn) void load(); }, [signedIn, load]);

  const say = (kind: "error" | "ok", key: MessageKey) => { setMessage({ kind, key }); top.current?.scrollIntoView({ block: "nearest" }); };
  const reset = () => { setForm({ ...EMPTY, ...contact }); setFilled(false); setEditing(null); setProvince(null); setDistrict(null); setAgreed(false); };
  const edit = (p: MyPost) => {
    setMessage(null);
    setEditing(p.id);
    setForm({ purpose: p.purpose, property_type: p.property_type, title: p.title, body: p.body, place: p.place ?? "", area_sqm: p.area_sqm ?? "",
      price: p.price ?? "", currency: p.currency ?? "LAK", price_per: p.price_per ?? perFor(p.purpose)[0]!,
      contact_name: p.contact_name, contact_phone: p.contact_phone, video_link: p.video_url ?? "" });
    setProvince(p.province as AdminUnit); setDistrict(p.district as AdminUnit); setAgreed(false);
    top.current?.scrollIntoView();
  };
  // WP-0167: Home opens one post to correct and send again (`?edit=`), once, when the list has loaded.
  const opened = useRef(false);
  useEffect(() => {
    const post = posts?.find((p) => p.id === new URLSearchParams(window.location.search).get("edit"));
    if (post && !opened.current) { opened.current = true; edit(post); }
  }, [posts]);
  const field = (k: keyof Form) => ({ id: `p-${k}`, className: inputClass, value: form[k],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })) });

  const send = async () => {
    if (!province || !district) { say("error", "errInvalid"); return; }
    setMessage(null); setSending(true);
    const number = (v: string) => v.replace(/[\s,]/g, "") || null;
    const price = number(form.price);
    const r = await bff(editing ? `my/posts/${editing}` : "my/posts", { method: editing ? "PUT" : "POST", body: {
      ...form, title: form.title.trim(), body: form.body.trim(), contact_name: form.contact_name.trim(), contact_phone: form.contact_phone.trim(),
      place: form.place.trim() || null, area_sqm: number(form.area_sqm), price, currency: price && form.currency, price_per: price && form.price_per,
      video_link: form.video_link.trim() || null, province_id: province.id, district_id: district.id, contact_public: agreed } });
    setSending(false);
    if (!r.ok) { say("error", r.status === 429 ? "postTooMany" : errorKey(r.status, r.data)); return; }
    reset(); say("ok", "postSubmitted"); await load();
  };
  const remove = async (id: string) => {
    const r = await bff(`my/posts/${id}`, { method: "DELETE" });
    if (r.ok && editing === id) reset();
    say(r.ok ? "ok" : "error", r.ok ? "postDeleted" : errorKey(r.status, r.data));
    await load();
  };

  if (me === null) return <SignInRequired lang={lang} />;
  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const state = (p: MyPost) => (p.expired ? "EXPIRED" : p.status);
  return (
    <WorkspaceShell lang={lang} title={m("navMyPosts")} subtitle={m("myPostsHint")} crumbs={[{ label: m("navSell") }, { label: m("navMyPosts") }]}
      actions={<a href="/posts" className={secondaryAction}>{m("postAll")}</a>}>
      <div ref={top}>{message && <Notice kind={message.kind} testId="post-message">{m(message.key)}</Notice>}</div>

      <form className={card} data-testid="post-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <h2 className="font-semibold">{m(editing ? "postEdit" : "postWrite")}</h2>
        {editing && <p className="text-sm text-[var(--pt-muted)]">{m("postEditNote")}</p>}
        {asset && filled && !editing && <p className="text-sm text-[var(--pt-muted)]" data-testid="filled-from">{m("filledFrom")} {asset.nickname || asset.asset_code}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="p-purpose" label={m("postPurpose")}>
            <select {...field("purpose")} onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value, price_per: perFor(e.target.value)[0]! }))}>
              {PURPOSES.map((v) => <option key={v} value={v}>{m(`postPurpose_${v}`)}</option>)}
            </select>
          </Field>
          <Field id="p-property_type" label={m("postType")}>
            <select {...field("property_type")}>{POST_TYPES.map((v) => <option key={v} value={v}>{m(`postType_${v}`)}</option>)}</select>
          </Field>
        </div>
        <Field id="p-title" label={`${m("postTitleLabel")} *`}><input {...field("title")} required minLength={5} maxLength={120} /></Field>
        <Field id="p-body" label={`${m("postBody")} *`} hint={m("postBodyHint")}>
          <textarea {...field("body")} required minLength={20} maxLength={4000} rows={6} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <UnitSelect id="p-province" label={`${m("province")} *`} units={provinces} value={province} lang={lang} placeholder={m("choose")}
            onChange={(u) => { setProvince(u); setDistrict(null); }} />
          <UnitSelect id="p-district" label={`${m("district")} *`} units={districts} value={district} lang={lang} placeholder={m("choose")}
            disabled={!province} onChange={setDistrict} />
          <Field id="p-place" label={m("postPlace")}><input {...field("place")} maxLength={200} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field id="p-area_sqm" label={m("postArea")}><input {...field("area_sqm")} inputMode="decimal" /></Field>
          <Field id="p-price" label={m("postPrice")} hint={m("postPriceHint")}><input {...field("price")} inputMode="decimal" /></Field>
          <Field id="p-currency" label={m("currencyLabel")}>
            <select {...field("currency")}>{["LAK", "USD", "THB"].map((v) => <option key={v}>{v}</option>)}</select>
          </Field>
          <Field id="p-price_per" label={m("postPer")}>
            <select {...field("price_per")}>{perFor(form.purpose).map((v) => <option key={v} value={v}>{m(`postPer_${v}` as MessageKey)}</option>)}</select>
          </Field>
        </div>
        <Field id="p-video_link" label={m("postVideo")} hint={m("postVideoHint")}><input {...field("video_link")} type="url" maxLength={2048} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="p-contact_name" label={`${m("postContactName")} *`}><input {...field("contact_name")} required maxLength={120} autoComplete="name" /></Field>
          <Field id="p-contact_phone" label={`${m("postContactPhone")} *`} hint={m("phoneHint")}>
            <input {...field("contact_phone")} required type="tel" maxLength={32} autoComplete="tel" />
          </Field>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--pt-brand)]" />
          <span>{m("postContactPublic")}</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={sending || !province || !district} className={primaryAction}>{m("postSubmit")}</button>
          {editing && <button type="button" className={secondaryAction} onClick={reset}>{m("cancel")}</button>}
        </div>
      </form>

      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="my-posts-load-error" />}
      {posts?.length === 0 && <p className="text-[var(--pt-muted)]">{m("myPostsNone")}</p>}
      <ul className="flex flex-col gap-3" data-testid="my-posts">
        {posts?.map((p) => (
          <li key={p.id} className={card} data-testid="my-post">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words font-semibold">{p.title}</h2>
              <StatusChip tone={state(p) === "PUBLISHED" ? "ok" : "muted"} testId="my-post-status">{m(`postStatus_${state(p)}`)}</StatusChip>
            </div>
            <PostFacts post={p} lang={lang} />
            {p.review_note && <p className="break-words text-sm"><span className="font-medium">{m("postReviewNote")}:</span> {p.review_note}</p>}
            {state(p) === "PUBLISHED" && (
              <p className="text-sm">{m("postUntil")} {formatDate(p.expires_at)} ·{" "}
                <a href={`/posts/${p.id}`} className="font-semibold text-[var(--pt-brand)] underline underline-offset-4">{m("postOpen")}</a></p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={secondaryAction} onClick={() => edit(p)}>{m("edit")}</button>
              {(p.purpose === "SALE" || p.plots > 0) && <a href={`/my-posts/${p.id}/plots`} className={secondaryAction}>{m(p.plots ? "plotsManage" : "plotsAdd")}</a>}
              <ConfirmAction label={m("postDelete")} className={secondaryAction} lang={lang} onConfirm={() => void remove(p.id)} testId="post-delete"
                ask="postDeleteAsk" yesLabel="postDeleteYes" />
            </div>
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}
