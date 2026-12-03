import { type APIRequestContext } from "@playwright/test";

// Mailpit catches what Keycloak sends in dev and CI (WP-0127); its API is not part of the app.
const MAILPIT = process.env.MAILPIT_URL ?? "http://localhost:8025";

/** Text of the newest mail to `to`, or "" while none has arrived. */
export async function latestMail(request: APIRequestContext, to: string): Promise<string> {
  const found = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  const messages = ((await found.json()) as { messages?: { ID: string }[] }).messages ?? [];
  if (messages.length === 0) return "";
  const message = await request.get(`${MAILPIT}/api/v1/message/${messages[0]!.ID}`);
  return ((await message.json()) as { Text: string }).Text;
}

/** The Keycloak action link in a verification mail. */
export const actionLink = (text: string) => text.match(/https?:\/\/\S*action-token\S*/)?.[0] ?? "";
