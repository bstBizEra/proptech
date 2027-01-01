/**
 * Mobile valuation screens (WP-0023): the panel on an asset (what is missing, the six site
 * questions, request, history) and one result (figure or why there is none, inputs, limitations,
 * versions, both-language notice). Real shared client and i18n; mocked: session, router, the API.
 */
import { t } from "@proptech/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";

import { ValuationPanel } from "../src/property/ValuationPanel";
import { ValuationScreen } from "../src/property/ValuationScreen";

jest.mock("../src/auth/AuthProvider", () => ({ useAuth: () => ({ status: "signedIn", getAccessToken: mockGetToken }) }));
const mockGetToken = async () => "tok-1";
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));

const lo = (k: Parameters<typeof t>[1]) => t("lo", k);
const part = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const ASSET = "aaaaaaaa-0000-0000-0000-000000000001";
const DISCLAIMER = { lo: "ການປະເມີນເບື້ອງຕົ້ນເທົ່ານັ້ນ", en: "Indicative estimate only" };
const CRITERIA = {
  ROAD_ACCESS: ["PAVED_MAIN_ROAD", "PAVED_SECONDARY", "UNPAVED"], CORNER_PLOT: ["YES", "NO"],
  LAND_LEVEL: ["ABOVE_ROAD", "LEVEL_WITH_ROAD"], FLOOD_EXPOSURE: ["NONE_KNOWN", "FREQUENT"],
  PLOT_SHAPE: ["REGULAR", "IRREGULAR"], UTILITIES: ["FULL", "NONE"],
};
const ANSWERS = { ROAD_ACCESS: "PAVED_SECONDARY", CORNER_PLOT: "NO", LAND_LEVEL: "LEVEL_WITH_ROAD",
  FLOOD_EXPOSURE: "NONE_KNOWN", PLOT_SHAPE: "REGULAR", UTILITIES: "FULL" };
const party = (id: string, name: string, role = "OWNER", missing: string[] = []) => ({ party_id: id, party_name_lo: name, role, missing });
const summary = (no: string, extra: Record<string, unknown> = {}) => ({
  id: `e-${no}`, asset_id: ASSET, evaluation_no: no, evaluation_type: "AUTOMATED_INDICATIVE", outcome: "ISSUED", currency: "LAK",
  indicative_value: "1089000000.0000", confidence: "MEDIUM", created_at: "2026-10-28T12:00:00Z", superseded: false, ...extra,
});
const evaluation = (extra: Record<string, unknown> = {}) => ({
  ...summary("VAL-000001"), id: "e1", asset_code: "PT-000001", range_low_value: "990000000.0000", range_high_value: "1188000000.0000",
  review_reason: null, eligible_area_sqm: "900.0000", reference_unit_price: "1100000.0000", land_baseline: "990000000.0000",
  adjusted_land_value: "1089000000.0000", building_value: "0.0000",
  market: { zone_level: "VILLAGE", zone_name_lo: "ບ້ານ ສະໜາມໄຊ", eligible_count: 3, confidence: "MEDIUM" },
  criteria: { ...ANSWERS, POI_PROXIMITY: "MEDIUM" }, adjustments: [{ criterion: "UTILITIES", level: "FULL", rate: "0.1000" }],
  limitations: ["SELF_DECLARED_CRITERIA", "LAND_ONLY"], versions: { model: "R1-DETERMINISTIC-1.0", result_digest: "abc123" },
  reproducible: true, snapshot: {}, disclaimer: DISCLAIMER, ...extra,
});

