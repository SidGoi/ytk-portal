import mongoose, { Schema } from "mongoose";

export interface IMasterValue {
  _id: mongoose.Types.ObjectId;
  name: string;
  normalizedName: string;
  code?: string;
  parentId?: mongoose.Types.ObjectId | null;
  metadata?: Record<string, unknown>;
  isActive: boolean;
  sortOrder: number;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IMasterCategory {
  _id: mongoose.Types.ObjectId;
  categoryKey: string;
  category?: string;
  items: IMasterValue[];
  createdAt?: Date;
  updatedAt?: Date;
}

const MasterValueSchema = new Schema<IMasterValue>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedName: {
      type: String,
      lowercase: true,
      trim: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    parentId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    createdBy: {
      type: String,
      default: "",
    },
    updatedBy: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

const MasterItemSchema = new Schema<IMasterCategory>(
  {
    categoryKey: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    // Kept in sync with categoryKey for readability/compatibility
    category: {
      type: String,
      uppercase: true,
      trim: true,
      index: true,
    },
    items: {
      type: [MasterValueSchema],
      default: [],
    },
  },
  { timestamps: true }
);

MasterItemSchema.pre("validate", function () {
  const key = (this.categoryKey || this.category || "").trim().toUpperCase();
  if (key) {
    this.categoryKey = key;
    this.category = key;
  }
  if (Array.isArray(this.items)) {
    for (const item of this.items) {
      if (item.name) {
        item.name = item.name.trim();
        item.normalizedName = item.name.toLowerCase();
      }
      if (typeof item.code === "string") {
        item.code = item.code.trim().toUpperCase();
      }
    }
  }
});

if (process.env.NODE_ENV !== "production" && mongoose.models.MasterItem) {
  delete mongoose.models.MasterItem;
}

export default mongoose.models.MasterItem ||
  mongoose.model<IMasterCategory>("MasterItem", MasterItemSchema);
