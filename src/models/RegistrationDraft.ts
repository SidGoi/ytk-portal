import mongoose, { Schema } from "mongoose";

export interface IRegistrationDraft {
  talimBatch: string;
  step: number;
  label: string;
  formData: Record<string, unknown>;
  createdById?: string;
  createdByName?: string;
  createdByEmail?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const RegistrationDraftSchema = new Schema<IRegistrationDraft>(
  {
    talimBatch: { type: String, default: "", trim: true, uppercase: true, index: true },
    step: { type: Number, default: 0, min: 0, max: 5 },
    label: { type: String, default: "Untitled Draft", trim: true },
    formData: { type: Schema.Types.Mixed, required: true, default: {} },
    createdById: { type: String, default: "", index: true },
    createdByName: { type: String, default: "", trim: true },
    createdByEmail: { type: String, default: "", trim: true, lowercase: true },
  },
  { timestamps: true }
);

RegistrationDraftSchema.index({ updatedAt: -1 });

export default mongoose.models.RegistrationDraft ||
  mongoose.model<IRegistrationDraft>("RegistrationDraft", RegistrationDraftSchema);
