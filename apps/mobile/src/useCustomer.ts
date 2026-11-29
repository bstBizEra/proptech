import { createAccountApi, createCustomerApi } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "./auth/AuthProvider";
import { API_BASE_URL } from "./config";

/** Customer API bound to the signed-in session, plus the account's language (Lao by default). */
export function useCustomer() {
  const { status, getAccessToken } = useAuth();
  const api = useMemo(() => createCustomerApi(API_BASE_URL, getAccessToken), [getAccessToken]);
  const [lang, setLang] = useState<Lang>("lo");
  useEffect(() => {
    if (status !== "signedIn") return;
    createAccountApi(API_BASE_URL, getAccessToken).me()
      .then((me) => setLang(me.preferred_language === "en" ? "en" : "lo"))
      .catch(() => undefined);
  }, [status, getAccessToken]);
  const m = (k: MessageKey) => t(lang, k);
  return { api, status, lang, m };
}
