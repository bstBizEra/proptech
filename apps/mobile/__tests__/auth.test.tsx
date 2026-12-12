/**
 * Mobile sign-in lifecycle (ADR-0001 §5) through the real AuthProvider + AccountScreen.
 * Mocked: expo-auth-session (browser round-trip), expo-web-browser, expo-secure-store
 * (in-memory mockKeychain) and the API (fake fetch). Everything else is production code.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { act } from "react";

import { AuthProvider, DISCOVERY_TIMEOUT_MS } from "../src/auth/AuthProvider";
import { AccountScreen } from "../src/AccountScreen";

const mockKeychain = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 2,
  getItemAsync: jest.fn(async (k: string) => mockKeychain.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => { mockKeychain.set(k, v); }),
  deleteItemAsync: jest.fn(async (k: string) => { mockKeychain.delete(k); }),
}));

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(async () => ({ type: "success" })),
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
}));

const mockDiscovery = {
  authorizationEndpoint: "http://idp/auth", tokenEndpoint: "http://idp/token",
  revocationEndpoint: "http://idp/revoke", endSessionEndpoint: "http://idp/logout",
};
let mockAuthResponse: unknown = null;
const mockPromptAsync = jest.fn(async () => undefined);
const mockRequest = { codeVerifier: "verifier-123" }; // stable, like the real hook's request
let mockFreshRequestEachRender = false; // simulates effect re-runs (new request identity)
jest.mock("expo-auth-session", () => ({
  ResponseType: { Code: "code" },
  TokenTypeHint: { RefreshToken: "refresh_token" },
  makeRedirectUri: ({ path }: { path: string }) => `proptech://${path}`,
  fetchDiscoveryAsync: jest.fn(async () => mockDiscovery),
  useAuthRequest: () => [mockFreshRequestEachRender ? { codeVerifier: "verifier-123" } : mockRequest,
    mockAuthResponse, mockPromptAsync],
  exchangeCodeAsync: jest.fn(),
  refreshAsync: jest.fn(),
  revokeAsync: jest.fn(async () => true),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const AuthSession = require("expo-auth-session");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WebBrowser = require("expo-web-browser");

const tokens = (n: number) => ({ accessToken: `at-${n}`, refreshToken: `rt-${n}`,
  issuedAt: Math.floor(Date.now() / 1000), expiresIn: 300 });
let lastAuth: string | null = null;
let me = { account_id: "a1", status: "ACTIVE", preferred_language: "lo", roles: ["customer"], contact_verified: true };

beforeEach(() => {
  mockKeychain.clear();
  AuthSession.fetchDiscoveryAsync.mockImplementation(async () => mockDiscovery);
  mockAuthResponse = null;
  mockFreshRequestEachRender = false;
  jest.clearAllMocks();
  me = { ...me, status: "ACTIVE", preferred_language: "lo" };
  globalThis.fetch = jest.fn(async (input: Request) => {
    lastAuth = input.headers.get("Authorization");
    if (input.method === "PATCH") me = { ...me, ...(JSON.parse(await input.text())) };
    return new Response(JSON.stringify(me), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
});

const ui = () => <AuthProvider><AccountScreen /></AuthProvider>;

test("first launch is signed out; Sign in opens the system browser (PKCE request)", async () => {
  await render(ui());
  expect(await screen.findByTestId("signed-out")).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId("sign-in"));
  expect(mockPromptAsync).toHaveBeenCalledTimes(1);
});

test("browser success → code exchange with the PKCE verifier → refresh token in mockKeychain → /me with bearer", async () => {
  AuthSession.exchangeCodeAsync.mockResolvedValueOnce(tokens(1));
  const view = await render(ui());
  await screen.findByTestId("signed-out");
  mockAuthResponse = { type: "success", params: { code: "code-xyz" } };
  await view.rerender(ui());
  expect(await screen.findByTestId("account")).toBeOnTheScreen();
  expect(AuthSession.exchangeCodeAsync).toHaveBeenCalledWith(
    expect.objectContaining({ code: "code-xyz", redirectUri: "proptech://auth/callback",
      extraParams: { code_verifier: "verifier-123" } }), mockDiscovery);
  expect(mockKeychain.get("pt.refresh_token")).toBe("rt-1");
  expect(lastAuth).toBe("Bearer at-1");
  expect(screen.getByTestId("account-status")).toHaveTextContent("ໃຊ້ງານໄດ້");
});

test("relaunch restores the session from the mockKeychain and rotates the refresh token", async () => {
  mockKeychain.set("pt.refresh_token", "rt-old");
  AuthSession.refreshAsync.mockResolvedValueOnce(tokens(2));
  await render(ui());
  expect(await screen.findByTestId("account")).toBeOnTheScreen();
  expect(AuthSession.refreshAsync).toHaveBeenCalledWith({ clientId: "proptech-mobile", refreshToken: "rt-old" }, mockDiscovery);
  expect(mockKeychain.get("pt.refresh_token")).toBe("rt-2");
  expect(lastAuth).toBe("Bearer at-2");
});

test("a revoked refresh token signs out cleanly and wipes the mockKeychain", async () => {
  mockKeychain.set("pt.refresh_token", "rt-revoked");
  AuthSession.refreshAsync.mockRejectedValueOnce(new Error("invalid_grant"));
  await render(ui());
  expect(await screen.findByTestId("signed-out")).toBeOnTheScreen();
  expect(mockKeychain.has("pt.refresh_token")).toBe(false);
});

test("sign out revokes the refresh token, clears the mockKeychain and ends the IdP session", async () => {
  mockKeychain.set("pt.refresh_token", "rt-live");
  AuthSession.refreshAsync.mockResolvedValueOnce({ ...tokens(3), refreshToken: "rt-live" });
  await render(ui());
  await screen.findByTestId("account");
  await fireEvent.press(screen.getByTestId("sign-out"));
  await waitFor(() => expect(screen.getByTestId("signed-out")).toBeOnTheScreen());
  expect(AuthSession.revokeAsync).toHaveBeenCalledWith(
    { clientId: "proptech-mobile", token: "rt-live", tokenTypeHint: "refresh_token" }, mockDiscovery);
  expect(mockKeychain.has("pt.refresh_token")).toBe(false);
  const [url, redirect] = WebBrowser.openAuthSessionAsync.mock.calls[0];
  expect(url).toBe("http://idp/logout?client_id=proptech-mobile&post_logout_redirect_uri=proptech%3A%2F%2Fauth%2Flogout");
  expect(redirect).toBe("proptech://auth/logout");
});

test("pending verification shows guidance; language preference is saved with the bearer token", async () => {
  me = { ...me, status: "PENDING_VERIFICATION" };
  mockKeychain.set("pt.refresh_token", "rt");
  AuthSession.refreshAsync.mockResolvedValueOnce(tokens(4));
  await render(ui());
  expect(await screen.findByText(/ກະລຸນາຢືນຢັນອີເມວ/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId("verify-email"));                 // WP-0142: the web's verify-email step
  expect(jest.requireMock("expo-web-browser").openBrowserAsync)
    .toHaveBeenCalledWith("http://localhost:3000/auth/login?action=verify-email&returnTo=%2Faccount&lang=lo");
  await fireEvent.press(screen.getByTestId("lang-en"));
  await waitFor(() => expect(screen.getByText("Preferred language")).toBeOnTheScreen());
  expect(lastAuth).toBe("Bearer at-4");
});

test("an authorization code is exchanged once even if the screen re-renders", async () => {
  AuthSession.exchangeCodeAsync.mockResolvedValue(tokens(5));
  mockFreshRequestEachRender = true;
  const view = await render(ui());
  await screen.findByTestId("signed-out");
  mockAuthResponse = { type: "success", params: { code: "single-use" } };
  await view.rerender(ui());
  await view.rerender(ui());
  await screen.findByTestId("account");
  expect(AuthSession.exchangeCodeAsync).toHaveBeenCalledTimes(1);
});

test("an IdP error response is surfaced, not swallowed", async () => {
  const view = await render(ui());
  await screen.findByTestId("signed-out");
  mockAuthResponse = { type: "error", error: { code: "access_denied" } };
  await view.rerender(ui());
  expect(await screen.findByTestId("auth-error")).toBeOnTheScreen();
});

test("sign out first runs the before-sign-out hook with a still-valid session (WP-0026: forget this phone)", async () => {
  mockKeychain.set("pt.refresh_token", "rt-live");
  AuthSession.refreshAsync.mockResolvedValueOnce({ ...tokens(3), refreshToken: "rt-live" });
  const order: string[] = [];
  const hook = jest.fn(async (getAccessToken: () => Promise<string | null>) => {
    order.push(`hook:${(await getAccessToken()) ? "token" : "none"}`);
  });
  AuthSession.revokeAsync.mockImplementationOnce(async () => { order.push("revoke"); return true; });
  await render(<AuthProvider beforeSignOut={hook}><AccountScreen /></AuthProvider>);
  await screen.findByTestId("account");
  await fireEvent.press(screen.getByTestId("sign-out"));
  await waitFor(() => expect(screen.getByTestId("signed-out")).toBeOnTheScreen());
  expect(order).toEqual(["hook:token", "revoke"]);
});


// WP-0038, CI run 42109882640: with the identity provider unreachable the account screen spun forever.
describe("identity provider unreachable", () => {
  test("a failed discovery shows signed out with a clear message, and Sign in retries instead of doing nothing", async () => {
    AuthSession.fetchDiscoveryAsync.mockRejectedValueOnce(new Error("Network request failed"));
    await render(ui());
    expect(await screen.findByTestId("signed-out")).toBeOnTheScreen();
    expect(screen.getByTestId("auth-unavailable")).toHaveTextContent(/cannot be reached|ບໍ່ສາມາດເຊື່ອມຕໍ່/);
    expect(screen.queryByTestId("auth-error")).toBeNull();
    expect(screen.queryByLabelText(/Loading|ກຳລັງ/)).toBeNull();     // no endless spinner

    await fireEvent.press(screen.getByTestId("sign-in"));             // now reachable: retried, browser not opened yet
    await waitFor(() => expect(AuthSession.fetchDiscoveryAsync).toHaveBeenCalledTimes(2));
    expect(mockPromptAsync).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId("auth-unavailable")).toBeNull());
    await fireEvent.press(screen.getByTestId("sign-in"));
    expect(mockPromptAsync).toHaveBeenCalledTimes(1);
  });

  test("discovery that never answers ends at the deadline, not in a spinner", async () => {
    jest.useFakeTimers();
    try {
      AuthSession.fetchDiscoveryAsync.mockImplementationOnce(() => new Promise(() => undefined));
      await render(ui());
      expect(screen.queryByTestId("signed-out")).toBeNull();
      await act(async () => { jest.advanceTimersByTime(DISCOVERY_TIMEOUT_MS); });
      expect(await screen.findByTestId("auth-unavailable")).toBeOnTheScreen();
      expect(screen.getByTestId("sign-in")).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  test("an outage does not sign a person out: the stored refresh token is kept and the session restored later", async () => {
    mockKeychain.set("pt.refresh_token", "rt-0");
    const stored = [...mockKeychain.entries()];
    AuthSession.fetchDiscoveryAsync.mockRejectedValueOnce(new Error("offline"));
    AuthSession.refreshAsync.mockResolvedValueOnce(tokens(2));
    await render(ui());
    await screen.findByTestId("auth-unavailable");
    expect([...mockKeychain.entries()]).toEqual(stored);              // nothing cleared
    await fireEvent.press(screen.getByTestId("sign-in"));             // discovery succeeds on retry
    expect(await screen.findByTestId("account")).toBeOnTheScreen();
    expect(AuthSession.refreshAsync).toHaveBeenCalledTimes(1);
  });
});
