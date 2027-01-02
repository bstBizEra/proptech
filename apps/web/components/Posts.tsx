"use client";

import { createReferenceApi, formatDate, money, type AdminUnit, type PostCard, type PostDetail } from "@proptech/api-client";
import { displayName, t, type Lang, type MessageKey } from "@proptech/i18n";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Notice } from "./Field";
import { CONTACT_POST_KEY, remember } from "./handoff";
import { LoadFailed } from "./LoadFailed";
import { UnitSelect } from "./LocationPicker";
import { PlotsSection } from "./Plots";
import { Shell } from "./PublicPages";
import { PageHero, PRIMARY, SECTION, useM } from "./Site";
import { usePublic } from "./usePublic";

/** Property posts (WP-0159): the public list, one post, and the pieces the author's and administrator's pages share. */

export const PURPOSES = ["SALE", "RENT", "INVEST"] as const;
export const POST_TYPES = ["LAND", "LAND_AND_BUILDING", "CONDO", "OTHER"] as const;
const PILL = "rounded-full bg-[var(--pt-brand-tint)] px-2 py-0.5 text-xs font-medium text-[var(--pt-brand)]";

/** Provinces, and the districts of the chosen one. */
export function useUnits(provinceId: string | undefined) {
  const api = useMemo(() => createReferenceApi(typeof window === "undefined" ? "" : window.location.origin), []);
  const [provinces, setProvinces] = useState<AdminUnit[]>([]);
  const [districts, setDistricts] = useState<AdminUnit[]>([]);
  useEffect(() => { api.provinces().then(setProvinces).catch(() => undefined); }, [api]);
  useEffect(() => {
    let current = true;
    setDistricts([]);
    if (provinceId) api.districts(provinceId).then((d) => { if (current) setDistricts(d); }).catch(() => undefined);
    return () => { current = false; };
  }, [api, provinceId]);
  return { provinces, districts };
}

/** What a reader needs first: purpose, type, price, area and place. */
export function PostFacts({ post, lang }: { post: PostCard; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  return (
    <>
      <p className="flex flex-wrap items-center gap-2">
        <span className={PILL}>{m(`postPurpose_${post.purpose}`)}</span>
        <span className="text-sm text-[var(--pt-muted)]">{m(`postType_${post.property_type}`)}{post.has_video && ` · ${m("postHasVideo")}`}</span>
      </p>
      <p className="text-lg font-semibold tabular-nums">
        {post.price && post.currency ? `${money(post.price, post.currency)} ${m(`postPer_${post.price_per}` as MessageKey)}` : m("postPriceAsk")}
      </p>
      <p className="break-words text-sm text-[var(--pt-muted)]">
        {[post.place, displayName(post.district, lang).text, displayName(post.province, lang).text].filter(Boolean).join(", ")}
        {post.area_sqm && ` · ${Number(post.area_sqm).toLocaleString("en-US")} m²`}
      </p>
      {post.plots > 0 && <p className="text-sm font-medium tabular-nums">{m("plotCount")}: {post.plots} · {post.plots_available} {m("plotCountFree")}</p>}
    </>
  );
}

/** The platform's own player. Nothing is asked of TikTok or Facebook until the reader presses the button. */
export function PostVideo({ post, lang }: { post: PostDetail; lang: Lang }) {
  const [show, setShow] = useState(false);
  if (!post.video_url || !post.video_embed_url) return null;
  return (
    <div className="flex flex-col items-start gap-2" data-testid="post-video">
      {show ? (
        <iframe title={`${t(lang, "postHasVideo")}: ${post.title}`} src={post.video_embed_url} allow="fullscreen; encrypted-media" allowFullScreen
          className="h-[600px] max-h-[80vh] w-full max-w-[400px] rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)]" />
      ) : (
        <>
          <button type="button" className={PRIMARY} onClick={() => setShow(true)}>{t(lang, "postVideoShow")}</button>
          <p className="text-sm text-[var(--pt-muted)]">{t(lang, "postVideoNote")}</p>
        </>
      )}
      <a href={post.video_url} target="_blank" rel="noopener noreferrer nofollow"
        className="text-sm font-semibold text-[var(--pt-brand)] underline underline-offset-4">{t(lang, "postVideoOriginal")}</a>
    </div>
  );
}

/** Title, facts, text and contact, all as plain text: nothing an author types becomes markup or a link. */
export function PostBody({ post, lang, heading: Heading = "h2" }: { post: PostDetail; lang: Lang; heading?: "h1" | "h2" }) {
  return (
    <div className="flex flex-col gap-3">
      <Heading className={`break-words font-bold ${Heading === "h1" ? "text-3xl leading-normal" : "text-lg"}`}>{post.title}</Heading>
      <PostFacts post={post} lang={lang} />
      <p className="whitespace-pre-wrap break-words">{post.body}</p>
      <p>
        <span className="font-medium">{t(lang, "postContact")}:</span> {post.contact_name},{" "}
        <a href={`tel:${post.contact_phone.replace(/[^\d+]/g, "")}`} className="font-semibold text-[var(--pt-brand)] underline underline-offset-4">{post.contact_phone}</a>
      </p>
      <PostVideo post={post} lang={lang} />
    </div>
  );
}

function PostCards({ posts, lang }: { posts: PostCard[]; lang: Lang }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="posts">
      {posts.map((p) => (
        <li key={p.id} className="flex flex-col gap-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-5">
          <h2 className="break-words text-lg font-semibold">
            <a href={`/posts/${p.id}`} className="text-[var(--pt-brand)] underline-offset-4 hover:underline">{p.title}</a>
          </h2>
          <PostFacts post={p} lang={lang} />
          <p className="text-xs text-[var(--pt-muted)]">{t(lang, "postPublished")} {formatDate(p.published_at)}</p>
        </li>
      ))}
    </ul>
  );
}

