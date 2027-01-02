"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";

import type { ErrorKey } from "./bff";
import { SignInLink } from "./SignInRequired";

/**
 * A load that failed, said out loud (WP-0040). Before, several pages turned a failed BFF load into "Loading…"
 * forever or into an empty list ("nothing waiting") - a reviewer could not tell an outage from an empty queue.
 * Shows what went wrong (the same catalog key the rest of the app uses, e.g. errTimeout after a BFF 504) and a
 * Try again button that repeats the load.
 */
export function LoadFailed({ lang, error, onRetry, testId = "load-error" }: {
  lang: Lang; error: ErrorKey; onRetry: () => void; testId?: string;
}) {
  return (
    <div role="alert" data-testid={testId}
      className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[var(--pt-warn-bg)] p-3 text-sm">
      <span>{t(lang, "loadFailed")} {t(lang, error as MessageKey)}</span>
      {/* WP-0143: an expired sign-in is not fixed by trying again; offer the way back in. */}
      {error === "signInRequired" ? <SignInLink lang={lang} />
        : error === "errSubscriptionNeeded" ? <a href="/subscriptions" className="font-semibold underline">{t(lang, "navSubscriptions")}</a> : (
        <button type="button" className="rounded-md border border-[var(--pt-line)] bg-[var(--pt-surface)] px-3 py-1"
          data-testid={`${testId}-retry`} onClick={onRetry}>{t(lang, "retry")}</button>
      )}
    </div>
  );
}
