/**
 * Mobile asset screens (WP-0020): portfolio, asset detail with the deed and its review status,
 * the three-step registration, and requests to be linked to an already-registered deed.
 * Real shared client, deed rules and i18n; mocked: session, router, native picker, the map
 * step (replaced by a confirm button), Linking, and the API (in-memory, contract shapes).
 */
import { t } from "@proptech/i18n";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Linking } from "react-native";

import { AssetRequestsScreen } from "../src/property/AssetRequestsScreen";
import { AssetScreen } from "../src/property/AssetScreen";
import { AssetsScreen } from "../src/property/AssetsScreen";
import { NewAssetScreen } from "../src/property/NewAssetScreen";

jest.mock("../src/auth/AuthProvider", () => ({ useAuth: () => ({ status: "signedIn", getAccessToken: mockGetToken }) }));
const mockGetToken = async () => "tok-1";
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@react-native-picker/picker", () => {
  const { Text, View } = jest.requireActual("react-native");
  const Picker = ({ children, testID, onValueChange }: { children: React.ReactNode; testID: string; onValueChange: unknown }) =>
    <View testID={testID} onValueChange={onValueChange}>{children}</View>;
  Picker.Item = ({ label }: { label: string }) => <Text>{label}</Text>;
  return { Picker };
});
// The map step is covered by LocationPickerScreen.test; here it only hands back a confirmed location.
jest.mock("../src/LocationPickerScreen", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return { LocationPickerScreen: ({ onConfirm }: { onConfirm: (l: unknown, label: string) => void }) => (
    <Pressable testID="fake-confirm" onPress={() => onConfirm({ province_id: "pv", district_id: "ds", village_id: null,
      village_missing_reason: "NO_VILLAGE_DATA", point: null, point_source: null }, "Khong, Champasak")}><Text>map</Text></Pressable>
  ) };
});

const lo = (k: Parameters<typeof t>[1]) => t("lo", k);
const part = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));     // contains, not equals
const ASSET = "aaaaaaaa-0000-0000-0000-000000000001";
const LTD = "123456 16 001 0021";
type Call = { method: string; path: string; body: unknown; ifMatch: string | null };
let calls: Call[];
let state: { verified: string[]; orgMandate: string; requests: Record<string, unknown>[]; docs: Record<string, unknown>[];
  taken: boolean; profile: boolean; archived: boolean; role: string; profileDown?: number };

const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const unit = (id: string, name_lo: string) => ({ id, code: id, name_lo, name_en: null, level: "x" });
const DOMAINS = ["TITLE_IDENTITY", "LOCATION", "ISSUE_AUTHORITY", "TITLEHOLDER", "SPOUSE_CO_OWNERS", "RIGHTS", "PARCEL_REGISTRY", "SURVEY", "CERTIFICATION"];
const title = () => ({
  id: "t1", ltd_number: "123456160010021", ltd_display: LTD, record_status: "CURRENT", barcode: "LA-1", cadastral_ref: null,
  issue_number: null, issue_revision: null, issue_date: null, issue_place_lo: null, authority_name_lo: null, department_name_lo: null,
  office_name_lo: null, right_type: "CO_OWNERSHIP", acquisition_method: null, acquired_on: null, term_end: null,
  registration_book_no: null, sheet_no: null, land_map_no: null, plot_no: "21", land_type_printed_lo: null, deed_area_sqm: "900.0000",
  survey_area_sqm: null, map_scale_denominator: null, boundary_description_lo: null, certification_date: null, certifying_officer_name_lo: null,
  parties: [{ role: "TITLEHOLDER", name_lo: "ນາງ ນ້ອຍ", name_en: null, share_pct: "50.0000", is_registrant: true },
    { role: "CO_OWNER", name_lo: "ທ້າວ ສົມໃຈ", name_en: null, share_pct: "50.0000", is_registrant: false }],
  verification: Object.fromEntries(DOMAINS.map((d) => [d, state.verified.includes(d) ? "VERIFIED" : "UNVERIFIED"])),
  consistency_warnings: [],
});
const asset = () => ({
  id: ASSET, asset_code: "PT-000001", asset_type: "LAND", nickname: null, onboarding_source: "LTD_ID", ltd_display: LTD,
  deed_area_sqm: "900.0000", province: unit("pv", "ຈຳປາສັກ"), district: unit("ds", "ໂຂງ"), village: null,
  my_relationships: [{ id: "r1", party_id: "p1", party_name_lo: "ນາງ ນ້ອຍ", role: state.role, status: "CLAIMED" }],
  created_at: "2026-10-28T12:00:00Z", point: null, location_source: "MANUAL", village_missing_reason: "NO_VILLAGE_DATA",
  status: state.archived ? "ARCHIVED" : "ACTIVE", record_version: 3,
  site_facts: { frontage_m: null, depth_m: null, road_access: null, road_width_m: null, utility_electricity: null, utility_water: null,
    utility_drainage: null, utility_internet: null, land_use: null }, source_url: null, source_note: null,
  relationships: [{ id: "r1", party_id: "p1", party_name_lo: "ນາງ ນ້ອຍ", role: state.role, status: "CLAIMED" }], title: title(),
});

