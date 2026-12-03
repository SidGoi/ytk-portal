import mongoose, { Schema } from "mongoose";

export const AUDIT_ACTIONS = [
  "LOGIN",
  "LOGIN_FAILED",
  "LOGOUT",
  "CREATE",
  "UPDATE",
  "DELETE",
  "SECURITY",
] as const;

export const AUDIT_MODULES = [
  "AUTH",
  "SEVAKS",
  "BULK_PHOTOS",
  "ROOMS",
  "ROOM_ALLOCATION",
  "SEATING",
  "EXAMS",
  "GROUPS",
  "GROTH",
  "MASTERS",
  "BATCHES",
  "USERS",
  "REGISTRATION_LINKS",
  "SETTINGS",
  "AUDIT_LOGS",
  "TASKS",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type AuditModule = (typeof AUDIT_MODULES)[number];
export type AuditStatus = "SUCCESS" | "FAILED" | "DENIED";
export type AuditSeverity = "INFO" | "WARNING" | "CRITICAL";

const AuditLogSchema = new Schema(
  {
    actorId: { type: String, default: "", index: true },
    actorName: { type: String, required: true, trim: true },
    actorEmail: { type: String, default: "", lowercase: true, trim: true, index: true },
    actorRole: { type: String, default: "SYSTEM", trim: true },
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true,
      index: true,
    },
    module: {
      type: String,
      enum: AUDIT_MODULES,
      required: true,
      index: true,
    },
    targetId: { type: String, default: "" },
    targetLabel: { type: String, default: "", trim: true },
    talimBatch: { type: String, default: "", trim: true, index: true },
    description: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["SUCCESS", "FAILED", "DENIED"],
      default: "SUCCESS",
      index: true,
    },
    severity: {
      type: String,
      enum: ["INFO", "WARNING", "CRITICAL"],
      default: "INFO",
      index: true,
    },
    ipAddress: { type: String, default: "" },
    userAgent: { type: String, default: "" },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ module: 1, createdAt: -1 });
AuditLogSchema.index({ actorEmail: 1, createdAt: -1 });

if (mongoose.models.AuditLog) {
  delete mongoose.models.AuditLog;
}

export default mongoose.model("AuditLog", AuditLogSchema);
