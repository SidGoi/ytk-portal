import mongoose, { Schema } from "mongoose";

const MasterItemSchema = new Schema(
  {
    category: { type: String, required: true, index: true }, // e.g. "TALIM_BATCH"
    name: { type: String, required: true, trim: true },      // e.g. "2026F", "2026S"
    parentId: { type: Schema.Types.ObjectId, ref: "MasterItem", default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },     // { year: 2026, batchOrder: "First" }
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

MasterItemSchema.index({ category: 1, name: 1 }, { unique: true });

export default mongoose.models.MasterItem || mongoose.model("MasterItem", MasterItemSchema);