beforeEach(() => {
  calls = [];
  jest.clearAllMocks();
  state = { verified: [], orgMandate: "CLAIMED", requests: [], docs: [], taken: false, profile: true, archived: false, role: "OWNER" };
  globalThis.fetch = jest.fn(async (req: Request) => {
    const url = new URL(req.url);
    const path = url.pathname.replace("/api/v1", "");
    const text = await req.text();
    const body = text ? JSON.parse(text) : null;
    calls.push({ method: req.method, path: path + url.search, body, ifMatch: req.headers.get("If-Match") });
    const route = `${req.method} ${path}`;
    if (route === "GET /me") return json(200, { account_id: "a", status: "ACTIVE", preferred_language: "lo", roles: [], contact_verified: true });
    if (route === "GET /profile" && (state.profileDown ?? 0) > 0) { state.profileDown!--; return json(503, { detail: "down" }); }
    if (route === "GET /profile") return state.profile ? json(200, { party_id: "p1", name_lo: "ນາງ ນ້ອຍ" }) : json(404, { detail: "no profile" });
    if (route === "GET /organizations") return json(200, [{ id: "org1", legal_name_lo: "ບໍລິສັດ ທົດສອບ", legal_name_en: null,
      enterprise_form: "LIMITED_COMPANY", registration_number: "1", status: "ACTIVE", verification_level: "BASIC",
      my_mandate: { id: "m1", role: "OWNER", status: state.orgMandate } }]);
    if (route === "GET /assets") return json(200, url.search === "?status=ARCHIVED" ? [{ ...asset(), status: "ARCHIVED" }] : [asset()]);
    if (route === `POST /assets/${ASSET}/archive`) { state.archived = true; return json(200, asset()); }
    if (route === `POST /assets/${ASSET}/restore`) { state.archived = false; return json(200, asset()); }
    if (route === `GET /assets/${ASSET}/valuation-eligibility`) return json(200, { eligible_parties: [{ party_id: "p1",
      party_name_lo: "ນາງ ນ້ອຍ", role: "OWNER", missing: [] }], blocked_parties: [], criteria: { CORNER_PLOT: ["YES", "NO"] },
      disclaimer: { lo: "ເບື້ອງຕົ້ນ", en: "Indicative" } });
    if (route === `GET /assets/${ASSET}/valuations`) return json(200, []);
    if (route === `GET /assets/${ASSET}`) return json(200, asset());
    if (route.startsWith("GET /assets/")) return json(404, { detail: "not found" });
    if (route === `PUT /assets/${ASSET}/location`) return json(200, { ...asset(), village: unit("v9", "ບ້ານ ໃໝ່") });
    if (route === `PUT /assets/${ASSET}/title`) return json(200, { ...asset(), title: { ...title(), barcode: body.barcode } });
    if (route === "POST /assets") return state.taken
      ? json(409, { detail: { code: "TITLE_ALREADY_REGISTERED" } }) : json(201, { ...asset(), id: "new-1" });
    if (route === "GET /documents") return json(200, state.docs);
    if (route === "POST /documents/d1/url") return json(200, { url: "https://s3.test/signed", expires_in: 60 });
    if (route === "GET /asset-claims") return json(200, state.requests);
    if (route === "POST /asset-claims") {
      if (body.ltd_number.startsWith("000099")) return json(404, { detail: { code: "NO_SUCH_TITLE" } });
      state.requests = [{ id: "q1", ltd_display: LTD, party_name_lo: "ນາງ ນ້ອຍ", role: body.my_role, status: "REQUESTED",
        created_at: "2026-10-28T12:00:00Z", decided_at: null, asset_id: null }];
      return json(201, state.requests[0]);
    }
    if (route === "POST /asset-claims/q1/withdraw") { state.requests = state.requests.map((q) => ({ ...q, status: "ENDED" })); return json(204, null); }
    return json(500, { detail: `unexpected ${route}` });
  }) as unknown as typeof fetch;
});

