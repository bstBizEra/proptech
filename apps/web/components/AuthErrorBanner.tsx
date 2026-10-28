"use client";

import { t } from "@proptech/i18n";
import { useSearchParams } from "next/navigation";

import { useLang } from "./useLang";

export function AuthErrorBanner() {
  const [lang] = useLang();
  const error = useSearchParams().get("auth_error");
  if (!error) return null;
  return <p role="alert" data-testid="auth-error" className="mx-auto mt-3 max-w-6xl rounded-md bg-[var(--pt-warn-bg)] px-4 py-2 text-sm">{t(lang, "authError")}</p>;
}
