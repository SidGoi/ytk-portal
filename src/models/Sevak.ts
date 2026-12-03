import mongoose, { Schema } from "mongoose";

const SevakSchema = new Schema(
  {
    ytkId: { type: String, required: true, unique: true, index: true },
    talimBatch: { type: String, required: true, index: true },
    rollNumber: { type: Number, required: true },
    status: {
      type: String,
      enum: ["Not Arrived", "Arrived", "Not Complete"],
      default: "Not Arrived",
    },
    availabilityStatus: {
      type: String,
      enum: ["Available", "Sick", "Unavailable"],
      default: "Available",
      index: true,
    },
    isPermanentlyInactive: { type: Boolean, default: false, index: true },
    inactivatedAt: { type: Date, default: null },
    inactiveReason: { type: String, default: "", trim: true },
    inactivatedBy: { type: String, default: "", trim: true },
    personal: {
      firstName: { type: String, required: true, trim: true },
      middleName: { type: String, required: true, trim: true },
      lastName: { type: String, required: true, trim: true },
      birthDate: { type: String, required: true },
      caste: { type: Schema.Types.Mixed },
      category: { type: Schema.Types.Mixed },
      bloodGroup: { type: Schema.Types.Mixed },
      gender: { type: String, default: "Male" },
      maritalStatus: { type: String, default: "SINGLE" },
      height: { type: Number },
      hasGoggles: { type: Boolean, default: false },
      sevakPhotoUrl: { type: String, default: "" },
      latestPhotoUrl: { type: String, default: "" },
    },
    addresses: {
      current: {
        address: { type: String, default: "" },
        cityVillage: { type: String, default: "" }, // Plain string from Location API
        cityArea: { type: String, default: "" },    // Plain string from Location API
        taluka: { type: String, default: "" },
        district: { type: String, default: "" },
        state: { type: String, default: "" },
        country: { type: String, default: "India" },
        pincode: { type: String, default: "" },
        kshetra: { type: Schema.Types.Mixed },
        santNirdeshak: { type: String, default: "" },
        nirdeshak: { type: String, default: "" },
        mandir: { type: String, default: "" },
      },
      isPermanentSameAsCurrent: { type: Boolean, default: true },
      isTalimSameAsCurrent: { type: Boolean, default: true },
      talimKshetra: { type: Schema.Types.Mixed },
      talimSantNirdeshak: { type: String, default: "" },
      talimNirdeshak: { type: String, default: "" },
      talimMandir: { type: String, default: "" },
      submittedFromKshetra: { type: Schema.Types.Mixed },
      submittedSantNirdeshak: { type: String, default: "" },
      submittedNirdeshak: { type: String, default: "" },
      submittedMandir: { type: String, default: "" },
    },
    referee: {
      name: { type: String, default: "" },
      cityVillage: { type: String, default: "" }, // Plain string from Location API
      countryCode: { type: String, default: "+91" },
      mobileNo: { type: String, default: "" },
    },
    inspiredBy: { type: Schema.Types.Mixed, default: {} },
    educations: { type: [Schema.Types.Mixed], default: [] },
    employments: { type: [Schema.Types.Mixed], default: [] },
    familyMembers: { type: [Schema.Types.Mixed], default: [] },
    contact: {
      primary: {
        countryCode: { type: String, default: "+91" },
        mobileNo: { type: String, default: "" },
        email: { type: String, default: "" },
        whatsappCountryCode: { type: String, default: "+91" },
        whatsapp: { type: String, default: "" },
      },
      secondary: {
        countryCode: { type: String, default: "+91" },
        mobileNo: { type: String, default: "" },
        email: { type: String, default: "" },
        whatsappCountryCode: { type: String, default: "+91" },
        whatsapp: { type: String, default: "" },
      },
    },
    satsang: { type: Schema.Types.Mixed, default: {} },
    other: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

SevakSchema.index({ talimBatch: 1, rollNumber: 1 }, { unique: true });
SevakSchema.index({ talimBatch: 1, status: 1 });
SevakSchema.index({ talimBatch: 1, availabilityStatus: 1 });
SevakSchema.index({ talimBatch: 1, isPermanentlyInactive: 1 });
SevakSchema.index({ talimBatch: 1, "personal.firstName": 1, rollNumber: 1 });
SevakSchema.index({ "contact.primary.mobileNo": 1 });
SevakSchema.index({
  talimBatch: 1,
  "addresses.current.cityVillage": 1,
  "addresses.current.cityArea": 1,
});
SevakSchema.index({ talimBatch: 1, createdAt: -1 });

// Delete cached model in dev so schema updates apply immediately without stale ObjectId paths
if (mongoose.models.Sevak) {
  delete mongoose.models.Sevak;
}

export default mongoose.model("Sevak", SevakSchema);