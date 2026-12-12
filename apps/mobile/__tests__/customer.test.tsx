/**
 * Profile, company and invitation screens (S-E2-06) through the real shared client and i18n.
 * Mocked: the session (useAuth → signed in with a token), expo-router, the native picker,
 * and the API — an in-memory fake with the contract's JSON shapes and status codes.
 */
import { t } from "@proptech/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";

import { AcceptInvitationScreen } from "../src/company/AcceptInvitationScreen";
import { OrganizationScreen } from "../src/company/OrganizationScreen";
import { OrganizationsScreen } from "../src/company/OrganizationsScreen";
import { ProfileScreen } from "../src/profile/ProfileScreen";

jest.mock("../src/auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signedIn", getAccessToken: mockGetToken }),
}));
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

// The map step is covered by LocationPickerScreen.test; here it only hands back a confirmed location (WP-0072).
jest.mock("../src/LocationPickerScreen", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return { LocationPickerScreen: ({ onConfirm }: { onConfirm: (l: unknown, label: string) => void }) => (
    <Pressable testID="fake-confirm" onPress={() => onConfirm({ province_id: "pv", district_id: "ds", village_id: null,
      village_missing_reason: "NO_VILLAGE_DATA", point: null, point_source: null }, "Khong, Champasak")}><Text>map</Text></Pressable>
  ) };
});

const ORG = "11111111-1111-1111-1111-111111111111";
const CODE = "AB12-CD34-EF56";
type Call = { method: string; path: string; body: unknown; auth: string | null };
let calls: Call[];
let state: {
  consents: { document: string; version: string; accepted: boolean }[];
  profile: Record<string, unknown> | null;
  mandate: string;
  invites: Record<string, unknown>[];
  member: boolean;
  assets?: Record<string, unknown>[];
  orgPatch?: Record<string, unknown>;
  address: Record<string, unknown> | null;
};

const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const org = () => ({ id: ORG, legal_name_lo: "ບໍລິສັດ ທົດສອບ ຈຳກັດ", legal_name_en: "Test Co.", enterprise_form: "LIMITED_COMPANY",
  registration_number: "0123-456789", registration_date: null, tax_id: "123456789012", status: "ACTIVE",
  verification_level: "BASIC", registered_address: null, my_mandate: { id: "m1", role: "OWNER", status: state.mandate } });

