export type MasterGroup =
  | "Personal"
  | "Location & Kshetra"
  | "Education"
  | "Satsang & Portal";

export interface MasterDefinition {
  key: string;
  label: string;
  group: MasterGroup;
  parentCategory?: string; // Enables dependent filtering & cascading hierarchy
  parentLabel?: string;
  parentRequired?: boolean;
  supportsCode?: boolean;
  extraFields?: { key: string; label: string; placeholder?: string }[];
}

export const MASTER_GROUPS: MasterGroup[] = [
  "Personal",
  "Location & Kshetra",
  "Education",
  "Satsang & Portal",
];

export const MASTER_REGISTRY: MasterDefinition[] = [
  // 1. Personal
  { key: "CASTE", label: "Caste", group: "Personal" },
  { key: "CATEGORY", label: "Category", group: "Personal" },
  { key: "BLOOD_GROUP", label: "Blood Group", group: "Personal" },
  { key: "GENDER", label: "Gender", group: "Personal" },
  { key: "MARITAL_STATUS", label: "Marital Status", group: "Personal" },
  { key: "RELATIONSHIP", label: "Family Relationship", group: "Personal" },
  { key: "OCCUPATION", label: "Occupation", group: "Personal" },
  { key: "PREFERRED_LANGUAGE", label: "Preferred Language", group: "Personal" },
  { key: "LANGUAGE", label: "Language", group: "Personal" },

  // 2. Location & Kshetra
  // Geographic chain: Country -> State -> District -> Taluka -> City / Village -> City Area -> Pincode
  { key: "COUNTRY", label: "Country", group: "Location & Kshetra", supportsCode: true },
  {
    key: "STATE",
    label: "State",
    group: "Location & Kshetra",
    parentCategory: "COUNTRY",
    parentLabel: "Country",
    parentRequired: true,
    supportsCode: true,
  },
  {
    key: "DISTRICT",
    label: "District",
    group: "Location & Kshetra",
    parentCategory: "STATE",
    parentLabel: "State",
    parentRequired: true,
  },
  {
    key: "TALUKA",
    label: "Taluka",
    group: "Location & Kshetra",
    parentCategory: "DISTRICT",
    parentLabel: "District",
    parentRequired: true,
  },
  {
    key: "CITY_VILLAGE",
    label: "City / Village",
    group: "Location & Kshetra",
    parentCategory: "TALUKA",
    parentLabel: "Taluka",
    parentRequired: true,
    extraFields: [
      { key: "talukaName", label: "Taluka Name" },
      { key: "districtName", label: "District Name" },
      { key: "stateName", label: "State Name" },
      { key: "countryName", label: "Country Name" },
    ],
  },
  {
    key: "CITY_AREA",
    label: "City Area",
    group: "Location & Kshetra",
    parentCategory: "CITY_VILLAGE",
    parentLabel: "City / Village",
    parentRequired: true,
  },
  {
    key: "PINCODE",
    label: "Pincode",
    group: "Location & Kshetra",
    parentCategory: "CITY_AREA",
    parentLabel: "City Area",
    parentRequired: true,
  },
  // Organizational chain: Region -> Kshetra -> Mandal
  { key: "REGION", label: "Region", group: "Location & Kshetra", supportsCode: true },
  {
    key: "KSHETRA",
    label: "Kshetra",
    group: "Location & Kshetra",
    parentCategory: "REGION",
    parentLabel: "Region",
    parentRequired: false, // Optional so inline Sevak Registration Quick-Add stays compatible
    extraFields: [
      { key: "santNirdeshak", label: "Sant Nirdeshak" },
      { key: "nirdeshak", label: "Nirdeshak" },
      { key: "mandir", label: "Mandir" },
    ],
  },
  {
    key: "MANDAL",
    label: "Mandal",
    group: "Location & Kshetra",
    parentCategory: "KSHETRA",
    parentLabel: "Kshetra",
    parentRequired: true,
  },
  { key: "MANDIR", label: "Mandir", group: "Location & Kshetra" },
  { key: "SANT_NIRDESHAK", label: "Sant Nirdeshak", group: "Location & Kshetra" },
  { key: "NIRDESHAK", label: "Nirdeshak", group: "Location & Kshetra" },

  // 3. Education & Work
  { key: "DEGREE", label: "Degree", group: "Education" },
  {
    key: "SPECIALIZATION",
    label: "Education Specialization",
    group: "Education",
    parentCategory: "DEGREE",
    parentLabel: "Degree",
    parentRequired: true,
  },
  { key: "EMPLOYMENT_SPECIALIZATION", label: "Employment Specialization", group: "Education" },
  { key: "JOB_ROLE", label: "Job / Work Role", group: "Education" },
  { key: "INDUSTRY_TYPE", label: "Industry Type", group: "Education" },
  { key: "BUSINESS_TYPE", label: "Business Type", group: "Education" },
  { key: "TALENT", label: "Talent", group: "Education" },
  { key: "ACHIEVEMENT", label: "Achievement", group: "Education" },

  // 4. Satsang & Portal
  { key: "TALIM_BATCH", label: "Talim Batch", group: "Satsang & Portal", supportsCode: true },
  { key: "INSPIRED_BY_TYPE", label: "Inspired By Type", group: "Satsang & Portal" },
  { key: "BAPA_INTERACTION_TYPE", label: "Bapa Interaction Type", group: "Satsang & Portal" },
  { key: "CHHATRALAYA", label: "Chhatralaya", group: "Satsang & Portal" },
  { key: "VIDYAMANDIR", label: "Vidyamandir", group: "Satsang & Portal" },
  { key: "SATSANG_STATUS", label: "Satsang Status", group: "Satsang & Portal" },
  { key: "KARYAKAR_ACTIVITY", label: "Registered Karyakar Activity", group: "Satsang & Portal" },
  { key: "DESIGNATION", label: "Designation", group: "Satsang & Portal" },
  { key: "SWAYAMSEVAK_SEVA", label: "Swayamsevak Seva", group: "Satsang & Portal" },
  { key: "UTSAV", label: "Utsav", group: "Satsang & Portal" },
  { key: "EVENT", label: "Events (Task Management)", group: "Satsang & Portal" },
  {
    key: "TASK_DESCRIPTION",
    label: "Task Descriptions (Templates)",
    group: "Satsang & Portal",
  },
  { key: "SEVA_DEPARTMENT", label: "Seva Department", group: "Satsang & Portal" },
  { key: "SKILLED_SEVA", label: "Skilled Seva", group: "Satsang & Portal" },
  { key: "SANT", label: "Sant", group: "Satsang & Portal" },
  { key: "GOSHTHI_TOPIC_TYPE", label: "Goshthi Topic Type", group: "Satsang & Portal" },
  { key: "ROOM_CONFIGURATION", label: "Room Configuration", group: "Satsang & Portal" },
  { key: "FLOOR", label: "Floor", group: "Satsang & Portal" },
  { key: "SIDE_WING", label: "Side / Wing", group: "Satsang & Portal" },
  { key: "SLEEPING_TYPE", label: "Sleeping Type (Bed/Bedding)", group: "Satsang & Portal" },
  { key: "ROOM_DURATION", label: "Room Duration", group: "Satsang & Portal" },
  { key: "SEAT_TYPE", label: "Seat Type", group: "Satsang & Portal" },
  { key: "EXAM_TYPE", label: "Exam Type", group: "Satsang & Portal" },
  { key: "EXAM_SUBJECT", label: "Exam Subject", group: "Satsang & Portal" },
  { key: "GROUP_NAME", label: "Group Name", group: "Satsang & Portal" },
];

export const MASTER_REGISTRY_MAP: Record<string, MasterDefinition> = Object.fromEntries(
  MASTER_REGISTRY.map((def) => [def.key, def])
);

export function getMasterDefinition(categoryKey: string): MasterDefinition | undefined {
  return MASTER_REGISTRY_MAP[categoryKey.trim().toUpperCase()];
}

export function categoryFilter(categoryKey: string) {
  const key = categoryKey.trim().toUpperCase();
  return { $or: [{ categoryKey: key }, { category: key }] };
}
