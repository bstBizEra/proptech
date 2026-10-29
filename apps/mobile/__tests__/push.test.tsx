/**
 * Phone notifications (WP-0026): opt-in toggle, permission only when turned on, token registered and
 * kept in secure storage, turning off must reach the server, sign-out forgets the phone, and a build
 * without an EAS project id offers nothing. Mocked: expo-notifications, secure store, the API.
 */
import { t } from "@proptech/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { disablePush, enablePush, forgetPushOnSignOut, pushState } from "../src/push";
import { PushToggle } from "../src/PushToggle";

jest.mock("../src/auth/AuthProvider", () => ({ useAuth: () => ({ status: "signedIn", getAccessToken: mockGetToken }) }));
const mockGetToken = async () => "tok-1";
jest.mock("../src/config", () => ({ API_BASE_URL: "http://localhost:8000", EAS_PROJECT_ID: "eas-project-1" }));
const mockStore = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
  deleteItemAsync: jest.fn(async (k: string) => { mockStore.delete(k); }),
}));
const mockNotif = { granted: true, tokenCalls: [] as unknown[], tokenFails: false };
jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  requestPermissionsAsync: jest.fn(async () => ({ granted: mockNotif.granted })),
  setNotificationChannelAsync: jest.fn(async () => null),
  AndroidImportance: { DEFAULT: 3 },
  getExpoPushTokenAsync: jest.fn(async (o: unknown) => {
    mockNotif.tokenCalls.push(o);
    if (mockNotif.tokenFails) throw new Error("no network");
    return { data: "ExponentPushToken[abcdefghij0123]" };
  }),
}));

const lo = (k: Parameters<typeof t>[1]) => t("lo", k);
const TOKEN = "ExponentPushToken[abcdefghij0123]";
const Notifications = jest.requireMock("expo-notifications");
let calls: { route: string; body: unknown }[];
let serverDown: boolean;
const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  mockNotif.granted = true; mockNotif.tokenCalls = []; mockNotif.tokenFails = false;
  calls = []; serverDown = false;
  globalThis.fetch = jest.fn(async (req: Request) => {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname.replace("/api/v1", "")}`;
    const text = await req.text();
    calls.push({ route, body: text ? JSON.parse(text) : null });
    if (route === "GET /me") return json(200, { account_id: "a", status: "ACTIVE", preferred_language: "lo", roles: [], contact_verified: true });
    if (serverDown) return json(503, { detail: "down" });
    if (route.startsWith("POST /push-devices")) return json(204, null);
    return json(500, { detail: route });
  }) as unknown as typeof fetch;
});
const pushCalls = () => calls.filter((c) => c.route.startsWith("POST /push-devices"));

test("nothing is asked at start; turning it on asks permission, registers the token and keeps it", async () => {
  await render(<PushToggle />);
  const box = await screen.findByTestId("push-on");
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(box).not.toBeChecked();
  expect(screen.getByTestId("push-toggle")).toHaveTextContent(new RegExp(lo("pushPrivacy").slice(0, 20)));
  await fireEvent.press(box);
  await waitFor(() => expect(screen.getByTestId("push-on")).toBeChecked());
  expect(mockNotif.tokenCalls).toEqual([{ projectId: "eas-project-1" }]);
  expect(pushCalls()).toEqual([{ route: "POST /push-devices", body: { platform: "ios", token: TOKEN } }]);
  expect(mockStore.get("proptech.push-token")).toBe(TOKEN);
});

test("a refused permission registers nothing and says how to fix it", async () => {
  mockNotif.granted = false;
  await render(<PushToggle />);
  await fireEvent.press(await screen.findByTestId("push-on"));
  expect(await screen.findByTestId("push-message")).toHaveTextContent(lo("pushDenied"));
  expect(mockNotif.tokenCalls).toEqual([]);
  expect(pushCalls()).toEqual([]);
});

test("turning it off unregisters with the server; if that fails it stays on", async () => {
  mockStore.set("proptech.push-token", TOKEN);
  serverDown = true;
  expect(await disablePush(apiFor())).toBe("ERROR");
  expect(mockStore.get("proptech.push-token")).toBe(TOKEN);                          // still receiving, so still on
  serverDown = false;
  expect(await disablePush(apiFor())).toBe("OFF");
  expect(pushCalls().at(-1)).toEqual({ route: "POST /push-devices/unregister", body: { token: TOKEN } });
  expect(mockStore.has("proptech.push-token")).toBe(false);
});

test("a failed registration is reported and nothing is stored", async () => {
  mockNotif.tokenFails = true;
  expect(await enablePush(apiFor())).toBe("ERROR");
  expect(mockStore.has("proptech.push-token")).toBe(false);
});

test("sign-out forgets the phone even when the server cannot be reached", async () => {
  mockStore.set("proptech.push-token", TOKEN);
  serverDown = true;
  await forgetPushOnSignOut(apiFor());
  expect(pushCalls()).toEqual([{ route: "POST /push-devices/unregister", body: { token: TOKEN } }]);
  expect(mockStore.has("proptech.push-token")).toBe(false);
});

test("a build without an EAS project id offers no push and asks for nothing", async () => {
  expect(await pushState("")).toBe("NOT_CONFIGURED");
  expect(await enablePush(apiFor(), "")).toBe("NOT_CONFIGURED");
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(pushCalls()).toEqual([]);
});

function apiFor() {
  const { createCustomerApi } = jest.requireActual("@proptech/api-client");
  return createCustomerApi("http://localhost:8000", mockGetToken);
}