beforeEach(() => {
  calls = [];
  jest.clearAllMocks();
  state = {
    consents: [{ document: "TERMS", version: "DRAFT-2026-10-28", accepted: false },
      { document: "PRIVACY", version: "DRAFT-2026-10-28", accepted: false }],
    profile: null, mandate: "VERIFIED", invites: [], member: true, address: null,
  };
  globalThis.fetch = jest.fn(async (req: Request) => {
    const path = new URL(req.url).pathname.replace("/api/v1", "");
    const text = await req.text();
    const body = text ? JSON.parse(text) : null;
    calls.push({ method: req.method, path, body, auth: req.headers.get("Authorization") });
    const route = `${req.method} ${path}`;
    if (route === "GET /me") return json(200, { account_id: "a", status: "ACTIVE", preferred_language: "lo", roles: [], contact_verified: true });
    if (route === "GET /consents") return json(200, state.consents);
    if (route === "POST /consents") {
      state.consents = state.consents.map((c) => (c.document === body.document ? { ...c, accepted: true } : c));
      return json(204, null);
    }
    if (route === "GET /profile") return state.profile ? json(200, state.profile) : json(404, { detail: "no profile yet" });
    if (route === "PUT /profile") {
      if (state.consents.some((c) => !c.accepted)) return json(428, { detail: { code: "CONSENT_REQUIRED" } });
      state.profile = { party_id: "p", verification_level: "BASIC", ...body };
      return json(200, state.profile);
    }
    if (route === "GET /profile/address") return state.address ? json(200, state.address) : json(404, { detail: "no address" });
    if (route === "PUT /profile/address") {
      if (!state.profile) return json(409, { detail: "create your profile first" });
      state.address = { purpose: "RESIDENTIAL", province: { id: body.province_id, name_lo: "ຈຳປາສັກ", name_en: null },
        district: { id: body.district_id, name_lo: "ໂຂງ", name_en: null }, village: null,
        village_missing_reason: body.village_missing_reason, address_line: body.address_line, point: null, location_source: "UNKNOWN" };
      return json(204, null);
    }
    if (route === "GET /assets") return json(200, state.assets ?? []);
    if (route === "GET /organizations") return json(200, []);
    if (route === "POST /organizations") {
      if (body.registration_number === "DUP-1") return json(409, { detail: { code: "DUPLICATE_REGISTRATION" } });
      return json(201, { ...org(), my_mandate: { id: "m1", role: body.my_role, status: "CLAIMED" } });
    }
    if (!state.member && path.startsWith(`/organizations/${ORG}`)) return json(404, { detail: "not found" });
    if (route === `GET /organizations/${ORG}`) return json(200, { ...org(), ...state.orgPatch });
    if (route === `PATCH /organizations/${ORG}`) { state.orgPatch = { ...state.orgPatch, ...body }; return json(200, { ...org(), ...state.orgPatch }); }
    if (route === `PUT /organizations/${ORG}/registered-address`) return json(204, null);
    if (route === `GET /organizations/${ORG}/representatives`)
      return json(200, [{ mandate_id: "m1", name_lo: "ນາງ ນ້ອຍ", name_en: null, role: "OWNER", status: state.mandate, is_me: true }]);
    if (route === `GET /organizations/${ORG}/invitations`) return json(200, state.invites);
    if (route === `POST /organizations/${ORG}/invitations`) {
      state.invites = [{ id: "i1", role: body.role, status: "PENDING", code_hint: CODE.slice(-4), expires_at: "2026-10-29T12:00:00Z",
        created_at: "2026-10-28T12:00:00Z", invited_by_name_lo: "ນາງ ນ້ອຍ", expired: false }];
      return json(201, { id: "i1", code: CODE, role: body.role, expires_at: "2026-10-29T12:00:00Z" });
    }
    if (route === `POST /organizations/${ORG}/invitations/i1/revoke`) {
      state.invites = state.invites.map((i) => ({ ...i, status: "REVOKED" }));
      return json(204, null);
    }
    if (route === "POST /invitations/accept") {
      const norm = String(body.code).toUpperCase().replace(/[^0-9A-Z]/g, "");
      if (norm !== CODE.replace(/-/g, "")) return json(404, { code: "INVALID_INVITATION", detail: "x" });
      return json(200, { ...org(), my_mandate: { id: "m2", role: "DIRECTOR", status: "CLAIMED" } });
    }
    return json(500, { detail: `unexpected ${route}` });
  }) as unknown as typeof fetch;
});

// --- profile ---------------------------------------------------------------------

test("profile: consents first, then only editable fields are saved, with the bearer token", async () => {
  await render(<ProfileScreen />);
  const save = await screen.findByTestId("save");
  expect(save).toBeDisabled();                                       // consents not yet accepted
  expect(screen.getByTestId("name_lo")).toBeDisabled();             // fields locked until both consents
  await fireEvent.press(await screen.findByTestId("consent-TERMS"));
  await fireEvent.press(screen.getByTestId("consent-PRIVACY"));
  await waitFor(() => expect(screen.getByTestId("consent-PRIVACY")).toBeChecked());
  await fireEvent.changeText(screen.getByTestId("name_lo"), "  ນາງ ນ້ອຍ ທົດສອບ ");
  await fireEvent.changeText(screen.getByTestId("phone"), "020 5555 1234");
  await fireEvent.press(screen.getByTestId("save"));
  expect(await screen.findByTestId("profile-message")).toHaveTextContent("ບັນທຶກແລ້ວ");
  const put = calls.find((c) => c.method === "PUT")!;
  expect(put.body).toEqual({ name_lo: "ນາງ ນ້ອຍ ທົດສອບ", name_en: null, phone: "020 5555 1234", occupation: null });
  expect(put.auth).toBe("Bearer tok-1");
  expect(calls.filter((c) => c.method === "POST" && c.path === "/consents").map((c) => c.body))
    .toEqual([{ document: "TERMS", version: "DRAFT-2026-10-28" }, { document: "PRIVACY", version: "DRAFT-2026-10-28" }]);
});

test("profile: an existing profile is loaded into the form", async () => {
  state.consents = state.consents.map((c) => ({ ...c, accepted: true }));
  state.profile = { party_id: "p", verification_level: "BASIC", name_lo: "ທ້າວ ສົມໃຈ", name_en: "Somchai", phone: null, occupation: "ຄູ" };
  await render(<ProfileScreen />);
  await waitFor(() => expect(screen.getByTestId("name_lo")).toHaveDisplayValue("ທ້າວ ສົມໃຈ"));
  expect(screen.getByTestId("occupation")).toHaveDisplayValue("ຄູ");
  expect(screen.getByTestId("save")).toBeEnabled();
});