type Call = { method: string; path: string; body: unknown };
let calls: Call[];
let state: { eligible: ReturnType<typeof party>[]; blocked: ReturnType<typeof party>[]; history: unknown[];
  requestStatus: number; detail: unknown; flaky: number; shares: unknown[] };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  calls = [];
  jest.clearAllMocks();
  state = { eligible: [party("p1", "ນາງ ນ້ອຍ")], blocked: [], history: [], requestStatus: 201, detail: evaluation(), flaky: 0, shares: [] };
  globalThis.fetch = jest.fn(async (req: Request) => {
    const url = new URL(req.url);
    const path = url.pathname.replace("/api/v1", "");
    const text = await req.text();
    calls.push({ method: req.method, path, body: text ? JSON.parse(text) : null });
    const route = `${req.method} ${path}`;
    if (route === "GET /me") return json(200, { account_id: "a", status: "ACTIVE", preferred_language: "lo", roles: [], contact_verified: true });
    if (route === `GET /assets/${ASSET}/valuation-eligibility`)
      return json(200, { eligible_parties: state.eligible, blocked_parties: state.blocked, criteria: CRITERIA, disclaimer: DISCLAIMER });
    if (route === `GET /assets/${ASSET}/valuations`) return json(200, state.history);
    if (route === `POST /assets/${ASSET}/valuations`) return state.requestStatus === 201
      ? json(201, evaluation({ id: "e-new" })) : json(state.requestStatus, { detail: { code: "NOT_ELIGIBLE", missing: ["RELATIONSHIP_NOT_VERIFIED"] } });
    if (route === "GET /valuations/e1/shares") return json(200, state.shares);
    if (route === "POST /valuations/e1/shares") {
      state.shares = [{ id: "s1", label: (calls.at(-1)!.body as { label: string | null }).label, expires_at: "2026-11-04T12:00:00Z",
        created_at: "2026-10-28T12:00:00Z", revoked_at: null, view_count: 0, last_viewed_at: null, active: true }];
      return json(201, { id: "s1", token: "tok-123", expires_at: "2026-11-04T12:00:00Z" });
    }
    if (route === "POST /valuations/e1/shares/s1/revoke") {
      state.shares = state.shares.map((x) => ({ ...(x as object), revoked_at: "2026-10-29T12:00:00Z", active: false }));
      return json(204, null);
    }
    if (route === "GET /valuations/e1") return json(200, state.detail);
    if (route === "GET /valuations/flaky") return state.flaky-- > 0 ? json(503, { detail: "down" }) : json(200, state.detail);
    if (route.startsWith("GET /valuations/")) return json(404, { detail: "not found" });
    return json(500, { detail: `unexpected ${route}` });
  }) as unknown as typeof fetch;
});

const answerAll = async () => {
  for (const [c, l] of Object.entries(ANSWERS)) await fireEvent.press(screen.getByTestId(`crit-${c}-${l}`));
};

// --- panel ------------------------------------------------------------------------

test("an unverified asset says exactly what is missing and offers no request", async () => {
  state.eligible = [];
  state.blocked = [party("p1", "ນາງ ນ້ອຍ", "OWNER", ["RELATIONSHIP_NOT_VERIFIED", "DEED_LOCATION_NOT_VERIFIED"]),
    party("p2", "ທ້າວ ສົມໃຈ", "CO_OWNER", ["DEED_LOCATION_NOT_VERIFIED"])];
  await render(<ValuationPanel assetId={ASSET} lang="lo" />);
  expect(await screen.findByTestId("valuation-blocked")).toHaveTextContent(part(lo("valuationNeeds")));
  expect(screen.getByTestId("missing-RELATIONSHIP_NOT_VERIFIED")).toHaveTextContent(part(lo("miss_RELATIONSHIP_NOT_VERIFIED")));
  expect(screen.getAllByTestId("missing-DEED_LOCATION_NOT_VERIFIED")).toHaveLength(1);        // de-duplicated across parties
  expect(screen.getByTestId("valuation-disclaimer")).toHaveTextContent(DISCLAIMER.lo);
  expect(screen.queryByTestId("request-valuation")).toBeNull();
});

test("all six site questions must be answered before a request, which opens the result", async () => {
  await render(<ValuationPanel assetId={ASSET} lang="lo" />);
  const button = await screen.findByTestId("request-valuation");
  expect(screen.queryByTestId("val-party-p1")).toBeNull();                                  // one party: no choice to make
  expect(screen.getByTestId("crit-ROAD_ACCESS-PAVED_SECONDARY")).toHaveTextContent(lo("lvl_ROAD_ACCESS_PAVED_SECONDARY"));
  await fireEvent.press(screen.getByTestId("crit-ROAD_ACCESS-PAVED_SECONDARY"));
  expect(button).toBeDisabled();
  await answerAll();
  expect(button).toBeEnabled();
  await fireEvent.press(button);
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/valuations/e-new"));
  const post = calls.find((c) => c.method === "POST")!;
  expect(post.body).toEqual({ currency: "LAK", party_id: "p1", criteria: ANSWERS });
});

test("answers already given as site facts start filled in and are marked", async () => {
  // WP-0154, as the web panel.
  await render(<ValuationPanel assetId={ASSET} lang="lo" siteFacts={{ road_access: "UNPAVED", corner_plot: "YES" } as never} />);
  expect(await screen.findByTestId("crit-ROAD_ACCESS-from-facts")).toHaveTextContent(part(lo("fromSiteFacts")));
  expect(screen.getByTestId("crit-CORNER_PLOT-from-facts")).toBeTruthy();
  expect(screen.queryByTestId("crit-PLOT_SHAPE-from-facts")).toBeNull();
});

