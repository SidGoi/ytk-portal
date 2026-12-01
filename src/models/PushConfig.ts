import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IPushConfig extends Document {
  key: string;
  publicKey: string;
  privateKey: string;
  subject: string;
  createdAt: Date;
  updatedAt: Date;
}

const PushConfigSchema = new Schema<IPushConfig>(
  {
    key: { type: String, required: true, unique: true, default: "YTK_VAPID" },
    publicKey: { type: String, required: true },
    privateKey: { type: String, required: true },
    subject: { type: String, required: true, default: "mailto:admin@ytkportal.local" },
  },
  { timestamps: true }
);

const PushConfig: Model<IPushConfig> =
  mongoose.models.PushConfig ||
  mongoose.model<IPushConfig>("PushConfig", PushConfigSchema);

export default PushConfig;