// --- portfolio --------------------------------------------------------------------

test("portfolio lists my assets with my role and status, and leads to detail and registration", async () => {
  await render(<AssetsScreen />);
  const item = await screen.findByTestId("asset-PT-000001");
  expect(item).toHaveTextContent(new RegExp(LTD));
  expect(item).toHaveTextContent(/900 m²/);
  expect(within(item).getByTestId("my-relationship")).toHaveTextContent(part(`${lo("arole_OWNER")}: ${lo("claim_CLAIMED")}`));
  await fireEvent.press(item);
  expect(mockRouter.push).toHaveBeenCalledWith(`/assets/${ASSET}`);
  await fireEvent.press(screen.getByTestId("register-asset"));
  expect(screen.queryByTestId("my-requests")).toBeNull();                                  // link requests retired (WP-0126)
  expect(mockRouter.push.mock.calls.map((c) => c[0])).toEqual([`/assets/${ASSET}`, "/assets/new"]);
});

// --- detail -----------------------------------------------------------------------

test("detail shows the deed, parties and that nobody checked it; an unreviewed deed can be corrected", async () => {
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("deed-ltd")).toHaveTextContent(LTD);
  expect(screen.getByTestId("deed-parties")).toHaveTextContent(/ທ້າວ ສົມໃຈ \(50%\)/);
  expect(screen.getByTestId("verification-none")).toHaveTextContent(part(lo("verificationNone")));   // WP-0131: one line, not nine
  expect(screen.queryByTestId("vs-TITLEHOLDER")).toBeNull();
  await fireEvent.press(screen.getByTestId("edit-deed"));
  expect(screen.getByTestId("deed-ltd_number")).toHaveDisplayValue(LTD);                // loaded from the stored deed
  await fireEvent.changeText(screen.getByTestId("deed-barcode"), "LA-2");
  await fireEvent.press(screen.getByTestId("save-deed"));
  expect(await screen.findByTestId("asset-message")).toHaveTextContent(part(lo("saved")));
  const put = calls.find((c) => c.method === "PUT")!;
  expect(put.body).toMatchObject({ ltd_number: LTD, barcode: "LA-2", issue_date: null, deed_area_sqm: "900.0000",
    others: [{ role: "CO_OWNER", name_lo: "ທ້າວ ສົມໃຈ", share_pct: "50.0000" }] });
});

test("a deed with any reviewed section is locked on the phone", async () => {
  state.verified = ["TITLEHOLDER"];
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("vs-TITLEHOLDER")).toHaveTextContent(part(lo("vs_VERIFIED")));
  expect(screen.queryByTestId("edit-deed")).toBeNull();
});