/** Land projects: the posts that have plots (WP-0161). */
export function ProjectsPage() {
  const { lang, m } = useM();
  const { data: projects, failed, load } = usePublic<PostCard[]>("posts?with_plots=true");
  return (
    <Shell>
      <PageHero title={m("projectsTitle")} lead={m("projectsLead")} note={m("postsNotChecked")} />
      <section className={`${SECTION} flex flex-col gap-6 py-10`} aria-label={m("projectsTitle")}>
        {failed && <LoadFailed lang={lang} error={failed.key} onRetry={() => void load()} testId="projects-load-error" />}
        {!projects && !failed && <p>{m("loading")}</p>}
        {!failed && projects?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="projects-none">{m("projectsNone")}</p>}
        {!failed && projects && <PostCards posts={projects} lang={lang} />}
      </section>
      <section className="border-t border-[var(--pt-line)] bg-[var(--pt-surface)] py-14">
        <div className={`${SECTION} flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between`}>
          <p className="max-w-xl text-xl font-semibold">{m("projInterest")}</p>
          <a href="/my-posts" className={PRIMARY}>{m("postWrite")}</a>
        </div>
      </section>
    </Shell>
  );
}

export function PostsPage() {
  const { lang, m } = useM();
  const [purpose, setPurpose] = useState("");
  const [type, setType] = useState("");
  const [province, setProvince] = useState<AdminUnit | null>(null);
  const { provinces } = useUnits(undefined);
  const query = new URLSearchParams(Object.entries({ purpose, property_type: type, province_id: province?.id ?? "" }).filter(([, v]) => v));
  const { data: posts, failed, load } = usePublic<PostCard[]>(`posts?${query}`);
  const select = "rounded-md border border-[var(--pt-line)] bg-[var(--pt-surface)] px-3 py-2";

  return (
    <Shell>
      <PageHero title={m("navPosts")} lead={m("postsLead")} note={m("postsNotChecked")} backdrop="grid">
        <p><a href="/my-posts" className={PRIMARY}>{m("postWrite")}</a></p>
      </PageHero>
      <section className={`${SECTION} flex flex-col gap-6 py-10`} aria-label={m("navPosts")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="f-purpose" className="text-sm font-medium">{m("postPurpose")}</label>
            <select id="f-purpose" className={select} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              <option value="">{m("postAny")}</option>
              {PURPOSES.map((p) => <option key={p} value={p}>{m(`postPurpose_${p}`)}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="f-type" className="text-sm font-medium">{m("postType")}</label>
            <select id="f-type" className={select} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{m("postAny")}</option>
              {POST_TYPES.map((p) => <option key={p} value={p}>{m(`postType_${p}`)}</option>)}
            </select>
          </div>
          <UnitSelect id="f-province" label={m("province")} units={provinces} value={province} onChange={setProvince} lang={lang} placeholder={m("postAny")} />
        </div>
        {failed && <LoadFailed lang={lang} error={failed.key} onRetry={() => void load()} testId="posts-load-error" />}
        {!posts && !failed && <p>{m("loading")}</p>}
        {!failed && posts?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="posts-none">{m("postsNone")}</p>}
        {!failed && posts && <PostCards posts={posts} lang={lang} />}
      </section>
    </Shell>
  );
}

export function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { lang, m } = useM();
  const { data: post, failed, load } = usePublic<PostDetail>(`posts/${encodeURIComponent(id)}`);
  const gone = failed?.status === 404 || failed?.status === 422;      // 422: the address holds no post id
  return (
    <Shell>
      <section className={`${SECTION} flex flex-col gap-5 py-10`}>
        <p><a href="/posts" className="font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{m("postAll")}</a></p>
        {gone && <Notice kind="error" testId="post-gone">{m("postNotFound")}</Notice>}
        {failed && !gone && <LoadFailed lang={lang} error={failed.key} onRetry={() => void load()} testId="post-load-error" />}
        {!post && !failed && <p>{m("loading")}</p>}
        {post && (
          <article className="flex max-w-3xl flex-col gap-5" data-testid="post">
            <PostBody post={post} lang={lang} heading="h1" />
            {post.plots > 0 && <PlotsSection postId={post.id} lang={lang} />}
            <p role="note" className="rounded-md border border-[var(--pt-accent)]/50 bg-[var(--pt-warn-bg)] px-3 py-2 text-sm">{m("postsNotChecked")}</p>
            <p className="text-sm text-[var(--pt-muted)]">
              {m("postPublished")} {formatDate(post.published_at)} ·{" "}
              <a href="/contact" className="underline underline-offset-4" onClick={() => remember(CONTACT_POST_KEY, `${post.title} (${post.id})`)}>{m("postReport")}</a>
            </p>
          </article>
        )}
      </section>
    </Shell>
  );
}
