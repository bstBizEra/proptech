export {
  ENTERPRISE_FORMS, INVITE_EXPIRY_HOURS, INVITE_ROLES, MANDATE_ROLES, VERIFICATION_LEVELS,
} from "@proptech/api-client";

export interface Mandate { id: string; role: string; status: string }
export interface Unit { id: string; name_lo: string | null; name_en: string | null }
export interface Address {
  province: Unit; district: Unit; village: Unit | null; village_missing_reason: string | null;
  address_line: string | null; point: { lat: number; lon: number } | null; location_source: string;
}
export interface OrganizationSummary {
  id: string; legal_name_lo: string; legal_name_en: string | null; enterprise_form: string;
  verification_level: string; my_mandate: Mandate;
}
export interface Organization extends OrganizationSummary {
  registration_number: string; registration_date: string | null; tax_id: string | null; status: string;
  registered_address: Address | null;
}
export interface Representative { mandate_id: string; name_lo: string; name_en: string | null; role: string; status: string; is_me: boolean }

export interface Invitation {
  id: string; role: string; status: string; code_hint: string; expires_at: string; created_at: string;
  invited_by_name_lo: string; expired: boolean;
}
export interface InvitationCreated { id: string; code: string; role: string; expires_at: string }

// Admin review queues (platform_admin only).
export interface PendingMandate {
  id: string; organization_id: string; organization_name_lo: string; registration_number: string;
  organization_verification_level: string; person_name_lo: string; role: string; status: string;
  granted_at: string; invited_by_name_lo: string | null;
}
export interface OrganizationReviewItem {
  id: string; legal_name_lo: string; legal_name_en: string | null; enterprise_form: string;
  registration_number: string; tax_id: string | null; verification_level: string; created_at: string;
  live_mandates: number; verified_mandates: number;
}
export interface Decision {
  id: string; subject_type: string; subject_id: string; from_value: string; to_value: string;
  evidence_ref: string; reason: string; decided_at: string; document_ids: string[];
}

export interface StoredDocument {
  id: string; document_type: string; media_type: string; size_bytes: number; sha256: string;
  original_filename: string; uploaded_at: string; scan_status: string; uploaded_by_me: boolean;
}
export interface CaseDocument extends Omit<StoredDocument, "uploaded_by_me"> {
  subject_type: string; subject_id: string; uploaded_by_name_lo: string | null; digest_seen_elsewhere: boolean;
}