test("documents open through a signed URL; rejected files cannot be opened; upload points to the web", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  state.docs = [
    { id: "d1", document_type: "LAND_TITLE_DEED", media_type: "image/png", size_bytes: 1, sha256: "x", original_filename: "deed.png",
      uploaded_at: "2026-10-28T12:00:00Z", scan_status: "CLEAN", uploaded_by_me: true },
    { id: "d2", document_type: "OTHER", media_type: "application/pdf", size_bytes: 1, sha256: "y", original_filename: "bad.pdf",
      uploaded_at: "2026-10-28T12:00:00Z", scan_status: "INFECTED", uploaded_by_me: true },
  ];
  await render(<AssetScreen id={ASSET} />);
  const deedDocs = await screen.findByTestId("deed-docs");
  await waitFor(() => expect(within(deedDocs).getByTestId("doc-deed.png")).toBeOnTheScreen());
  expect(within(within(deedDocs).getByTestId("doc-bad.pdf")).getByTestId("scan-status")).toHaveTextContent(part(lo("scan_INFECTED")));
  expect(within(deedDocs).queryByTestId("open-bad.pdf")).toBeNull();
  await fireEvent.press(within(deedDocs).getByTestId("open-deed.png"));
  await waitFor(() => expect(open).toHaveBeenCalledWith("https://s3.test/signed"));
  expect(calls.filter((c) => c.path.startsWith("/documents?")).map((c) => c.path))
    .toEqual(["/documents?subject_type=TITLE&subject_id=t1", "/documents?subject_type=ASSET&subject_id=" + ASSET]);
  expect(within(deedDocs).getByTestId("deed-docs-privacy")).toHaveTextContent(part(lo("photoPrivacy")));   // capture: documents.test
});

// --- archived assets (WP-0075) ------------------------------------------------------

test("an archived asset is read-only: banner, no deed edit, no upload, no new valuation", async () => {
  state.archived = true;
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("asset-lifecycle")).toHaveTextContent(part(lo("assetArchivedHint")));
  expect(await screen.findByTestId("deed-ltd")).toHaveTextContent(LTD);          // still readable
  await waitFor(() => expect(screen.getByTestId("valuation-panel")).toBeOnTheScreen());
  expect(screen.queryByTestId("request-valuation")).toBeNull();
  expect(screen.queryByTestId("edit-deed")).toBeNull();
  expect(screen.queryByTestId("deed-docs-camera")).toBeNull();
  expect(screen.queryByTestId("asset-docs-camera")).toBeNull();
  expect(screen.queryByTestId("archive-asset")).toBeNull();
});

test("an owner archives with a reason and the record version, then restores the same way", async () => {
  await render(<AssetScreen id={ASSET} />);
  await fireEvent.press(await screen.findByTestId("archive-asset"));
  expect(screen.getByTestId("confirm-lifecycle")).toBeDisabled();                // a reason is required
  await fireEvent.changeText(screen.getByTestId("lifecycle-reason"), "Sold");
  await fireEvent.press(screen.getByTestId("confirm-lifecycle"));
  expect(await screen.findByTestId("lifecycle-hint")).toHaveTextContent(part(lo("assetArchivedHint")));
  expect(calls.find((c) => c.path === `/assets/${ASSET}/archive`)).toMatchObject({ method: "POST", body: { reason: "Sold" }, ifMatch: '"3"' });
  expect(screen.queryByTestId("edit-deed")).toBeNull();
  await fireEvent.press(screen.getByTestId("restore-asset"));
  await fireEvent.changeText(screen.getByTestId("lifecycle-reason"), "Bought back");
  await fireEvent.press(screen.getByTestId("confirm-lifecycle"));
  expect(await screen.findByTestId("edit-deed")).toBeOnTheScreen();
  expect(calls.find((c) => c.path === `/assets/${ASSET}/restore`)).toMatchObject({ body: { reason: "Bought back" }, ifMatch: '"3"' });
});

test("a party that is not an owner can neither archive nor restore", async () => {
  state.role = "PROPERTY_MANAGER";
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("deed-ltd")).toBeOnTheScreen();
  expect(screen.queryByTestId("archive-asset")).toBeNull();
  state.archived = true;
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("asset-lifecycle")).toBeOnTheScreen();
  expect(screen.queryByTestId("restore-asset")).toBeNull();
});

