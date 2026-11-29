import mongoose, { Schema } from "mongoose";

const GroupMemberSchema = new Schema(
  {
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true },
    rollNo: { type: Number, required: true },
    ytkId: { type: String, required: true },
    fullName: { type: String, required: true },
    city: { type: String, default: "" },
    kshetra: { type: String, default: "" },
    roomNumber: { type: String, default: "" },
    seatId: { type: String, default: "" },
    preferredLanguage: { type: String, default: "" },
  },
  { _id: false }
);

const GeneratedGroupSchema = new Schema(
  {
    groupNumber: { type: Number, required: true },
    groupTitle: { type: String, required: true }, // e.g., "Ravi Sabha - Group 1"
    capacity: { type: Number, required: true },
    isActive: { type: Boolean, default: true },
    members: [GroupMemberSchema],
  },
  { _id: false }
);

const GroupSessionSchema = new Schema(
  {
    talimBatch: { type: String, required: true, index: true },
    groupNameMaster: { type: Schema.Types.ObjectId, ref: "MasterItem", required: true },
    groupBaseName: { type: String, required: true },
    maxMembersPerGroup: { type: Number, required: true, min: 1 },
    generatedAt: { type: Date, default: Date.now },
    negativeConstraints: [[{ type: Number }]], // Roll numbers that must never land together
    criteriaConfig: {
      sequentialOverride: { type: Boolean, default: false },
      avoidSequentialRolls: { type: Boolean, default: true },
      diversifyRoom: { type: Boolean, default: false },
      diversifySeating: { type: Boolean, default: false },
      diversifyArea: { type: Boolean, default: false },
      diversifyExamMarks: { type: Boolean, default: false },
      diversifyRaviSabha: { type: Boolean, default: false },
      diversifyChhatralaya: { type: Boolean, default: false },
      historyMode: {
        type: String,
        enum: ["NONE", "STRICT", "FLEXIBLE"],
        default: "NONE",
      },
      flexibleOverlapLimit: { type: Number, default: 2 },
      matchPreferredLanguage: { type: Boolean, default: false },
    },
    groups: [GeneratedGroupSchema],
    auditLog: [
      {
        action: { type: String, required: true },
        performedBy: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

if (mongoose.models.GroupSession) {
  delete mongoose.models.GroupSession;
}

export default mongoose.model("GroupSession", GroupSessionSchema);