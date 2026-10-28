export const ENTERPRISE_FORMS = [
  "INDIVIDUAL_ENTERPRISE", "ORDINARY_PARTNERSHIP", "LIMITED_PARTNERSHIP", "LIMITED_COMPANY",
  "SOLE_LIMITED_COMPANY", "PUBLIC_COMPANY", "STATE_ENTERPRISE", "MIXED_ENTERPRISE", "COOPERATIVE",
  "OTHER_REGISTERED_ORGANIZATION",
] as const;
export const MANDATE_ROLES = ["OWNER", "DIRECTOR", "AUTHORIZED_SIGNATORY", "DELEGATE"] as const;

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