test("the portfolio lists archived assets on request, labelled Archived", async () => {
  await render(<AssetsScreen />);
  await screen.findByTestId("asset-PT-000001");
  await fireEvent.press(screen.getByTestId("toggle-archived"));
  const item = await screen.findByTestId("asset-PT-000001");
  await waitFor(() => expect(calls.map((c) => c.path)).toContain("/assets?status=ARCHIVED"));
  await waitFor(() => expect(screen.getByTestId("asset-PT-000001")).toHaveTextContent(part(lo("archivedLabel"))));
  expect(screen.getByTestId("toggle-archived")).toHaveTextContent(part(lo("showCurrentAssets")));
  void item;
});

test("a party corrects the place with the record version; a reviewed place is locked (WP-0142)", async () => {
  await render(<AssetScreen id={ASSET} />);
  await fireEvent.press(await screen.findByTestId("edit-location"));
  await fireEvent.press(await screen.findByTestId("fake-confirm"));
  expect(await screen.findByTestId("asset-message")).toBeOnTheScreen();
  const put = calls.find((c) => c.method === "PUT" && c.path === `/assets/${ASSET}/location`)!;
  expect(put.body).toEqual({ province_id: "pv", district_id: "ds", village_id: null, village_missing_reason: "NO_VILLAGE_DATA",
    point: null, point_source: null });
  expect(put.ifMatch).toBe('"3"');
  expect(screen.getByText(/ບ້ານ ໃໝ່/)).toBeOnTheScreen();

  state.verified = ["LOCATION"];
  await screen.unmount();
  await render(<AssetScreen id={ASSET} />);
  await screen.findByTestId("asset-name");
  expect(screen.queryByTestId("edit-location")).toBeNull();
});

test("an asset that is not mine looks the same as a missing one", async () => {
  await render(<AssetScreen id="someone-elses" />);
  expect(await screen.findByTestId("asset-not-found")).toBeOnTheScreen();
});

// --- registration -----------------------------------------------------------------

test("a failed profile load is not 'no profile': registration offers a retry that recovers (WP-0142)", async () => {
  state.profileDown = 1;
  await render(<NewAssetScreen />);
  await screen.findByTestId("holders-load-error");
  expect(screen.queryByTestId("asset-error")).toBeNull();                 // never "create your profile first"
  await fireEvent.press(screen.getByTestId("holders-load-error-retry"));
  await waitFor(() => expect(screen.getByTestId("to-where")).toBeEnabled());
  expect(screen.queryByTestId("holders-load-error")).toBeNull();
});

async function toDeedStep() {
  await render(<NewAssetScreen />);
  await waitFor(() => expect(screen.getByTestId("to-where")).toBeEnabled());
  await fireEvent.press(screen.getByTestId("my-role-CO_OWNER"));
  // WP-0142: where the property was found, as on the web; a bad link blocks the next step.
  await fireEvent.changeText(screen.getByTestId("source-url"), "not a link");
  expect(screen.getByTestId("to-where")).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("source-url"), "https://www.facebook.com/post/1");
  await fireEvent.press(screen.getByTestId("to-where"));
  await fireEvent.press(await screen.findByTestId("fake-confirm"));
  expect(await screen.findByTestId("location-label")).toHaveTextContent("Khong, Champasak");
}

test("registration: who → where → deed; submit stays locked until the deed's required fields are valid", async () => {
  await toDeedStep();
  const submit = screen.getByTestId("submit-asset");
  expect(submit).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("deed-ltd_number"), "123456 16 001 002");     // 14 digits
  await fireEvent.changeText(screen.getByTestId("p0-name"), "ນາງ ນ້ອຍ");
  await fireEvent.changeText(screen.getByTestId("deed-deed_area_sqm"), "900");
  expect(submit).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("deed-ltd_number"), LTD);
  await fireEvent.press(screen.getByTestId("add-person"));                                     // spouse by default: no share field
  expect(screen.queryByTestId("p1-share")).toBeNull();
  await fireEvent.changeText(screen.getByTestId("p1-name"), "ທ້າວ ສົມໃຈ");
  await fireEvent.press(submit);
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/assets/new-1"));
  const post = calls.find((c) => c.method === "POST" && c.path === "/assets")!;
  expect(post.body).toMatchObject({ holder_party_id: "p1", my_role: "CO_OWNER", asset_type: "LAND", nickname: null,
    source_url: "https://www.facebook.com/post/1", source_note: null,
    location: { province_id: "pv", district_id: "ds", village_id: null, village_missing_reason: "NO_VILLAGE_DATA" },
    title: { ltd_number: LTD, deed_area_sqm: "900", barcode: null,
      titleholder: { name_lo: "ນາງ ນ້ອຍ", share_pct: null, is_registrant: true },
      others: [{ role: "SPOUSE", name_lo: "ທ້າວ ສົມໃຈ", share_pct: null, is_registrant: false }] } });
});

