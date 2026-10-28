# Round 21 — Mobile Deed Capture (2026-10-28)

**Verdict: ADVANCED** · WP-0024 · S-E6-04 complete (mobile upload) · new privacy control on every image upload

## Delivered

| Surface | What changed |
| --- | --- |
| **Deed documents** (asset screen) | **Take photo**, **Choose photo** or **Choose file** (PDF, JPEG, PNG). Type: land title deed or other. The list refreshes with the scan status; clean files open as before |
| **Site photos** (asset screen) | Same three actions. Type: site photo or other |
| **Link-request evidence** (`/assets/requests`, while pending) | Same actions. Type: deed copy, ID card, authorization letter or other. Only the requester and the reviewer can open these, as before |
| **API: location metadata removal** (all clients, web included) | Before hashing, scanning and storage, every JPEG/PNG loses: the **GPS directory** (pointer removed; every directory and value byte zeroed), **XMP** and **IPTC**. Orientation and other EXIF are kept, so photos still display upright. Pixel data is never touched. EXIF that cannot be parsed safely is **dropped whole** (fail closed). What was removed is recorded in the upload audit event |

**On the phone:**
- Photos are re-encoded as JPEG with no metadata and a long edge of at most 2400 px, so uploads stay small on Lao mobile data.
- Photo uploads are named `photo-<timestamp>.jpg`, never the device file name, which can carry personal data.
- Files over 10 MB are refused before upload.
- Camera refusal is explained in Lao, with a pointer to the phone settings.
- Every temporary copy the app made is deleted after reading, including when the upload fails. Nothing outside the app cache is ever deleted.
- The permission texts say why the camera and photos are used, and no microphone permission is requested.

**Dependencies** are the Expo SDK 57 recommended versions, pinned exactly; all were released at least 22 days ago:

| Package | Version |
| --- | --- |
| expo-image-picker | 57.0.20 |
| expo-document-picker | 57.0.3 |
| expo-image-manipulator | 57.0.21 |
| expo-file-system | 57.0.7 |

## Verification evidence

| Check | Result |
| --- | --- |
| **Independent check of the control** | The fixtures (a phone-style JPEG with GPS in Vientiane plus XMP and IPTC, and a PNG with GPS EXIF) were written by **Pillow 11.3.0**, not by our code. The cleaned output was re-read with Pillow: it **decodes, pixels are identical, orientation (6) and camera make are kept, and there is no GPS** |
| API metadata tests | **12** in `test_evidence_metadata.py` (added to CI db-tests): coordinates and the inline N/E references gone; XMP and IPTC gone; idempotent; little- and big-endian; bad offsets, unknown types or a bad header drop EXIF whole; PNG CRC valid; the upload stores, hashes and audits only the cleaned bytes |
| Server mutants | **13/13 killed.** One survivor in the first run (GPS directory left in place) exposed a gap; the test now pins the inline directory bytes |
| Client and mobile mutants | **15/15 killed.** One survivor in the first run (copies kept when reading fails) led to a new test |
| Mobile screen tests | **53/53**, 11 new: camera upload (EXIF off, 2400 px cap, re-encoded bytes sent, both copies deleted); portrait cap on height; small photos not enlarged; camera refused; cancel is silent; type choice sent; PDF keeps its name and its copy is deleted; over 10 MB refused; API refusal still cleans up; unreadable capture still cleans up; gallery photo never deleted; view-only without types |
| Shared client | api-client **73** (+2: raw octet-stream upload with query, upload refusal mapping) |
| API suite | **333** pass (+12) |
| **Live smoke** (shared client → real API → real ClamAV + SeaweedFS, read back via the 60 s signed URL) | **11/11**: the deed photo was 1,048 B sent and 867 B stored, CLEAN. The stored bytes have no GPS, XMP or IPTC, but keep the camera make. The stored bytes' SHA-256 equals the recorded digest. The PNG site photo had GPS removed at the same size. A deed type on a site subject → 422. Another person attaching to my deed → 404. A non-image renamed .jpg → 415. The EICAR test file inside a PDF → refused by ClamAV |
| Web regression | Typecheck clean; web 14, i18n 3. Playwright **49/52** locally: the same 3 valuation tests are blocked by the AB-03 daily cap on the long-lived dev DB (429 confirmed in the page snapshot). On a clean DB, **CI run 40731857707 on `69e9bde` passed 52/52** |
| Native bundles | Android and iOS Hermes bundles build with the four new modules |

**Limitations:**
- Not yet run on a physical device or emulator (TCP-C1).
- PDF metadata is not rewritten. A scanned deed inside a PDF is out of scope for this control.
- A smoke error of my own: an EICAR string after a bare `%PDF-1.4` line is not matched by ClamAV. This is consistent with the EICAR rules. Inside a PDF stream it is matched, as the integration test already pins. Not a control gap.

## Reusable learning

- **Check a parser against an independent producer and reader.** Fixtures made by a different implementation (Pillow), and output re-read by it, caught a real fact: Pillow writes big-endian, reduced rationals. A self-generated fixture would have hidden that. Candidate for promotion to the test strategy; it needs a second use.
- **"Value zeroed" is not "directory zeroed".** The first test checked only the out-of-line values; the mutant showed that the inline references (N/E) also need pinning.

## Open items

- Device leg (TCP-C1), now with camera and photo-library permissions to exercise.
- Multi-page deed capture and OCR of Sections 01–08 (needs a data-processing decision for Lao script OCR).
- Unchanged: C-6, C-7, C-8, C-9, EF-11, EF-13–16, TCP-C3; valuer licensing.

## Next action

1. **Notifications**: decided claims, link requests and reviewed valuations.
2. **Device leg (TCP-C1)**: an Android emulator run in CI for sign-in, map picker and camera capture.
3. **Valuer role** separate from platform admin, pending the licensing fact.
