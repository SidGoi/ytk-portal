import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AssignedTaskFrequency, AssignedTaskType } from "./AssignedTask";

export type TaskCycleLogStatus = "COMPLETED" | "NOT_COMPLETED";

export interface ITaskCycleLog extends Document {
  taskId: Types.ObjectId;
  assignedTo: Types.ObjectId;
  assignedToName: string;
  taskType: AssignedTaskType;
  eventName: string;
  frequency: AssignedTaskFrequency;
  description: string;
  cycleKey: string;
  cycleDateLabel: string;
  status: TaskCycleLogStatus;
  completedAt: Date | null;
  deadlineAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const TaskCycleLogSchema = new Schema<ITaskCycleLog>(
  {
    taskId: {
      type: Schema.Types.ObjectId,
      ref: "AssignedTask",
      required: true,
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    assignedToName: { type: String, default: "" },
    taskType: {
      type: String,
      enum: ["TASK", "EVENT_BASED"],
      default: "TASK",
    },
    eventName: { type: String, default: "" },
    frequency: {
      type: String,
      enum: ["ONE_TIME", "DAILY", "WEEKLY"],
      required: true,
    },
    description: { type: String, required: true, trim: true },
    cycleKey: { type: String, required: true, index: true },
    cycleDateLabel: { type: String, required: true },
    status: {
      type: String,
      enum: ["COMPLETED", "NOT_COMPLETED"],
      required: true,
      index: true,
    },
    completedAt: { type: Date, default: null },
    deadlineAt: { type: Date, default: null },
  },
  { timestamps: true }
);

TaskCycleLogSchema.index({ taskId: 1, cycleKey: 1 }, { unique: true });
TaskCycleLogSchema.index({ assignedTo: 1, status: 1, cycleKey: -1 });

const TaskCycleLog: Model<ITaskCycleLog> =
  mongoose.models.TaskCycleLog ||
  mongoose.model<ITaskCycleLog>("TaskCycleLog", TaskCycleLogSchema);

export default TaskCycleLog;
