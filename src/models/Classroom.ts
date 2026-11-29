import mongoose, { Schema } from "mongoose";

const SeatSchema = new Schema(
  {
    seatId: { type: String, required: true }, // e.g., A1, A2, B1
    rowLabel: { type: String, required: true }, // A, B, C
    rowIndex: { type: Number, required: true },
    sectionIndex: { type: Number, required: true }, // Block / Aisle index (0, 1, 2...)
    seatIndexInRow: { type: Number, required: true },
    status: {
      type: String,
      enum: ["Available", "Reserved", "Blocked"],
      default: "Available",
    },
    isPinned: { type: Boolean, default: false },
    assignedRollNo: { type: Number, default: null },
    assignedSevakId: { type: Schema.Types.ObjectId, ref: "Sevak", default: null },
  },
  { _id: false }
);

const ClassroomLayoutSchema = new Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g., "Main Sabhagruh Hall"
    talimBatch: { type: String, required: true, index: true },
    notes: { type: String, default: "", trim: true },
    sectionsCount: { type: Number, required: true, min: 1, max: 6, default: 2 },
    rows: [
      {
        rowLabel: { type: String, required: true }, // A, B, C...
        sectionCounts: [{ type: Number, required: true }], // e.g., [4, 4, 4] for 3 blocks
      },
    ],
    seats: { type: [SeatSchema], default: [] },
    negativeRestrictions: { type: [[Number]], default: [] }, // e.g., [[1, 5, 18]]
    activeCriteria: { type: [String], default: [] },
    history: [
      {
        action: { type: String, required: true },
        updatedBy: { type: String, default: "Admin" },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

ClassroomLayoutSchema.index({ talimBatch: 1, createdAt: -1 });
ClassroomLayoutSchema.index({ talimBatch: 1, name: 1 });

if (mongoose.models.ClassroomLayout) {
  delete mongoose.models.ClassroomLayout;
}

export default mongoose.model("ClassroomLayout", ClassroomLayoutSchema);
