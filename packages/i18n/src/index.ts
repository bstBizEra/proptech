/**
 * Lao-first UI catalogs shared by web and mobile (NFR-I18-01).
 * Lao strings are pending native-speaker review (TCP-C3); keys never change meaning.
 */

export type Lang = "lo" | "en";

const en = {
  title: "Select property location",
  subtitle: "Choose from the lists, or tap the map and confirm the suggestion.",
  province: "Province",
  district: "District",
  subdistrict: "Sub-district",
  village: "Village",
  choose: "Select…",
  villageSearch: "Search village",
  noVillages: "No village data loaded yet for this district",
  mapHint: "Tap the map to pick the location",
  useGps: "Use my location",
  locating: "Finding location…",
  suggestionTitle: "Suggested location",
  suggestionNote: "Boundaries are approximate near borders. Please check before using it.",
  accept: "Use this location",
  reject: "Not correct",
  confirm: "Confirm location",
  confirmed: "Location confirmed",
  outsideLaos: "This point is outside the Lao PDR.",
  noDistrict: "No Lao district found at this point.",
  networkError: "Could not reach the server. Try again.",
  nearestVillage: "nearest village",
  insideVillage: "inside village",
  englishOnly: "English name only",
  language: "ລາວ",
  attribution: "Boundaries: NGD / OCHA COD-AB (CC BY 3.0 IGO)",
  signIn: "Sign in",
  signOut: "Sign out",
  account: "My account",
  accountStatus: "Account status",
  statusActive: "Active",
  statusPending: "Waiting for contact verification",
  statusSuspended: "Suspended",
  pendingHelp: "Please verify your email or phone number before registering assets.",
  roles: "Roles",
  preferredLanguage: "Preferred language",
  signInRequired: "Please sign in to see your account.",
  authError: "Sign-in did not complete. Please try again.",
  loading: "Loading…",
} as const;

export type MessageKey = keyof typeof en;

const lo: Record<MessageKey, string> = {
  title: "ເລືອກທີ່ຕັ້ງຊັບສິນ",
  subtitle: "ເລືອກຈາກລາຍການ ຫຼື ແຕະແຜນທີ່ ແລ້ວຢືນຢັນທີ່ຕັ້ງທີ່ແນະນຳ.",
  province: "ແຂວງ",
  district: "ເມືອງ",
  subdistrict: "ຕາແສງ / ກຸ່ມບ້ານ",
  village: "ບ້ານ",
  choose: "ເລືອກ…",
  villageSearch: "ຄົ້ນຫາບ້ານ",
  noVillages: "ຍັງບໍ່ມີຂໍ້ມູນບ້ານສຳລັບເມືອງນີ້",
  mapHint: "ແຕະແຜນທີ່ເພື່ອເລືອກທີ່ຕັ້ງ",
  useGps: "ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ",
  locating: "ກຳລັງຊອກຫາທີ່ຕັ້ງ…",
  suggestionTitle: "ທີ່ຕັ້ງທີ່ແນະນຳ",
  suggestionNote: "ເຂດແດນອາດບໍ່ຊັດເຈນໃກ້ຊາຍແດນ. ກະລຸນາກວດກາກ່ອນນຳໃຊ້.",
  accept: "ໃຊ້ທີ່ຕັ້ງນີ້",
  reject: "ບໍ່ຖືກຕ້ອງ",
  confirm: "ຢືນຢັນທີ່ຕັ້ງ",
  confirmed: "ຢືນຢັນທີ່ຕັ້ງແລ້ວ",
  outsideLaos: "ຈຸດນີ້ຢູ່ນອກ ສປປ ລາວ.",
  noDistrict: "ບໍ່ພົບເມືອງຂອງລາວຢູ່ຈຸດນີ້.",
  networkError: "ບໍ່ສາມາດເຊື່ອມຕໍ່ເຊີບເວີໄດ້. ກະລຸນາລອງໃໝ່.",
  nearestVillage: "ບ້ານທີ່ໃກ້ທີ່ສຸດ",
  insideVillage: "ຢູ່ໃນບ້ານ",
  englishOnly: "ມີແຕ່ຊື່ພາສາອັງກິດ",
  language: "English",
  attribution: "ເຂດແດນ: NGD / OCHA COD-AB (CC BY 3.0 IGO)",
  signIn: "ເຂົ້າສູ່ລະບົບ",
  signOut: "ອອກຈາກລະບົບ",
  account: "ບັນຊີຂອງຂ້ອຍ",
  accountStatus: "ສະຖານະບັນຊີ",
  statusActive: "ໃຊ້ງານໄດ້",
  statusPending: "ລໍຖ້າການຢືນຢັນຂໍ້ມູນຕິດຕໍ່",
  statusSuspended: "ຖືກລະງັບ",
  pendingHelp: "ກະລຸນາຢືນຢັນອີເມວ ຫຼື ເບີໂທລະສັບ ກ່ອນລົງທະບຽນຊັບສິນ.",
  roles: "ບົດບາດ",
  preferredLanguage: "ພາສາທີ່ເລືອກ",
  signInRequired: "ກະລຸນາເຂົ້າສູ່ລະບົບເພື່ອເບິ່ງບັນຊີຂອງທ່ານ.",
  authError: "ການເຂົ້າສູ່ລະບົບບໍ່ສຳເລັດ. ກະລຸນາລອງໃໝ່.",
  loading: "ກຳລັງໂຫຼດ…",
};

const catalogs: Record<Lang, Record<MessageKey, string>> = { en, lo };

export function t(lang: Lang, key: MessageKey): string {
  return catalogs[lang][key];
}

export interface Named {
  name_lo?: string | null;
  name_en?: string | null;
}

/** Name in the requested language, falling back to the other; `fallback` tells the UI to mark it. */
export function displayName(unit: Named, lang: Lang): { text: string; fallback: boolean } {
  const preferred = lang === "lo" ? unit.name_lo : unit.name_en;
  const other = lang === "lo" ? unit.name_en : unit.name_lo;
  if (preferred) return { text: preferred, fallback: false };
  return { text: other ?? "—", fallback: Boolean(other) };
}

export const LAO_FONT_STACK = '"Noto Sans Lao", "Noto Sans Lao UI", "Phetsarath OT", "Saysettha OT", sans-serif';
