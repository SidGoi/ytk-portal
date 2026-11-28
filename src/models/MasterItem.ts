import mongoose, { Schema, Document } from "mongoose";

export interface IMasterItem extends Document {
  category: string; // e.g., "TALIM_BATCH", "CITY_VILLAGE", "KSHETRA", "DEGREE", "SPECIALIZATION"
  name: string;
  nameGujarati?: string;
  parentId?: mongoose.Types.ObjectId | null; // For dependent dropdowns (Degree -> Specialization, City -> Area)
  metadata?: Record<string, any>; // Stores Kshetra mapping (Mandir, Nirdeshak, Sant Nirdeshak) or Pincode details
  isActive: boolean;
}

const MasterItemSchema = new Schema<IMasterItem>(
  {
    category: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    nameGujarati: { type: String, trim: true },
    parentId: { type: Schema.Types.ObjectId, ref: "MasterItem", default: null, index: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

MasterItemSchema.index({ category: 1, name: 1 }, { unique: true });

export default mongoose.models.MasterItem || mongoose.model<IMasterItem>("MasterItem", MasterItemSchema);