test("home address: hidden behind a saved profile, then set through the location picker (WP-0072)", async () => {
  await render(<ProfileScreen />);
  expect(await screen.findByTestId("home-address-needs-profile")).toBeTruthy();   // no profile yet: no address form
  expect(screen.queryByTestId("home-address-set")).toBeNull();
  expect(calls.some((c) => c.path === "/profile/address")).toBe(false);          // not even asked for

  state.consents = state.consents.map((c) => ({ ...c, accepted: true }));
  state.profile = { party_id: "p", verification_level: "BASIC", name_lo: "ນາງ ນ້ອຍ", name_en: null, phone: null, occupation: null };
  await screen.unmount();
  await render(<ProfileScreen />);
  expect(await screen.findByTestId("home-address")).toHaveTextContent("ຍັງບໍ່ມີທີ່ຢູ່");
  await fireEvent.changeText(screen.getByTestId("home-address-line"), " ເຮືອນເລກທີ 12 ");
  await fireEvent.press(screen.getByTestId("home-address-set"));
  await fireEvent.press(await screen.findByTestId("fake-confirm"));
  expect(await screen.findByTestId("home-address")).toHaveTextContent("ເຮືອນເລກທີ 12, ໂຂງ, ຈຳປາສັກ");
  expect(screen.getByTestId("profile-message")).toHaveTextContent("ບັນທຶກແລ້ວ");
  expect(calls.find((c) => c.method === "PUT" && c.path === "/profile/address")!.body).toEqual({
    province_id: "pv", district_id: "ds", village_id: null, village_missing_reason: "NO_VILLAGE_DATA",
    address_line: "ເຮືອນເລກທີ 12", point: null, point_source: null });
});

// --- companies -------------------------------------------------------------------

test("companies: register with form and role, then open the new company", async () => {
  await render(<OrganizationsScreen />);
  expect(await screen.findByTestId("no-orgs")).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByTestId("legal_name_lo"), "ບໍລິສັດ ທົດສອບ ຈຳກັດ");
  await fireEvent.changeText(screen.getByTestId("registration_number"), "0123-456789");
  await fireEvent(screen.getByTestId("enterprise_form"), "onValueChange", "SOLE_LIMITED_COMPANY");
  await fireEvent.press(screen.getByTestId("my_role-DIRECTOR"));
  await fireEvent.press(screen.getByTestId("register"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith(`/organizations/${ORG}`));
  expect(calls.find((c) => c.method === "POST")!.body).toEqual({ legal_name_lo: "ບໍລິສັດ ທົດສອບ ຈຳກັດ", legal_name_en: null,
    enterprise_form: "SOLE_LIMITED_COMPANY", registration_number: "0123-456789", tax_id: null, my_role: "DIRECTOR" });
});

test("companies: a duplicate registration number is explained in Lao", async () => {
  await render(<OrganizationsScreen />);
  await fireEvent.changeText(await screen.findByTestId("legal_name_lo"), "ບໍລິສັດ ຊ້ຳ");
  await fireEvent.changeText(screen.getByTestId("registration_number"), "DUP-1");
  await fireEvent.press(screen.getByTestId("register"));
  expect(await screen.findByTestId("org-error")).toHaveTextContent(/ເລກທີທະບຽນນີ້ໄດ້ລົງທະບຽນແລ້ວ/);
  expect(mockRouter.push).not.toHaveBeenCalled();
});

test("companies: the have-a-code link opens the accept screen", async () => {
  await render(<OrganizationsScreen />);
  await fireEvent.press(await screen.findByTestId("have-code"));
  expect(mockRouter.push).toHaveBeenCalledWith("/invitations/accept");
});

// --- company detail + invitations --------------------------------------------------

test("a claimed representative sees the company and can invite, no admin review needed (WP-0126)", async () => {
  state.mandate = "CLAIMED";
  await render(<OrganizationScreen id={ORG} />);
  expect(await screen.findByTestId("org-name")).toHaveTextContent("ບໍລິສັດ ທົດສອບ ຈຳກັດ");
  expect(screen.getByTestId("org-tin")).toHaveTextContent("123456789012");
  expect(screen.queryByTestId("invite-locked")).toBeNull();
  expect(screen.getByTestId("create-invitation")).toBeOnTheScreen();
});