test("registration: a company is offered on a claimed mandate, no admin review needed (WP-0126)", async () => {
  await render(<NewAssetScreen />);
  await waitFor(() => expect(screen.getByTestId("holder-p1")).toBeOnTheScreen());
  expect(screen.getByTestId("holder-org1")).toBeOnTheScreen();
});

test("registration: without a profile the user is told to create one first", async () => {
  state.profile = false;
  await render(<NewAssetScreen />);
  expect(await screen.findByTestId("asset-error")).toHaveTextContent(part(lo("errNeedProfile")));
  expect(screen.getByTestId("to-where")).toBeDisabled();
});

test("registration: a deed already on BizProp+ is refused, with no link request offered (WP-0126)", async () => {
  state.taken = true;
  await toDeedStep();
  await fireEvent.changeText(screen.getByTestId("deed-ltd_number"), LTD);
  await fireEvent.changeText(screen.getByTestId("p0-name"), "ນາງ ນ້ອຍ");
  await fireEvent.changeText(screen.getByTestId("deed-deed_area_sqm"), "900");
  await fireEvent.press(screen.getByTestId("submit-asset"));
  expect(await screen.findByTestId("asset-error")).toHaveTextContent(part(lo("errTitleTaken")));
  expect(screen.queryByTestId("request-link")).toBeNull();
  expect(calls.find((c) => c.path === "/asset-claims")).toBeUndefined();
});

// --- requests ---------------------------------------------------------------------

test("requests: send, see only my own request, attach evidence on the web, withdraw", async () => {
  await render(<AssetRequestsScreen />);
  expect(await screen.findByTestId("no-requests")).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByTestId("req-holder-p1")).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByTestId("req-ltd"), "123456-16-001-002");
  expect(screen.getByTestId("send-request")).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("req-ltd"), LTD);
  await fireEvent.press(screen.getByTestId("req-role-SPOUSE"));
  await fireEvent.press(screen.getByTestId("send-request"));
  const item = await screen.findByTestId("request-123456160010021");
  expect(within(item).getByTestId("request-status")).toHaveTextContent(part(lo("req_REQUESTED")));
  expect(item).toHaveTextContent(part(`ນາງ ນ້ອຍ — ${lo("arole_SPOUSE")}`));
  expect(within(item).queryByTestId("open-asset")).toBeNull();                               // nothing about the asset yet
  expect(within(item).getByTestId("req-docs-123456160010021")).toBeOnTheScreen();
  await fireEvent.press(within(item).getByTestId("withdraw"));
  await waitFor(() => expect(within(screen.getByTestId("request-123456160010021")).getByTestId("request-status"))
    .toHaveTextContent(part(lo("req_ENDED"))));
});

test("requests: an unknown number is explained; a linked request opens the asset", async () => {
  state.requests = [{ id: "q9", ltd_display: LTD, party_name_lo: "ນາງ ນ້ອຍ", role: "CO_OWNER", status: "VERIFIED",
    created_at: "2026-10-28T12:00:00Z", decided_at: "2026-10-28T13:00:00Z", asset_id: ASSET }];
  await render(<AssetRequestsScreen />);
  await fireEvent.press(await screen.findByTestId("open-asset"));
  expect(mockRouter.push).toHaveBeenCalledWith(`/assets/${ASSET}`);
  await waitFor(() => expect(screen.getByTestId("req-holder-p1")).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByTestId("req-ltd"), "000099 16 001 0021");
  await fireEvent.press(screen.getByTestId("send-request"));
  expect(await screen.findByTestId("request-message")).toHaveTextContent(part(lo("errNoSuchTitle")));
});
