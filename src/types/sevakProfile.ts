export interface ResolvedEmployment {
  companyName?: string;
  jobRole?: string;
  industryType?: string;
  fromYear?: string | number;
  toYear?: string | number;
  specialization?: unknown;
  specializationName?: string;
  remark?: string;
}

export interface ResolvedStayEntry {
  name?: unknown;
  resolvedName?: string;
  from?: string | number;
  to?: string | number;
}

export interface ResolvedKaryakarEntry {
  activity?: unknown;
  activityName?: string;
  designation?: unknown;
  designationName?: string;
  details?: string;
}

export interface ResolvedAchievementEntry {
  category?: unknown;
  categoryName?: string;
  otherAchievement?: string;
  remarks?: string;
}

export interface ResolvedLanguageEntry {
  language?: unknown;
  languageName?: string;
  listening?: string;
  reading?: string;
  speaking?: string;
  writing?: string;
}

export interface SevakEducationEntry {
  degree?: string;
  specialization?: string;
  passoutYear?: string | number;
  remark?: string;
}

export interface SevakFamilyMemberEntry {
  satsangStatus?: string;
  relationship?: string;
  name?: string;
  countryCode?: string;
  mobileNo?: string;
  email?: string;
  birthDate?: string;
  occupation?: string;
  industryType?: string;
  companyName?: string;
  businessType?: string;
  details?: string;
}

export interface SevakTalentEntry {
  talent?: string;
  grade?: string;
  detail?: string;
  experience?: string;
}

export interface SevakUtsavSevaEntry {
  utsavName?: string;
  department?: string;
  roleType?: string;
  skillDetails?: string;
  santName?: string;
  days?: string | number;
}

export interface SevakGrowthEntry {
  _id: string;
  sevakId: string;
  talimBatch?: string;
  category: "Prasang" | "Gun" | "Skill" | "Vishesh Seva";
  title: string;
  description: string;
  level?: "Good" | "Notable" | "Exemplary";
  eventDate?: string;
  tags?: string[];
  recordedByName?: string;
  createdAt?: string;
}

export interface FullSevakProfile {
  _id: string;
  ytkId?: string;
  talimBatch?: string;
  rollNumber?: number;
  rollNo?: number;
  status?: string;
  availabilityStatus?: "Available" | "Sick" | "Unavailable" | string;
  isPermanentlyInactive?: boolean;
  inactivatedAt?: string | null;
  inactiveReason?: string;
  inactivatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
  growthEntries?: SevakGrowthEntry[];
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    birthDate?: string;
    caste?: unknown;
    category?: unknown;
    bloodGroup?: unknown;
    gender?: string;
    maritalStatus?: string;
    height?: number | string;
    lensNumber?: number | string;
    hasGoggles?: boolean;
    sevakPhotoUrl?: string;
    latestPhotoUrl?: string;
  };
  addresses?: {
    current?: {
      address?: string;
      cityVillage?: unknown;
      cityArea?: unknown;
      taluka?: string;
      district?: string;
      state?: string;
      country?: string;
      pincode?: string;
      kshetra?: unknown;
      santNirdeshak?: string;
      nirdeshak?: string;
      mandir?: string;
    };
    isPermanentSameAsCurrent?: boolean;
    isTalimSameAsCurrent?: boolean;
    talimKshetra?: unknown;
    talimSantNirdeshak?: string;
    talimNirdeshak?: string;
    talimMandir?: string;
    submittedFromKshetra?: unknown;
    submittedSantNirdeshak?: string;
    submittedNirdeshak?: string;
    submittedMandir?: string;
  };
  referee?: {
    name?: string;
    cityVillage?: string;
    countryCode?: string;
    mobileNo?: string;
  };
  inspiredBy?: {
    ytkSevak?: {
      selected?: boolean;
      ytkId?: string;
      name?: string;
      city?: string;
      mobileNo?: string;
    };
    sant?: {
      selected?: boolean;
      santName?: string;
    };
    bapa?: {
      selected?: boolean;
      interactions?: Array<{ type?: string; note?: string; fileUrl?: string }>;
    };
    yuvaSabha?: {
      selected?: boolean;
      note?: string;
    };
    other?: {
      selected?: boolean;
      note?: string;
    };
  };
  educations?: SevakEducationEntry[];
  employments?: ResolvedEmployment[];
  familyMembers?: SevakFamilyMemberEntry[];
  contact?: {
    primary?: {
      countryCode?: string;
      mobileNo?: string;
      email?: string;
      whatsappCountryCode?: string;
      whatsapp?: string;
    };
    secondary?: {
      countryCode?: string;
      mobileNo?: string;
      email?: string;
      whatsappCountryCode?: string;
      whatsapp?: string;
    };
  };
  satsang?: {
    bapsId?: string;
    satsangiSince?: string | number;
    hasChhatralaya?: boolean;
    chhatralayas?: ResolvedStayEntry[];
    hasVidyamandir?: boolean;
    vidyamandirs?: ResolvedStayEntry[];
    registeredKaryakar?: ResolvedKaryakarEntry[];
    swayamsevak?: string[];
    utsavSeva?: SevakUtsavSevaEntry[];
  };
  other?: {
    talents?: SevakTalentEntry[];
    achievements?: ResolvedAchievementEntry[];
    preferredLanguage?: unknown;
    languageProficiency?: ResolvedLanguageEntry[];
  };
  resolvedProfile?: {
    caste?: string;
    category?: string;
    bloodGroup?: string;
    currentKshetra?: string;
    talimKshetra?: string;
    submittedFromKshetra?: string;
    cityVillage?: string;
    cityArea?: string;
    preferredLanguage?: string;
    employments?: ResolvedEmployment[];
    chhatralayas?: ResolvedStayEntry[];
    vidyamandirs?: ResolvedStayEntry[];
    registeredKaryakar?: ResolvedKaryakarEntry[];
    achievements?: ResolvedAchievementEntry[];
    languageProficiency?: ResolvedLanguageEntry[];
  };
  allocations?: {
    room?: {
      roomNumber: string;
      floor: string;
      side: string;
      sleepingType: string;
      allocationType: string;
    } | null;
    seats?: Array<{ classroomName: string; seatId: string; rowLabel: string }>;
    groups?: Array<{
      sessionName: string;
      groupTitle: string;
      groupNumber: number;
      isActive: boolean;
    }>;
  };
  examResults?: Array<{
    examName: string;
    examDate: string;
    maxMarks: number;
    passingMarks: number;
    marksObtained: number;
    percentage: number;
    grade: string;
    result: string;
    status: string;
  }>;
}
