"use client";

import { type AdminUnit, type AssetSummary, type Person } from "@proptech/api-client";
import { useEffect, useState } from "react";

import { bff } from "./bff";

/** Details a person already gave bProp, offered again where a form asks for them (WP-0166). The person sees and can change every one. */

/** Name and phone from the profile, or `null` while loading, signed out or without a profile. */
export function useProfileContact() {
  const [contact, setContact] = useState<{ contact_name: string; contact_phone: string } | null>(null);
  useEffect(() => {
    void bff<Person>("profile").then((r) => { if (r.ok) setContact({ contact_name: r.data.name_lo, contact_phone: r.data.phone ?? "" }); })
      .catch(() => undefined);
  }, []);
  return contact;
}

export type PrefillAsset = Omit<AssetSummary, "province" | "district" | "village"> & { province: AdminUnit; district: AdminUnit; village: AdminUnit | null };

/** The property named by `?asset=` in the address, when it is this person's. */
export function usePrefillAsset() {
  const [asset, setAsset] = useState<PrefillAsset | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("asset");
    if (id) void bff<PrefillAsset>(`assets/${encodeURIComponent(id)}`).then((r) => { if (r.ok) setAsset(r.data); }).catch(() => undefined);
  }, []);
  return asset;
}

/** A stored decimal such as "500.00" as a person types it. */
export const plain = (v: string | null | undefined) => (v ? String(Number(v)) : "");