test("with two eligible parties the person chooses who it is for", async () => {
  state.eligible = [party("p1", "ນາງ ນ້ອຍ"), party("org1", "ບໍລິສັດ ທົດສອບ", "OWNER")];
  await render(<ValuationPanel assetId={ASSET} lang="lo" />);
  await fireEvent.press(await screen.findByTestId("val-party-org1"));
  await answerAll();
  await fireEvent.press(screen.getByTestId("request-valuation"));
  await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
  expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({ party_id: "org1" });
});

test("a refused request shows the reason and stays on the asset", async () => {
  state.requestStatus = 409;
  await render(<ValuationPanel assetId={ASSET} lang="lo" />);
  await screen.findByTestId("request-valuation");
  await answerAll();
  await fireEvent.press(screen.getByTestId("request-valuation"));
  expect(await screen.findByTestId("valuation-error")).toHaveTextContent(part(lo("errNotEligible")));
  expect(mockRouter.push).not.toHaveBeenCalled();
});

test("on an archived asset the panel keeps the history but offers no new request (WP-0075)", async () => {
  state.history = [summary("VAL-000001")];
  await render(<ValuationPanel assetId={ASSET} lang="lo" readOnly />);
  expect(await screen.findByTestId("valuation-VAL-000001")).toHaveTextContent(/1,089,000,000 LAK/);
  expect(screen.queryByTestId("request-valuation")).toBeNull();
  expect(screen.queryByTestId("crit-ROAD_ACCESS")).toBeNull();
});

test("history lists every earlier result with outcome and type, and opens one", async () => {
  state.history = [
    summary("VAL-000003", { evaluation_type: "PROFESSIONAL_REVIEW" }),
    summary("VAL-000002", { outcome: "REVIEW_REQUIRED", indicative_value: null, confidence: null, superseded: true }),
  ];
  await render(<ValuationPanel assetId={ASSET} lang="lo" />);
  const reviewed = await screen.findByTestId("valuation-VAL-000003");
  expect(reviewed).toHaveTextContent(/1,089,000,000 LAK/);
  expect(reviewed).toHaveTextContent(part(lo("type_PROFESSIONAL_REVIEW")));
  const review = screen.getByTestId("valuation-VAL-000002");
  expect(review).toHaveTextContent(part(lo("outcome_REVIEW_REQUIRED")));
  expect(review).toHaveTextContent(part(lo("superseded")));
  expect(review).not.toHaveTextContent(/LAK/);
  await fireEvent.press(review);
  expect(mockRouter.push).toHaveBeenCalledWith("/valuations/e-VAL-000002");
});

// --- result -----------------------------------------------------------------------

test("an issued result shows figure, range, confidence, inputs, adjustments, limitations, versions and both notices", async () => {
  await render(<ValuationScreen id="e1" />);
  expect(await screen.findByTestId("indicative-value")).toHaveTextContent("1,089,000,000 LAK");
  expect(screen.getByTestId("value-range")).toHaveTextContent("990,000,000 LAK – 1,188,000,000 LAK");
  expect(screen.getByTestId("confidence")).toHaveTextContent(lo("conf_MEDIUM"));
  expect(screen.getByTestId("valuation-type")).toHaveTextContent(lo("type_AUTOMATED_INDICATIVE"));
  const notice = screen.getByTestId("disclaimer");
  expect(notice).toHaveTextContent(part(DISCLAIMER.lo));
  expect(notice).toHaveTextContent(part(DISCLAIMER.en));                                  // both languages, always
  expect(screen.getByTestId("zone")).toHaveTextContent(part("ບ້ານ ສະໜາມໄຊ"));
  expect(screen.getByTestId("valuation-adjustments")).toHaveTextContent(part(`${lo("lvl_UTILITIES_FULL")} +10%`));
  expect(screen.getByTestId("valuation-adjustments")).toHaveTextContent(part(lo("lvl_POI_PROXIMITY_MEDIUM")));
  expect(screen.getByTestId("valuation-limitations")).toHaveTextContent(part(lo("lim_LAND_ONLY")));
  expect(screen.getByTestId("reproducible")).toHaveTextContent(part(lo("reproducibleOk")));
  expect(screen.getByTestId("valuation-versions")).toHaveTextContent(/result_digest: abc123/);
  expect(screen.queryByTestId("valuation-review")).toBeNull();
  await fireEvent.press(screen.getByTestId("valuation-asset"));
  expect(mockRouter.push).toHaveBeenCalledWith(`/assets/${ASSET}`);
});

