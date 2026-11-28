import mongoose, { Schema } from "mongoose";

const RoomSchema = new Schema(
  {
    roomConfiguration: { type: String, trim: true }, // Room Envision / Configuration
    floor: { type: String, required: true, trim: true },
    side: { type: String, trim: true }, // Left Wing / Right Wing
    leftWing: { type: String, trim: true },
    rightWing: { type: String, trim: true },
    roomNumber: { type: String, required: true, unique: true, trim: true },
    roomOccupancy: { type: Number, required: true, min: 1 },
    bedCount: { type: Number, required: true, min: 0, default: 0 },
    beddingCount: { type: Number, required: true, min: 0, default: 0 },
    totalSleepingCapacity: { type: Number, required: true, min: 1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

RoomSchema.pre("validate", function () {
  this.totalSleepingCapacity = (this.bedCount || 0) + (this.beddingCount || 0);
});

export default mongoose.models.Room || mongoose.model("Room", RoomSchema);