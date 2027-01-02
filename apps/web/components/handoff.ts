/**
 * One-shot values handed from one page to the next in this tab (WP-0126). Kept in sessionStorage, not the URL,
 * so a deed number never lands in a link, a log or the browser history. Storage can be off: then nothing is handed.
 */
export const CONTACT_DEED_KEY = "pt_contact_deed";
export const CONTACT_POST_KEY = "pt_contact_post";          // WP-0159: the post being reported
export const DEED_UPLOAD_FAILED_KEY = "pt_deed_upload_failed";

export function remember(key: string, value: string): void {
  try { sessionStorage.setItem(key, value); } catch { /* storage blocked: the next page just shows nothing extra */ }
}

/** Read a handed value once; it is removed so a reload does not show it again. */
export function takeOnce(key: string): string | null {
  try {
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return value;
  } catch { return null; }
}
