import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IPushSubscriptionDoc extends Document {
  userId: Types.ObjectId;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceType: "ios" | "android" | "desktop" | "unknown";
  userAgent: string;
  isActive: boolean;
  lastUsedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscriptionDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    endpoint: {
      type: String,
      required: true,
      unique: true,
    },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    deviceType: {
      type: String,
      enum: ["ios", "android", "desktop", "unknown"],
      default: "unknown",
    },
    userAgent: { type: String, default: "" },
    isActive: { type: Boolean, default: true, index: true },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

PushSubscriptionSchema.index({ userId: 1, isActive: 1 });

const PushSubscription: Model<IPushSubscriptionDoc> =
  mongoose.models.PushSubscription ||
  mongoose.model<IPushSubscriptionDoc>("PushSubscription", PushSubscriptionSchema);

export default PushSubscription;
