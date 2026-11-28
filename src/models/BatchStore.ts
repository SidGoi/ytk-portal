import mongoose, { Schema } from "mongoose";

export interface BatchItem {
  code: string;
  year: number;
  term: "F" | "S";
  createdAt: Date;
}

const BatchItemSchema = new Schema<BatchItem>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    year: { type: Number, required: true },
    term: { type: String, enum: ["F", "S"], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const BatchStoreSchema = new Schema(
  {
    key: { type: String, default: "YTK_BATCHES", unique: true },
    items: { type: [BatchItemSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.models.BatchStore ||
  mongoose.model("BatchStore", BatchStoreSchema);