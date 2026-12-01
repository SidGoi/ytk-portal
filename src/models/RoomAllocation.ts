import mongoose, { Schema } from "mongoose";

// 1. Active Room Allocation (includes current Room Leader flag)
const RoomAllocationSchema = new Schema(
  {
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true, unique: true },
    talimBatch: { type: String, default: "", index: true },
    roomId: { type: Schema.Types.ObjectId, ref: "Room", required: true, index: true },
    roomNumber: { type: String, required: true },
    sleepingType: { type: String, enum: ["Bed", "Bedding"], required: true },
    vyavasthaNumber: { type: Number, min: 1, default: null },
    isLeader: { type: Boolean, default: false },
    allocationType: { type: String, enum: ["Manual", "Automatic"], required: true },
    startDate: { type: Date },
    endDate: { type: Date },
    durationLabel: { type: String, default: "" },
    criteriaUsed: [{ type: String }],
    allocatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

// 2. Complete Room Allocation History Log
const RoomAllocationHistorySchema = new Schema(
  {
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true, index: true },
    talimBatch: { type: String, default: "", index: true },
    sevakName: { type: String, required: true },
    sevakYtkId: { type: String, required: true },
    roomNumber: { type: String, required: true },
    sleepingType: { type: String, enum: ["Bed", "Bedding"], required: true },
    previousVyavasthaNumber: { type: Number, default: null },
    newVyavasthaNumber: { type: Number, default: null },
    allocationType: { type: String, enum: ["Manual", "Automatic"], required: true },
    allocationDate: { type: Date, default: Date.now },
    startDate: { type: Date },
    endDate: { type: Date },
    duration: { type: String, default: "" },
    previousRoom: { type: String, default: "" },
    previousSleepingType: { type: String, default: "" },
    newRoom: { type: String, required: true },
    newSleepingType: { type: String, required: true },
    criteriaUsed: [{ type: String }],
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

if (mongoose.models.RoomAllocation) delete mongoose.models.RoomAllocation;
if (mongoose.models.RoomAllocationHistory) delete mongoose.models.RoomAllocationHistory;

export const RoomAllocation = mongoose.model("RoomAllocation", RoomAllocationSchema);
export const RoomAllocationHistory = mongoose.model(
  "RoomAllocationHistory",
  RoomAllocationHistorySchema
);
