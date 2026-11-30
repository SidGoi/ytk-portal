import mongoose, { Schema } from "mongoose";

// 1. Active Room Allocation
const RoomAllocationSchema = new Schema(
  {
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true, unique: true },
    talimBatch: { type: String, default: "", index: true },
    roomId: { type: Schema.Types.ObjectId, ref: "Room", required: true, index: true },
    roomNumber: { type: String, required: true },
    sleepingType: { type: String, enum: ["Bed", "Bedding"], required: true },
    vyavasthaNumber: { type: Number, min: 1, default: null },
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

// 3. Active Room Leader & Leader History
const RoomLeaderHistorySchema = new Schema(
  {
    roomId: { type: Schema.Types.ObjectId, ref: "Room", required: true, index: true },
    roomNumber: { type: String, required: true },
    talimBatch: { type: String, default: "", index: true },
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true },
    sevakName: { type: String, required: true },
    sevakYtkId: { type: String, required: true },
    previousLeaderName: { type: String, default: "" },
    assignmentDate: { type: Date, default: Date.now },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, default: null },
    isActive: { type: Boolean, default: true, index: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

if (mongoose.models.RoomAllocation) delete mongoose.models.RoomAllocation;
if (mongoose.models.RoomAllocationHistory) delete mongoose.models.RoomAllocationHistory;
if (mongoose.models.RoomLeaderHistory) delete mongoose.models.RoomLeaderHistory;

export const RoomAllocation = mongoose.model("RoomAllocation", RoomAllocationSchema);
export const RoomAllocationHistory = mongoose.model(
  "RoomAllocationHistory",
  RoomAllocationHistorySchema
);
export const RoomLeaderHistory = mongoose.model(
  "RoomLeaderHistory",
  RoomLeaderHistorySchema
);