test("a verified representative creates, shares and cancels a one-time code", async () => {
  const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
  await render(<OrganizationScreen id={ORG} />);
  await fireEvent.press(await screen.findByTestId("inv-role-DIRECTOR"));
  await fireEvent.press(screen.getByTestId("inv-expiry-24"));
  await fireEvent.press(screen.getByTestId("create-invitation"));
  expect(await screen.findByTestId("invite-code")).toHaveTextContent(CODE);
  expect(calls.find((c) => c.method === "POST")!.body).toEqual({ role: "DIRECTOR", expires_in_hours: 24 });
  await fireEvent.press(screen.getByTestId("share-code"));
  expect(share).toHaveBeenCalledWith({ message: CODE });
  expect(await screen.findByTestId(`invite-${CODE.slice(-4)}`)).toHaveTextContent(/ເປີດຢູ່/);

  await fireEvent.press(screen.getByTestId(`revoke-${CODE.slice(-4)}`));
  await waitFor(() => expect(screen.getByTestId(`invite-${CODE.slice(-4)}`)).toHaveTextContent(/ຍົກເລີກແລ້ວ/));
  expect(screen.queryByTestId("invite-code")).toBeNull();            // the shown code is cleared too
  expect(screen.queryByTestId(`revoke-${CODE.slice(-4)}`)).toBeNull();
});

test("a self-declared company shows next steps and the properties it holds (WP-0142)", async () => {
  const place = { id: "d", name_lo: "ໂຂງ", name_en: null };
  const asset = (code: string, partyId: string) => ({ id: `a-${code}`, asset_code: code, asset_type: "LAND", nickname: null,
    my_relationships: [{ id: "r", party_id: partyId, party_name_lo: "x", role: "OWNER", status: "CLAIMED" }],
    province: place, district: place, village: null });
  state.assets = [asset("PT-CO", ORG), asset("PT-MINE", "p")];
  await render(<OrganizationScreen id={ORG} />);
  expect(await screen.findByTestId("org-next")).toHaveTextContent(new RegExp(t("lo", "orgNextSteps")));
  expect(await screen.findByTestId("org-asset-PT-CO")).toBeOnTheScreen();
  expect(screen.queryByTestId("org-asset-PT-MINE")).toBeNull();           // held by me, not by the company
  expect(screen.getByTestId("add-company-asset")).toBeOnTheScreen();
});

test("a representative edits the company and sets its registered address, sending only what changed (WP-0142)", async () => {
  await render(<OrganizationScreen id={ORG} />);
  await fireEvent.press(await screen.findByTestId("org-edit"));
  await fireEvent.changeText(screen.getByTestId("edit_tin"), "999888777666");
  await fireEvent.press(screen.getByTestId("edit-save"));
  await waitFor(() => expect(screen.getByTestId("org-tin")).toHaveTextContent("999888777666"));
  expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ tax_id: "999888777666" });
  expect(screen.getByTestId("org-message")).toHaveTextContent(t("lo", "saved"));

  await fireEvent.changeText(screen.getByTestId("org-address-line"), "ຕຶກ 3");
  await fireEvent.press(screen.getByTestId("org-address-set"));
  await fireEvent.press(await screen.findByTestId("fake-confirm"));
  await waitFor(() => expect(calls.find((c) => c.method === "PUT")!.body).toEqual({ province_id: "pv", district_id: "ds",
    village_id: null, village_missing_reason: "NO_VILLAGE_DATA", address_line: "ຕຶກ 3", point: null, point_source: null }));
});

test("a non-member gets the same not-found screen as a missing company", async () => {
  state.member = false;
  await render(<OrganizationScreen id={ORG} />);
  expect(await screen.findByTestId("org-not-found")).toHaveTextContent(t("lo", "notFoundHere"));
  expect(screen.queryByTestId("org-name")).toBeNull();
});

// --- accept ----------------------------------------------------------------------

test("accept: a wrong code is refused, a forgiving-format code joins the company", async () => {
  await render(<AcceptInvitationScreen />);
  const button = screen.getByTestId("accept-invitation");
  await fireEvent.changeText(screen.getByTestId("invitation-code"), "AB12");
  expect(button).toBeDisabled();                                     // fewer than 12 characters
  await fireEvent.changeText(screen.getByTestId("invitation-code"), "ZZZZ-ZZZZ-ZZZZ");
  await fireEvent.press(button);
  expect(await screen.findByTestId("accept-error")).toHaveTextContent(/ລະຫັດນີ້ບໍ່ຖືກຕ້ອງ/);
  await fireEvent.changeText(screen.getByTestId("invitation-code"), "ab12 cd34 ef56");
  await fireEvent.press(button);
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith(`/organizations/${ORG}`));
});
