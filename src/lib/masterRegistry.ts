export interface MasterDefinition {
  key: string;
  label: string;
  group: "Personal" | "Location & Kshetra" | "Education & Work" | "Satsang & Seva" | "Talent & Language" | "Room, Seat & Exam";
  parentCategory?: string; // Enables dependent filtering
  parentLabel?: string;
  extraFields?: { key: string; label: string; placeholder?: string }[];
}

export const MASTER_REGISTRY: MasterDefinition[] = [
  // 1. Personal
  { key: "TALIM_BATCH", label: "Talim Batch", group: "Personal" },
  { key: "CASTE", label: "Caste", group: "Personal" },
  { key: "CATEGORY", label: "Category", group: "Personal" },
  { key: "BLOOD_GROUP", label: "Blood Group", group: "Personal" },
  { key: "GENDER", label: "Gender", group: "Personal" },
  { key: "MARITAL_STATUS", label: "Marital Status", group: "Personal" },
  { key: "RELATIONSHIP", label: "Family Relationship", group: "Personal" },
  { key: "OCCUPATION", label: "Occupation", group: "Personal" },

  // 2. Location & Kshetra (Supports City -> Area/Kshetra -> Mandir/Nirdeshak/Sant Nirdeshak)
  { key: "REGION", label: "Region", group: "Location & Kshetra" },
  { key: "COUNTRY", label: "Country", group: "Location & Kshetra" },
  { key: "STATE", label: "State", group: "Location & Kshetra", parentCategory: "COUNTRY", parentLabel: "Country" },
  { key: "DISTRICT", label: "District", group: "Location & Kshetra", parentCategory: "STATE", parentLabel: "State" },
  { key: "TALUKA", label: "Taluka", group: "Location & Kshetra", parentCategory: "DISTRICT", parentLabel: "District" },
  {
    key: "CITY_VILLAGE",
    label: "City / Village",
    group: "Location & Kshetra",
    parentCategory: "TALUKA",
    parentLabel: "Taluka",
    extraFields: [
      { key: "talukaName", label: "Taluka Name" },
      { key: "districtName", label: "District Name" },
      { key: "stateName", label: "State Name" },
      { key: "countryName", label: "Country Name" },
    ],
  },
  { key: "CITY_AREA", label: "City Area", group: "Location & Kshetra", parentCategory: "CITY_VILLAGE", parentLabel: "City / Village" },
  { key: "PINCODE", label: "Pincode", group: "Location & Kshetra", parentCategory: "CITY_VILLAGE", parentLabel: "City / Village" },
  {
    key: "KSHETRA",
    label: "Kshetra",
    group: "Location & Kshetra",
    parentCategory: "CITY_VILLAGE",
    parentLabel: "City / Village",
    extraFields: [
      { key: "santNirdeshak", label: "Sant Nirdeshak" },
      { key: "nirdeshak", label: "Nirdeshak" },
      { key: "mandir", label: "Mandir" },
    ],
  },
  { key: "MANDIR", label: "Mandir", group: "Location & Kshetra" },
  { key: "SANT_NIRDESHAK", label: "Sant Nirdeshak", group: "Location & Kshetra" },
  { key: "NIRDESHAK", label: "Nirdeshak", group: "Location & Kshetra" },

  // 3. Education & Employment (Degree -> Specialization)
  { key: "DEGREE", label: "Degree", group: "Education & Work" },
  { key: "SPECIALIZATION", label: "Education Specialization", group: "Education & Work", parentCategory: "DEGREE", parentLabel: "Degree" },
  { key: "EMPLOYMENT_SPECIALIZATION", label: "Employment Specialization", group: "Education & Work" },
  { key: "JOB_ROLE", label: "Job / Work Role", group: "Education & Work" },
  { key: "INDUSTRY_TYPE", label: "Industry Type", group: "Education & Work" },
  { key: "BUSINESS_TYPE", label: "Business Type", group: "Education & Work" },

  // 4. Satsang & Seva
  { key: "INSPIRED_BY_TYPE", label: "Inspired By Type", group: "Satsang & Seva" },
  { key: "BAPA_INTERACTION_TYPE", label: "Bapa Interaction Type", group: "Satsang & Seva" },
  { key: "CHHATRALAYA", label: "Chhatralaya", group: "Satsang & Seva" },
  { key: "VIDYAMANDIR", label: "Vidyamandir", group: "Satsang & Seva" },
  { key: "SATSANG_STATUS", label: "Satsang Status", group: "Satsang & Seva" },
  { key: "KARYAKAR_ACTIVITY", label: "Registered Karyakar Activity", group: "Satsang & Seva" },
  { key: "DESIGNATION", label: "Designation", group: "Satsang & Seva" },
  { key: "SWAYAMSEVAK_SEVA", label: "Swayamsevak Seva", group: "Satsang & Seva" },
  { key: "UTSAV", label: "Utsav", group: "Satsang & Seva" },
  { key: "SEVA_DEPARTMENT", label: "Seva Department", group: "Satsang & Seva" },
  { key: "SKILLED_SEVA", label: "Skilled Seva", group: "Satsang & Seva" },
  { key: "SANT", label: "Sant", group: "Satsang & Seva" },
  { key: "GOSHTHI_TOPIC_TYPE", label: "Goshthi Topic Type", group: "Satsang & Seva" },

  // 5. Talent, Achievement & Language
  { key: "TALENT", label: "Talent", group: "Talent & Language" },
  { key: "TALENT_GRADE", label: "Talent Grade", group: "Talent & Language" },
  { key: "ACHIEVEMENT", label: "Achievement", group: "Talent & Language" },
  { key: "PREFERRED_LANGUAGE", label: "Preferred Language", group: "Talent & Language" },
  { key: "LANGUAGE", label: "Language", group: "Talent & Language" },

  // 6. Room, Seating, Exam & Group Masters
  { key: "ROOM_CONFIGURATION", label: "Room Configuration", group: "Room, Seat & Exam" },
  { key: "FLOOR", label: "Floor", group: "Room, Seat & Exam" },
  { key: "SIDE_WING", label: "Side / Wing", group: "Room, Seat & Exam" },
  { key: "SLEEPING_TYPE", label: "Sleeping Type (Bed/Bedding)", group: "Room, Seat & Exam" },
  { key: "ROOM_DURATION", label: "Room Duration", group: "Room, Seat & Exam" },
  { key: "SEAT_TYPE", label: "Seat Type", group: "Room, Seat & Exam" },
  { key: "EXAM_TYPE", label: "Exam Type", group: "Room, Seat & Exam" },
  { key: "EXAM_SUBJECT", label: "Exam Subject", group: "Room, Seat & Exam" },
  { key: "GROUP_NAME", label: "Group Name", group: "Room, Seat & Exam" },
];