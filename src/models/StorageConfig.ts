import mongoose, { Schema } from "mongoose";

export interface IStorageConfig {
  key: string;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  updatedByName?: string;
  updatedByEmail?: string;
  updatedAt?: Date;
  createdAt?: Date;
}

const StorageConfigSchema = new Schema<IStorageConfig>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "CLOUDINARY",
      trim: true,
      uppercase: true,
    },
    cloudName: { type: String, required: true, trim: true },
    apiKey: { type: String, required: true, trim: true },
    apiSecret: { type: String, required: true, trim: true },
    updatedByName: { type: String, default: "", trim: true },
    updatedByEmail: { type: String, default: "", trim: true, lowercase: true },
  },
  { timestamps: true }
);

export default mongoose.models.StorageConfig ||
  mongoose.model<IStorageConfig>("StorageConfig", StorageConfigSchema);
