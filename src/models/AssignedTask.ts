import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export type AssignedTaskType = "TASK" | "EVENT_BASED";
export type AssignedTaskFrequency = "ONE_TIME" | "DAILY" | "WEEKLY";
export type AssignedTaskStatus = "PENDING" | "COMPLETED";

export interface ITaskPassEntry {
  fromUserId: Types.ObjectId | null;
  fromUserName: string;
  toUserId: Types.ObjectId;
  toUserName: string;
  byUserId: Types.ObjectId;
  byName: string;
  passedAt: Date;
  note?: string;
}

export interface IAssignedTask extends Document {
  taskType: AssignedTaskType;
  eventId: Types.ObjectId | null;
  eventName: string;
  frequency: AssignedTaskFrequency;
  refreshTimeIST: string;
  description: string;
  note: string;
  assignedTo: Types.ObjectId;
  assignedBy: Types.ObjectId;
  hasDeadline: boolean;
  deadlineAt: Date | null;
  status: AssignedTaskStatus;
  currentCycleKey: string;
  completedAt: Date | null;
  completedBy: Types.ObjectId | null;
  lastReminderAt: Date | null;
  passHistory: ITaskPassEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const TaskPassEntrySchema = new Schema<ITaskPassEntry>(
  {
    fromUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    fromUserName: { type: String, default: "" },
    toUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    toUserName: { type: String, default: "" },
    byUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    byName: { type: String, default: "" },
    passedAt: { type: Date, default: Date.now },
    note: { type: String, default: "" },
  },
  { _id: false }
);

const AssignedTaskSchema = new Schema<IAssignedTask>(
  {
    taskType: {
      type: String,
      enum: ["TASK", "EVENT_BASED"],
      default: "TASK",
      index: true,
    },
    eventId: {
      type: Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    eventName: { type: String, trim: true, default: "" },
    frequency: {
      type: String,
      enum: ["ONE_TIME", "DAILY", "WEEKLY"],
      default: "ONE_TIME",
      index: true,
    },
    refreshTimeIST: {
      type: String,
      trim: true,
      default: "04:00",
    },
    description: { type: String, required: true, trim: true },
    note: { type: String, trim: true, default: "" },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    hasDeadline: { type: Boolean, default: false },
    deadlineAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["PENDING", "COMPLETED"],
      default: "PENDING",
      index: true,
    },
    currentCycleKey: { type: String, required: true, index: true },
    completedAt: { type: Date, default: null },
    completedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lastReminderAt: { type: Date, default: null },
    passHistory: { type: [TaskPassEntrySchema], default: [] },
  },
  { timestamps: true }
);

AssignedTaskSchema.index({ assignedTo: 1, status: 1, createdAt: -1 });
AssignedTaskSchema.index({ frequency: 1, currentCycleKey: 1 });
AssignedTaskSchema.index({ taskType: 1, createdAt: -1 });

const AssignedTask: Model<IAssignedTask> =
  mongoose.models.AssignedTask ||
  mongoose.model<IAssignedTask>("AssignedTask", AssignedTaskSchema);

export default AssignedTask;
