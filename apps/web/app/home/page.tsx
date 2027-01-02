"use client";

import { summaryChecklist, type AssetSummary, type MyPost, type NotificationInbox } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { LoadFailed } from "@/components/LoadFailed";
import { NotificationItem } from "@/components/NotificationItem";
import { STEP_TARGET } from "@/components/property/NextSteps";
import { SignInRequired } from "@/components/SignInRequired";
import { useLang } from "@/components/useLang";
import { primaryAction, secondaryAction, WorkspaceShell } from "@/components/WorkspaceShell";

const SHOWN = 5;
const row = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4 sm:flex-row sm:items-center sm:justify-between";
const more = "self-start font-semibold text-[var(--pt-brand)] underline underline-offset-4";

/** Home (WP-0167): what waits for this person, then one next step for each property. It holds nothing of its own to fill in. */
export default function HomePage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [data, setData] = useState<{ assets: AssetSummary[]; posts: MyPost[]; box: NotificationInbox } | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const [assets, posts, box] = await Promise.all([bff<AssetSummary[]>("assets"), bff<MyPost[]>("my/posts"), bff<NotificationInbox>("notifications")]);
    const bad = [assets, posts, box].find((r) => !r.ok);
    if (bad?.status === 401) { setSignedOut(true); return; }
    setFailed(bad ? errorKey(bad.status, bad.data) : null);          // a failed load is not "nothing to do"
    if (!bad) setData({ assets: assets.data, posts: posts.data, box: box.data });
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (signedOut) return <SignInRequired lang={lang} />;
  const unread = data?.box.items.filter((n) => !n.read) ?? [];
  const posts = data?.posts.filter((p) => p.expired || p.status === "REJECTED") ?? [];
  // Records that still need something come first; within each group the newest stays first.
  const assets = (data?.assets ?? []).map((a) => {
    const steps = summaryChecklist(a);
    return { a, next: steps.find((s) => !s.done), done: steps.filter((s) => s.done).length, total: steps.length };
  }).sort((x, y) => Number(!x.next) - Number(!y.next));

  return (
    <WorkspaceShell lang={lang} title={m("navHome")} crumbs={[]}
      actions={!!assets.length && <a href="/assets/new" className={secondaryAction}>{m("registerAsset")}</a>}>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="home-load-error" />}
      {(unread.length > 0 || posts.length > 0) && (
        <section aria-labelledby="home-wait-h" className="flex flex-col gap-2" data-testid="home-waiting">
          <h2 id="home-wait-h" className="font-semibold">{m("homeWaiting")}</h2>
          <ul className="flex flex-col gap-2">
            {posts.slice(0, SHOWN).map((p) => (
              <li key={p.id} className={row} data-testid="home-post">
                <p className="min-w-0 break-words"><span className="font-semibold">{p.title}</span>
                  <span className="block text-sm text-[var(--pt-muted)]">{m(p.expired ? "postStatus_EXPIRED" : "postStatus_REJECTED")}</span></p>
                <a href={`/my-posts?edit=${p.id}`} className={`${secondaryAction} shrink-0`}>{m("homeSendAgain")}</a>
              </li>
            ))}
            {unread.slice(0, SHOWN).map((n) => <li key={n.id}><NotificationItem n={n} lang={lang} /></li>)}
          </ul>
          {unread.length > SHOWN && <a href="/notifications" className={more}>{m("homeAllNotices")} ({unread.length})</a>}
        </section>
      )}

      {data && assets.length === 0 && (
        <section className={row} data-testid="home-start">
          <p>{m("noAssets")}</p>
          <a href="/start" className={`${primaryAction} shrink-0`}>{m("startTitle")}</a>
        </section>
      )}
      {assets.length > 0 && (
        <section aria-labelledby="home-next-h" className="flex flex-col gap-2">
          <h2 id="home-next-h" className="font-semibold">{m("homeNext")}</h2>
          <ul className="flex flex-col gap-2">
            {assets.slice(0, SHOWN).map(({ a, next, done, total }) => (
              <li key={a.id} className={row} data-testid="home-property">
                <div className="min-w-0">
                  <a href={`/assets/${a.id}`} className="break-words font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{a.nickname || a.asset_code}</a>
                  <p className="text-sm text-[var(--pt-muted)]">{displayName(a.district, lang).text}, {displayName(a.province, lang).text} ·{" "}
                    {next ? <span data-numeric>{m("chkDone")} {done} / {total}</span> : m("assetComplete")}</p>
                </div>
                {next ? <a href={`/assets/${a.id}${STEP_TARGET[next.key]}`} className={`${primaryAction} shrink-0`}>{m(`homeStep_${next.key}`)}</a>
                  : <a href={`/my-posts?asset=${a.id}`} className={`${secondaryAction} shrink-0`}>{m("sellOrRent")}</a>}
              </li>
            ))}
          </ul>
          {assets.length > SHOWN && <a href="/assets" className={more}>{m("homeAllAssets")} ({assets.length})</a>}
        </section>
      )}
    </WorkspaceShell>
  );
}
