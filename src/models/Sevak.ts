import mongoose, { Schema } from "mongoose";

const SevakSchema = new Schema(
  {
    ytkId: { type: String, required: true, unique: true, index: true }, // e.g., YTK2026F001
    talimBatch: { type: String, required: true, index: true },          // e.g., "2026F"
    status: {
      type: String,
      enum: ["Not Arrived", "Arrived", "Not Complete"],
      default: "Not Arrived",
    },
    personal: {
      firstName: { type: String, required: true, trim: true },
      middleName: { type: String, required: true, trim: true },
      lastName: { type: String, required: true, trim: true },
      birthDate: { type: String, required: true },
      caste: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      category: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      bloodGroup: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      gender: { type: String, default: "Male" },
      maritalStatus: { type: String, default: "SINGLE" },
      height: { type: Number },
      lensNumber: { type: Number, default: 0 },
      sevakPhotoUrl: { type: String, default: "" },
      latestPhotoUrl: { type: String, default: "" },
    },
    addresses: {
      current: {
        address: { type: String, default: "" },
        cityVillage: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        cityArea: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        taluka: { type: String, default: "" },
        district: { type: String, default: "" },
        state: { type: String, default: "" },
        country: { type: String, default: "India" },
        pincode: { type: String, default: "" },
        kshetra: { type: Schema.Types.ObjectId, ref: "MasterItem" },
        santNirdeshak: { type: String, default: "" },
        nirdeshak: { type: String, default: "" },
        mandir: { type: String, default: "" },
      },
      isPermanentSameAsCurrent: { type: Boolean, default: true },
      isTalimSameAsCurrent: { type: Boolean, default: true },
      talimKshetra: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      talimSantNirdeshak: { type: String, default: "" },
      talimNirdeshak: { type: String, default: "" },
      talimMandir: { type: String, default: "" },
      submittedFromKshetra: { type: Schema.Types.ObjectId, ref: "MasterItem" },
      submittedSantNirdeshak: { type: String, default: "" },
      submittedNirdeshak: { type: String, default: "" },
      submittedMandir: { type: String, default: "" },
    },
    referee: {
      name: { type: String, default: "" },
      cityVillage: { type: Schema.Types.ObjectId, ref: "MasterItem" },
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
        whatsapp: { type: String, default: "" },
      },
      secondary: {
        countryCode: { type: String, default: "+91" },
        mobileNo: { type: String, default: "" },
        email: { type: String, default: "" },
        whatsapp: { type: String, default: "" },
      },
    },
    satsang: { type: Schema.Types.Mixed, default: {} },
    other: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export default mongoose.models.Sevak || mongoose.model("Sevak", SevakSchema);