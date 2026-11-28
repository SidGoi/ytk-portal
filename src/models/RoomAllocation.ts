import mongoose, { Schema } from "mongoose";

// 1. Active Room Allocation
const RoomAllocationSchema = new Schema(
  {
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true, unique: true },
    roomId: { type: Schema.Types.ObjectId, ref: "Room", required: true, index: true },
    roomNumber: { type: String, required: true },
    sleepingType: { type: String, enum: ["Bed", "Bedding"], required: true },
    allocationType: { type: String, enum: ["Manual", "Automatic"], required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    durationLabel: { type: String, required: true }, // e.g., "15 Days", "1 Month", "2 Months", "Custom"
    criteriaUsed: [{ type: String }],
    allocatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

// 2. Complete Room Allocation History Log
const RoomAllocationHistorySchema = new Schema(
  {
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true, index: true },
    sevakName: { type: String, required: true },
    sevakYtkId: { type: String, required: true },
    roomNumber: { type: String, required: true },
    sleepingType: { type: String, enum: ["Bed", "Bedding"], required: true },
    allocationType: { type: String, enum: ["Manual", "Automatic"], required: true },
    allocationDate: { type: Date, default: Date.now },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    duration: { type: String, required: true },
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

export const RoomAllocation =
  mongoose.models.RoomAllocation || mongoose.model("RoomAllocation", RoomAllocationSchema);
export const RoomAllocationHistory =
  mongoose.models.RoomAllocationHistory || mongoose.model("RoomAllocationHistory", RoomAllocationHistorySchema);
export const RoomLeaderHistory =
  mongoose.models.RoomLeaderHistory || mongoose.model("RoomLeaderHistory", RoomLeaderHistorySchema);