test("a result with no figure says why and shows no amount", async () => {
  state.detail = evaluation({ outcome: "REVIEW_REQUIRED", review_reason: "INSUFFICIENT_MARKET_EVIDENCE", indicative_value: null,
    range_low_value: null, range_high_value: null, confidence: null, adjusted_land_value: null, land_baseline: null });
  await render(<ValuationScreen id="e1" />);
  const why = await screen.findByTestId("valuation-review");
  expect(why).toHaveTextContent(part(lo("outcome_REVIEW_REQUIRED")));
  expect(why).toHaveTextContent(part(lo("review_INSUFFICIENT_MARKET_EVIDENCE")));
  expect(screen.queryByTestId("valuation-result")).toBeNull();
  expect(screen.getByTestId("disclaimer")).toHaveTextContent(part(DISCLAIMER.en));
});

test("a reviewer's decline is labelled as a professional review with its reason", async () => {
  state.detail = evaluation({ evaluation_type: "PROFESSIONAL_REVIEW", outcome: "DECLINED", review_reason: "TITLE_CONCERN",
    indicative_value: null, range_low_value: null, range_high_value: null, confidence: null, adjusted_land_value: null,
    limitations: ["PROFESSIONAL_REVIEW_NOT_CERTIFICATION"] });
  await render(<ValuationScreen id="e1" />);
  expect(await screen.findByTestId("valuation-type")).toHaveTextContent(lo("type_PROFESSIONAL_REVIEW"));
  expect(screen.getByTestId("valuation-review")).toHaveTextContent(part(lo("review_TITLE_CONCERN")));
  expect(screen.getByTestId("valuation-limitations")).toHaveTextContent(part(lo("lim_PROFESSIONAL_REVIEW_NOT_CERTIFICATION")));
});

test("a result that no longer reproduces is flagged, not hidden", async () => {
  state.detail = evaluation({ reproducible: false });
  await render(<ValuationScreen id="e1" />);
  expect(await screen.findByTestId("reproducible")).toHaveTextContent(part(lo("reproducibleFail")));
});

test("someone else's or a missing result says not found or no access (WP-0142)", async () => {
  await render(<ValuationScreen id="nope" />);
  expect(await screen.findByTestId("valuation-not-found")).toHaveTextContent(lo("notFoundHere"));
  expect(screen.queryByTestId("disclaimer")).toBeNull();
});

test("a failed load is not 'not found': it offers a retry that recovers (WP-0142)", async () => {
  state.flaky = 1;
  await render(<ValuationScreen id="flaky" />);
  await screen.findByTestId("valuation-load-error");
  expect(screen.queryByTestId("valuation-not-found")).toBeNull();
  await fireEvent.press(screen.getByTestId("valuation-load-error-retry"));
  expect(await screen.findByTestId("disclaimer")).toBeTruthy();
});

test("the owner shares an issued result through the phone, sees the link once, and revokes it (WP-0142)", async () => {
  const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
  await render(<ValuationScreen id="e1" />);
  await fireEvent.press(await screen.findByTestId("share-days-14"));
  await fireEvent.changeText(screen.getByTestId("share-label"), "BCEL");
  await fireEvent.press(screen.getByTestId("share-create"));
  expect(await screen.findByTestId("share-url")).toHaveTextContent("http://localhost:3000/shared#tok-123");
  expect(calls.find((c) => c.method === "POST")!.body).toEqual({ days: 14, label: "BCEL" });
  await fireEvent.press(screen.getByTestId("share-send"));
  expect(share).toHaveBeenCalledWith({ message: "http://localhost:3000/shared#tok-123" });
  await fireEvent.press(await screen.findByTestId("share-revoke-s1"));
  await waitFor(() => expect(screen.getByTestId("share-s1")).toHaveTextContent(new RegExp(lo("shareRevoked"))));
});

test("a result with no figure cannot be shared", async () => {
  state.detail = evaluation({ outcome: "REVIEW_REQUIRED", indicative_value: null });
  await render(<ValuationScreen id="e1" />);
  await screen.findByTestId("disclaimer");
  expect(screen.queryByTestId("share-panel")).toBeNull();
});
