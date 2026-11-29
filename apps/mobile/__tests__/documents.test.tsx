/**
 * Mobile deed capture (WP-0024): take or choose a photo, or choose a PDF/image file, and upload it
 * to the deed, the site or a link request. Real shared client and i18n; mocked: session, the
 * native camera / photo library / file picker / image re-encoder / file system, and the API.
 */
import { t } from "@proptech/i18n";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { DocumentsList } from "../src/property/DocumentsList";

jest.mock("../src/auth/AuthProvider", () => ({ useAuth: () => ({ status: "signedIn", getAccessToken: mockGetToken }) }));
const mockGetToken = async () => "tok-1";

// --- native doubles ---------------------------------------------------------------
const CACHE = "file:///data/app/cache/";
const mockFs: { files: Map<string, Uint8Array>; deleted: string[]; failRead: boolean } = { files: new Map(), deleted: [], failRead: false };
jest.mock("expo-file-system", () => ({
  Paths: { cache: { uri: "file:///data/app/cache/" } },
  File: class {
    uri: string;
    constructor(uri: string) { this.uri = uri; }
    get exists() { return mockFs.files.has(this.uri); }
    async bytes() { const b = mockFs.files.get(this.uri); if (!b || mockFs.failRead) throw new Error("unreadable"); return b; }
    delete() { mockFs.files.delete(this.uri); mockFs.deleted.push(this.uri); }
  },
}));
const mockPicker = { permission: true, result: null as unknown, options: [] as unknown[] };
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: mockPicker.permission })),
  launchCameraAsync: jest.fn(async (o: unknown) => { mockPicker.options.push(o); return mockPicker.result; }),
  launchImageLibraryAsync: jest.fn(async (o: unknown) => { mockPicker.options.push(o); return mockPicker.result; }),
}));
const mockManip = { resizes: [] as unknown[], saves: [] as unknown[] };
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg", PNG: "png" },
  ImageManipulator: { manipulate: (uri: string) => {
    const ctx = {
      resize: (s: unknown) => { mockManip.resizes.push(s); return ctx; },
      renderAsync: async () => ({ saveAsync: async (o: unknown) => {
        mockManip.saves.push({ from: uri, ...(o as object) });
        const out = "file:///data/app/cache/ImageManipulator/out.jpg";
        mockFs.files.set(out, new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 1, 2, 3]));   // re-encoded: no EXIF segment
        return { uri: out, width: 1, height: 1 };
      } }),
    };
    return ctx;
  } },
}));
const mockDocPicker = { result: null as unknown };
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn(async () => mockDocPicker.result) }));

const lo = (k: Parameters<typeof t>[1]) => t("lo", k);
const part = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
type Upload = { query: Record<string, string>; type: string | null; bytes: number[] };
let uploads: Upload[];
let docs: Record<string, unknown>[];
let uploadStatus: number;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const photoResult = (uri: string, width: number, height: number) => ({ canceled: false, assets: [{ uri, width, height, fileName: "IMG_20261028_Noy_home.jpg" }] });

