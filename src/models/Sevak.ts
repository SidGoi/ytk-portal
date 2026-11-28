import mongoose, { Schema } from "mongoose";

const SevakSchema = new Schema(
  {
    talimBatch: { type: Schema.Types.ObjectId, ref: "MasterItem", required: true },
    rollNo: { type: Number, required: true },
    ytkId: { type: String, required: true, unique: true, immutable: true }, // e.g., YTK2026S001
    status: {
      type: String,
      enum: ["Not Arrived", "Arrived", "Not Complete"],
      default: "Not Arrived",
    },

    // Step 1: Personal Info
    personal: {
      firstName: { type: String, required: true },
      middleName: { type: String, required: true },
      lastName: { type: String, required: true },
      birthDate: { type: Date, required: true },
      caste: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      category: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      bloodGroup: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      gender: { type: String, default: "Male" },
      maritalStatus: { type: String, default: "SINGLE" },
      height: { type: Number }, // Float support (e.g., 5.8)
      lensNumber: { type: Number, default: 0 }, // Used in Seating Algorithm
      sevakPhotoUrl: { type: String },
      latestPhotoUrl: { type: String },
    },

    // Addresses & Kshetra Mapping
    addresses: {
      current: {
        address: String,
        cityVillage: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        cityArea: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        taluka: String,
        district: String,
        state: String,
        country: { type: String, default: "India" },
        pincode: String,
        kshetra: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        santNirdeshak: String,
        nirdeshak: String,
        mandir: String,
      },
      isPermanentSameAsCurrent: { type: Boolean, default: true },
      permanent: { type: Schema.Types.Mixed },
      isTalimSameAsCurrent: { type: Boolean, default: true },
      talim: { type: Schema.Types.Mixed },
      talimKshetra: { type: Schema.Types.ObjectId, ref: "MasterItem", required: true },
      submittedFromKshetra: { type: Schema.Types.ObjectId, ref: "MasterItem", required: true },
    },

    // Satsangi Referee & Inspired By
    referee: {
      name: String,
      cityVillage: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      countryCode: { type: String, default: "+91" },
      mobileNo: String,
    },
    inspiredBy: {
      ytkSevak: {
        selected: Boolean,
        refSevakId: { type: Schema.Types.ObjectId, ref: "Sevak" },
        ytkId: String,
        name: String,
        city: String,
        mobileNo: String,
      },
      sant: { selected: Boolean, santName: String },
      bapa: {
        selected: Boolean,
        interactions: [
          {
            type: { type: String }, // In-Person, Patra, Voice Note, Other
            fileUrl: String, // Cloudinary PDF/Image/Audio URL
            note: String,
          },
        ],
      },
      other: { selected: Boolean, note: String },
    },

    // Step 2: Education & Employment
    educations: [
      {
        degree: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        specialization: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        passoutYear: Number,
        remark: String,
      },
    ],
    employments: [
      {
        companyName: String,
        jobRole: String,
        fromYear: Number,
        toYear: Number,
        specialization: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        remark: String,
      },
    ],

    // Step 3: Family
    familyMembers: [
      {
        satsangStatus: String, // Satsangi / Gunbhavi
        relationship: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        name: String,
        countryCode: { type: String, default: "+91" },
        mobileNo: String,
        email: String,
        birthDate: Date,
        occupation: String, // Retired, Job, Business / Farming, Other
        industryType: String,
        companyName: String,
        businessType: String,
        details: String,
      },
    ],

    // Step 4: Contact
    contact: {
      primary: { countryCode: { type: String, default: "+91" }, mobileNo: String, email: String, whatsapp: String },
      secondary: { countryCode: { type: String, default: "+91" }, mobileNo: String, email: String, whatsapp: String },
    },

    // Step 5: Satsang Network & Seva
    satsang: {
      bapsId: String,
      satsangiSince: Number,
      hasChhatralaya: { type: Boolean, default: false },
      chhatralayas: [{ name: { type: Schema.Types.ObjectId, ref: "MasterItem" }, from: Date, to: Date }],
      hasVidyamandir: { type: Boolean, default: false },
      vidyamandirs: [{ name: { type: Schema.Types.ObjectId, ref: "MasterItem" }, from: Date, to: Date }],
      registeredKaryakar: [{ activity: String, designation: String, details: String }],
      swayamsevak: [{ mandir: String, department: String, from: Date, to: Date, santNirdeshak: String, remark: String }],
      utsavSeva: [{ utsavName: String, department: String, roleType: String, skillDetails: String, santName: String, days: Number }],
    },

    // Step 6: Other (Talent, Achievement, Language)
    other: {
      talents: [{ talent: String, grade: String, detail: String, experience: String }],
      achievements: [{ category: String, otherAchievement: String, remarks: String }],
      preferredLanguage: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      languageProficiency: [
        {
          language: String,
          listening: { type: String, enum: ["Very Good", "Good", "Poor", "Very Poor"] },
          reading: { type: String, enum: ["Very Good", "Good", "Poor", "Very Poor"] },
          speaking: { type: String, enum: ["Very Good", "Good", "Poor", "Very Poor"] },
          writing: { type: String, enum: ["Very Good", "Good", "Poor", "Very Poor"] },
        },
      ],
    },
  },
  { timestamps: true }
);

export default mongoose.models.Sevak || mongoose.model("Sevak", SevakSchema);