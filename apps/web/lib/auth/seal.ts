/**
 * Authenticated encryption for cookies (JWE, dir + A256GCM). A sealed value can be
 * neither read nor altered by the browser; expiry is enforced inside the payload.
 */

import { EncryptJWT, jwtDecrypt } from "jose";

export async function seal(payload: Record<string, unknown>, key: Uint8Array, ttlSeconds: number): Promise<string> {
  return new EncryptJWT(payload)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .encrypt(key);
}

/** Returns the payload, or null when the value is missing, tampered, expired or sealed with another key. */
export async function unseal<T>(value: string | undefined, key: Uint8Array): Promise<T | null> {
  if (!value) return null;
  try {
    const { payload } = await jwtDecrypt(value, key, { keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"] });
    return payload as T;
  } catch {
    return null;
  }
}
