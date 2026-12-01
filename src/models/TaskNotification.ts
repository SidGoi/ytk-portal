import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AssignedTaskFrequency } from "./AssignedTask";

export type TaskNotificationType =
  | "TASK_ASSIGNED"
  | "TASK_REMINDER"
  | "TASK_PASSED"
  | "TASK_UPDATED";

export interface ITaskNotification extends Document {
  recipientId: Types.ObjectId;
  taskId: Types.ObjectId | null;
  type: TaskNotificationType;
  title: string;
  message: string;
  eventName: string;
  frequency: AssignedTaskFrequency;
  actorName: string;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const TaskNotificationSchema = new Schema<ITaskNotification>(
  {
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: "AssignedTask",
      default: null,
    },
    type: {
      type: String,
      enum: ["TASK_ASSIGNED", "TASK_REMINDER", "TASK_PASSED", "TASK_UPDATED"],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    eventName: { type: String, default: "" },
    frequency: {
      type: String,
      enum: ["ONE_TIME", "DAILY", "WEEKLY"],
      default: "ONE_TIME",
    },
    actorName: { type: String, default: "" },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

TaskNotificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

const TaskNotification: Model<ITaskNotification> =
  mongoose.models.TaskNotification ||
  mongoose.model<ITaskNotification>("TaskNotification", TaskNotificationSchema);

export default TaskNotification;
