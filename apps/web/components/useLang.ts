"use client";

import type { Lang } from "@proptech/i18n";
import { useEffect, useState } from "react";

const KEY = "pt_lang";

/** UI language, remembered per browser (a convenience; the account preference is server-side). */
export function useLang(): [Lang, (l: Lang) => void] {
  const [lang, setLang] = useState<Lang>("lo");
  useEffect(() => {
    try {
      // WP-0146: ?lang= in the address, or the language a sign-in link asked for, wins and is remembered.
      const fromSignIn = /(?:^|; )ui_lang=(lo|en)/.exec(document.cookie)?.[1];
      if (fromSignIn) document.cookie = "ui_lang=; path=/; max-age=0";
      const asked = new URLSearchParams(window.location.search).get("lang") ?? fromSignIn;
      if (asked === "en" || asked === "lo") { setLang(asked); localStorage.setItem(KEY, asked); return; }
      const saved = localStorage.getItem(KEY);
      if (saved === "en" || saved === "lo") setLang(saved);
    } catch { /* storage unavailable: keep default */ }
  }, []);
  const update = (l: Lang) => {
    setLang(l);
    try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent("pt-lang", { detail: l }));
  };
  useEffect(() => {
    const on = (e: Event) => setLang((e as CustomEvent<Lang>).detail);
    window.addEventListener("pt-lang", on);
    return () => window.removeEventListener("pt-lang", on);
  }, []);
  return [lang, update];
}
