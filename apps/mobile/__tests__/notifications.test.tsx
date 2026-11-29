/**
 * Mobile notifications (WP-0025): inbox with catalog messages, open → mark read → go to the details,
 * refusals go to the list the person can still see, mark all read, unread count on the account link.
 * Real shared client and i18n; mocked: session, router (focus = mount), the API.
 */
import { t } from "@proptech/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { NotificationsLink, NotificationsScreen } from "../src/NotificationsScreen";

jest.mock("../src/auth/AuthProvider", () => ({ useAuth: () => ({ status: "signedIn", getAccessToken: mockGetToken }) }));
const mockGetToken = async () => "tok-1";
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return { useRouter: () => mockRouter, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});

const lo = (k: Parameters<typeof t>[1]) => t("lo", k);
const part = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
type N = { id: string; kind: string; outcome: string; link_type: string | null; link_id: string | null; created_at: string; read: boolean };
let items: N[];
let calls: string[];
let failRead: boolean;

const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const n = (id: string, kind: string, outcome: string, link_type: string | null = null, link_id: string | null = null, read = false): N =>
  ({ id, kind, outcome, link_type, link_id, created_at: "2026-10-29T08:00:00Z", read });

beforeEach(() => {
  jest.clearAllMocks();
  calls = []; failRead = false;
  items = [
    n("n3", "VALUATION_REVIEWED", "ISSUED", "EVALUATION", "e1"),
    n("n2", "ASSET_REQUEST_DECIDED", "REJECTED"),
    n("n1", "MANDATE_DECIDED", "VERIFIED", "ORGANIZATION", "o1", true),
  ];
  globalThis.fetch = jest.fn(async (req: Request) => {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname.replace("/api/v1", "")}`;
    calls.push(route);
    if (route === "GET /me") return json(200, { account_id: "a", status: "ACTIVE", preferred_language: "lo", roles: [], contact_verified: true });
    if (route === "GET /notifications") return json(200, { unread: items.filter((x) => !x.read).length, items });
    const m = route.match(/^POST \/notifications\/(n\d)\/read$/);
    if (m) {
      if (failRead) return json(404, { detail: "notification not found" });
      items = items.map((x) => (x.id === m[1] ? { ...x, read: true } : x)); return json(204, null);
    }
    if (route === "POST /notifications/read-all") { items = items.map((x) => ({ ...x, read: true })); return json(204, null); }
    return json(500, { detail: `unexpected ${route}` });
  }) as unknown as typeof fetch;
});

test("each notification is a catalog message, unread ones first marked", async () => {
  await render(<NotificationsScreen />);
  expect(await screen.findByTestId("notification-n3")).toHaveTextContent(part(lo("ntf_VALUATION_REVIEWED_ISSUED")));
  expect(screen.getByTestId("notification-n2")).toHaveTextContent(part(lo("ntf_ASSET_REQUEST_DECIDED_REJECTED")));
  expect(screen.getByTestId("notification-n1")).toHaveTextContent(part(lo("ntf_MANDATE_DECIDED_VERIFIED")));
  expect(screen.getByTestId("notification-n3")).toBeSelected();     // unread
  expect(screen.getByTestId("notification-n1")).not.toBeSelected();
});

test("opening one marks it read and goes to the details", async () => {
  await render(<NotificationsScreen />);
  await fireEvent.press(await screen.findByTestId("notification-n3"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/valuations/e1"));
  expect(calls).toContain("POST /notifications/n3/read");
});

test("a refused request opens the request list, never an asset", async () => {
  await render(<NotificationsScreen />);
  await fireEvent.press(await screen.findByTestId("notification-n2"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/assets/requests"));
});

test("an already-read notification is opened without another read call", async () => {
  await render(<NotificationsScreen />);
  await fireEvent.press(await screen.findByTestId("notification-n1"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/organizations/o1"));
  expect(calls.filter((c) => c.endsWith("/read"))).toEqual([]);
});

test("if marking read fails the person stays and is told", async () => {
  failRead = true;
  await render(<NotificationsScreen />);
  await fireEvent.press(await screen.findByTestId("notification-n3"));
  expect(await screen.findByTestId("notifications-error")).toBeOnTheScreen();
  expect(mockRouter.push).not.toHaveBeenCalled();
});

test("mark all read clears the unread state; the button goes away", async () => {
  await render(<NotificationsScreen />);
  await fireEvent.press(await screen.findByTestId("mark-all-read"));
  await waitFor(() => expect(screen.queryByTestId("mark-all-read")).toBeNull());
  expect(screen.getByTestId("notification-n3")).not.toBeSelected();
});

test("an empty inbox says so", async () => {
  items = [];
  await render(<NotificationsScreen />);
  expect(await screen.findByTestId("no-notifications")).toHaveTextContent(lo("noNotifications"));
  expect(screen.queryByTestId("mark-all-read")).toBeNull();
});

test("the account link shows the unread count and opens the inbox", async () => {
  await render(<NotificationsLink />);
  expect(await screen.findByTestId("unread-count")).toHaveTextContent("(2)");
  await fireEvent.press(screen.getByTestId("nav-notifications"));
  expect(mockRouter.push).toHaveBeenCalledWith("/notifications");
});

test("no count when everything is read", async () => {
  items = items.map((x) => ({ ...x, read: true }));
  await render(<NotificationsLink />);
  await waitFor(() => expect(calls).toContain("GET /notifications"));
  expect(screen.queryByTestId("unread-count")).toBeNull();
});
