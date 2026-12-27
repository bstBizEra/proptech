"use client";
import { t, type Lang } from "@proptech/i18n";
import { usePathname } from "next/navigation";
import { Notice } from "@/components/Field";

/** A signed-out visitor on a signed-in page gets the way in, back to the same page (WP-0140). */
export function SignInRequired({ lang, width = "max-w-3xl" }: { lang: Lang; width?: string }) {
  return (
    <main className={`mx-auto ${width} px-4 py-6`}>
      <Notice kind="error" testId="sign-in-required">
        {t(lang, "signInRequired")} <SignInLink lang={lang} />
      </Notice>
    </main>
  );
}

/** WP-0143: the way back in, to the same page, wherever a sign-in ran out (e.g. after a long pause). */
export function SignInLink({ lang }: { lang: Lang }) {
  const here = usePathname();
  return <a className="font-semibold underline" data-testid="sign-in-link"
    href={`/auth/login?returnTo=${encodeURIComponent(here)}&lang=${lang}`}>{t(lang, "signIn")}</a>;
}