beforeEach(() => {
  jest.clearAllMocks();
  uploads = []; docs = []; uploadStatus = 201;
  mockFs.files = new Map(); mockFs.deleted = []; mockFs.failRead = false;
  mockPicker.permission = true; mockPicker.options = []; mockManip.resizes = []; mockManip.saves = [];
  const shot = `${CACHE}ImagePicker/shot.jpg`;
  mockFs.files.set(shot, new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 9, 9]));          // camera original, EXIF and all
  mockPicker.result = photoResult(shot, 4032, 3024);
  globalThis.fetch = jest.fn(async (req: Request) => {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname.replace("/api/v1", "")}`;
    if (route === "GET /me") return json(200, { account_id: "a", status: "ACTIVE", preferred_language: "lo", roles: [], contact_verified: true });
    if (route === "GET /documents") return json(200, docs);
    if (route === "POST /documents") {
      uploads.push({ query: Object.fromEntries(url.searchParams), type: req.headers.get("Content-Type"),
        bytes: [...new Uint8Array(await req.arrayBuffer())] });
      if (uploadStatus !== 201) return json(uploadStatus, { detail: { code: "UNSUPPORTED_TYPE", detail: "no" } });
      const name = url.searchParams.get("filename")!;
      docs = [{ id: "d1", document_type: url.searchParams.get("document_type"), media_type: "image/jpeg", size_bytes: 7,
        sha256: "x", original_filename: name, uploaded_at: "2026-10-28T12:00:00Z", scan_status: "CLEAN", uploaded_by_me: true }];
      return json(201, docs[0]);
    }
    return json(500, { detail: `unexpected ${route}` });
  }) as unknown as typeof fetch;
});

const deed = () => render(<DocumentsList subjectType="TITLE" subjectId="t1" lang="lo" testID="deed-docs" title="deedDocuments"
  hint="deedDocumentsHint" types={["LAND_TITLE_DEED", "OTHER"]} />);

test("a camera photo is re-encoded without metadata, capped at 2400 px, uploaded to the deed, and no copy is left behind", async () => {
  await deed();
  expect(await screen.findByTestId("deed-docs-privacy")).toHaveTextContent(part(lo("photoPrivacy")));
  await fireEvent.press(screen.getByTestId("deed-docs-camera"));
  expect(await screen.findByTestId("deed-docs-message")).toHaveTextContent(part(lo("uploaded")));
  expect(mockPicker.options[0]).toMatchObject({ exif: false, mediaTypes: ["images"] });
  expect(mockManip.resizes).toEqual([{ width: 2400 }]);                                // landscape: long edge is width
  expect(mockManip.saves[0]).toMatchObject({ format: "jpeg" });
  const up = uploads[0]!;
  expect(up.query).toMatchObject({ subject_type: "TITLE", subject_id: "t1", document_type: "LAND_TITLE_DEED" });
  expect(up.query.filename).toMatch(/^photo-\d{14}\.jpg$/);                         // never the device file name
  expect(up.type).toBe("application/octet-stream");
  expect(up.bytes).toEqual([0xff, 0xd8, 0xff, 0xdb, 1, 2, 3]);                        // the re-encoded bytes, not the original
  expect(mockFs.files.size).toBe(0);                                                 // camera original and re-encode both gone
  expect(within(screen.getByTestId(`doc-${up.query.filename}`)).getByTestId("scan-status")).toHaveTextContent(part(lo("scan_CLEAN")));
});

test("portrait photos are capped on height; small photos are not enlarged", async () => {
  mockPicker.result = photoResult(`${CACHE}ImagePicker/shot.jpg`, 3024, 4032);
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-library"));
  await screen.findByTestId("deed-docs-message");
  mockFs.files.set(`${CACHE}ImagePicker/small.jpg`, new Uint8Array([0xff, 0xd8, 0xff]));
  mockPicker.result = photoResult(`${CACHE}ImagePicker/small.jpg`, 1600, 1200);
  await fireEvent.press(screen.getByTestId("deed-docs-library"));
  await waitFor(() => expect(uploads).toHaveLength(2));
  expect(mockManip.resizes).toEqual([{ height: 2400 }]);
});

test("refused camera permission says so and uploads nothing", async () => {
  mockPicker.permission = false;
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-camera"));
  expect(await screen.findByTestId("deed-docs-message")).toHaveTextContent(part(lo("cameraDenied")));
  expect(uploads).toHaveLength(0);
});

test("cancelling the picker is silent", async () => {
  mockPicker.result = { canceled: true, assets: null };
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-library"));
  await waitFor(() => expect(screen.getByTestId("deed-docs-camera")).toBeEnabled());
  expect(uploads).toHaveLength(0);
  expect(screen.queryByTestId("deed-docs-message")).toBeNull();
});

test("the chosen document type is sent", async () => {
  await render(<DocumentsList subjectType="ASSET" subjectId="a1" lang="lo" testID="asset-docs" title="sitePhotos"
    hint="sitePhotosHint" types={["SITE_PHOTO", "OTHER"]} />);
  await fireEvent.press(await screen.findByTestId("asset-docs-type-OTHER"));
  await fireEvent.press(screen.getByTestId("asset-docs-camera"));
  await waitFor(() => expect(uploads).toHaveLength(1));
  expect(uploads[0]!.query).toMatchObject({ subject_type: "ASSET", subject_id: "a1", document_type: "OTHER" });
});

test("a PDF keeps its name; the cached copy is removed", async () => {
  const copy = `${CACHE}DocumentPicker/deed.pdf`;
  mockFs.files.set(copy, new Uint8Array([0x25, 0x50, 0x44, 0x46]));
  mockDocPicker.result = { canceled: false, assets: [{ uri: copy, name: "ໃບຕາດິນ.pdf", size: 4, mimeType: "application/pdf" }] };
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-file"));
  await waitFor(() => expect(uploads).toHaveLength(1));
  expect(uploads[0]!.query.filename).toBe("ໃບຕາດິນ.pdf");
  expect(uploads[0]!.bytes).toEqual([0x25, 0x50, 0x44, 0x46]);
  expect(mockFs.deleted).toEqual([copy]);
});

test("a file over 10 MB is refused on the phone and its copy removed", async () => {
  const copy = `${CACHE}DocumentPicker/big.pdf`;
  mockFs.files.set(copy, new Uint8Array([1]));
  mockDocPicker.result = { canceled: false, assets: [{ uri: copy, name: "big.pdf", size: 11 * 1024 * 1024 }] };
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-file"));
  expect(await screen.findByTestId("deed-docs-message")).toHaveTextContent(part(lo("errFileTooLarge")));
  expect(uploads).toHaveLength(0);
  expect(mockFs.deleted).toEqual([copy]);
});

test("an API refusal is shown and the temporary copies are still removed", async () => {
  uploadStatus = 415;
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-camera"));
  expect(await screen.findByTestId("deed-docs-message")).toHaveTextContent(part(lo("errUnsupportedFile")));
  expect(mockFs.files.size).toBe(0);
});

test("an unreadable capture still leaves no copy behind", async () => {
  mockFs.failRead = true;
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-camera"));
  expect(await screen.findByTestId("deed-docs-message")).toHaveTextContent(part(lo("networkError")));
  expect(uploads).toHaveLength(0);
  expect(mockFs.files.size).toBe(0);
});

test("a photo outside the app's cache (the person's own gallery) is never deleted", async () => {
  const gallery = "content://media/external/images/media/42";
  mockFs.files.set(gallery, new Uint8Array([0xff, 0xd8, 0xff]));
  mockPicker.result = photoResult(gallery, 800, 600);
  await deed();
  await fireEvent.press(await screen.findByTestId("deed-docs-library"));
  await waitFor(() => expect(uploads).toHaveLength(1));
  expect(mockFs.files.has(gallery)).toBe(true);
  expect(mockFs.deleted).not.toContain(gallery);
});

test("without upload types the list is view-only", async () => {
  await render(<DocumentsList subjectType="TITLE" subjectId="t1" lang="lo" testID="deed-docs" title="deedDocuments" hint="deedDocumentsHint" />);
  await screen.findByText(lo("noDocuments"));
  expect(screen.queryByTestId("deed-docs-add")).toBeNull();
});
