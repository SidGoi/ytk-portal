import mongoose, { Schema } from "mongoose";

export const GROWTH_CATEGORIES = [
  "Prasang",
  "Gun",
  "Skill",
  "Vishesh Seva",
] as const;

export type GrowthCategory = (typeof GROWTH_CATEGORIES)[number];

export const GROWTH_LEVELS = ["Good", "Notable", "Exemplary"] as const;
export type GrowthLevel = (typeof GROWTH_LEVELS)[number];

const SevakGrowthSchema = new Schema(
  {
    sevakId: {
      type: Schema.Types.ObjectId,
      ref: "Sevak",
      required: true,
      index: true,
    },
    talimBatch: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    category: {
      type: String,
      enum: GROWTH_CATEGORIES,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    level: {
      type: String,
      enum: GROWTH_LEVELS,
      default: "Notable",
    },
    eventDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    recordedById: { type: String, default: "" },
    recordedByName: { type: String, default: "" },
    recordedByEmail: { type: String, default: "" },
  },
  { timestamps: true }
);

SevakGrowthSchema.index({ talimBatch: 1, eventDate: -1, createdAt: -1 });
SevakGrowthSchema.index({ sevakId: 1, category: 1, eventDate: -1 });

if (mongoose.models.SevakGrowth) {
  delete mongoose.models.SevakGrowth;
}

export default mongoose.model("SevakGrowth", SevakGrowthSchema);
