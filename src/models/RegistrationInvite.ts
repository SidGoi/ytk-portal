import mongoose, { Schema } from "mongoose";

const RegistrationInviteSchema = new Schema(
  {
    token: { type: String, required: true, unique: true, index: true },
    talimBatch: { type: String, required: true, uppercase: true, trim: true, index: true },
    label: { type: String, default: "Self Registration Form", trim: true },
    isActive: { type: Boolean, default: true, index: true },
    expiresAt: { type: Date, default: null },
    maxUses: { type: Number, default: null, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    createdBy: { type: String, default: "" },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

RegistrationInviteSchema.index({ talimBatch: 1, createdAt: -1 });

if (mongoose.models.RegistrationInvite) {
  delete mongoose.models.RegistrationInvite;
}

export default mongoose.model("RegistrationInvite", RegistrationInviteSchema);
