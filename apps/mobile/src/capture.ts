/**
 * Getting a deed photo, site photo or PDF off the phone and into bytes for upload (WP-0024).
 *
 * Capture privacy on the device (the server strips location metadata again — that is the control):
 * - the picker is asked for no EXIF, and photos are re-encoded as JPEG, which writes no metadata,
 *   bakes in the rotation and caps the long edge at MAX_EDGE (smaller uploads on mobile data);
 * - every temporary copy this app made (picker copy, re-encoded file, document copy) is deleted
 *   after reading, whether or not the upload succeeds. Files outside the app cache are never touched.
 */
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export const MAX_EDGE = 2400;
export const MAX_BYTES = 10 * 1024 * 1024;   // same limit as the API
export type Source = "camera" | "library" | "file";
export type Captured = { name: string; bytes: Uint8Array };
/** Why nothing was captured: the person cancelled, refused the camera, or the file is over the limit. */
export class CaptureError extends Error {
  constructor(readonly reason: "PERMISSION" | "TOO_LARGE") { super(reason); }
}

/** Delete a temporary copy, but only inside this app's cache. */
export function discard(uri: string | null | undefined): void {
  if (!uri || !uri.startsWith(Paths.cache.uri)) return;
  try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* already gone */ }
}

async function readThenDiscard(uris: string[], read: string): Promise<Uint8Array> {
  try { return await new File(read).bytes(); } finally { for (const u of uris) discard(u); }
}

async function photo(source: "camera" | "library"): Promise<Captured | null> {
  if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new CaptureError("PERMISSION");
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], exif: false, quality: 1, allowsEditing: false };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  const picked = result.assets[0];
  const ctx = ImageManipulator.manipulate(picked.uri);
  const long = Math.max(picked.width, picked.height);
  if (long > MAX_EDGE) ctx.resize(picked.width >= picked.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  const bytes = await readThenDiscard([picked.uri, saved.uri], saved.uri);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
  return { name: `photo-${stamp}.jpg`, bytes };       // never the device file name (may carry personal data)
}

async function file(): Promise<Captured | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png"],
    copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const doc = result.assets[0];
  if (doc.size !== undefined && doc.size > MAX_BYTES) { discard(doc.uri); throw new CaptureError("TOO_LARGE"); }
  return { name: doc.name, bytes: await readThenDiscard([doc.uri], doc.uri) };
}

/** null when the person cancelled. Throws CaptureError for permission refusals and oversized files. */
export async function capture(source: Source): Promise<Captured | null> {
  const got = source === "file" ? await file() : await photo(source);
  if (got && got.bytes.length > MAX_BYTES) throw new CaptureError("TOO_LARGE");
  return got;
}
