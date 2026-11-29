import mongoose, { Schema } from "mongoose";

// 1. Exam Master (Optional category/template catalog)
const ExamMasterSchema = new Schema(
  {
    examType: { type: Schema.Types.ObjectId, ref: "MasterItem", required: true },
    examName: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const MarkEntrySubSchema = new Schema(
  {
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true },
    ytkId: { type: String, default: "" },
    rollNo: { type: Number, required: true },
    sevakName: { type: String, required: true },
    city: { type: String, default: "" },
    marks: { type: Number, default: 0, min: 0 },
    percentage: { type: Number, default: 0 },
    grade: { type: String, default: "-" },
    result: {
      type: String,
      enum: ["Pass", "Fail", "Absent", "Pending"],
      default: "Pending",
    },
    status: { type: String, enum: ["Present", "Absent"], default: "Present" },
    remark: { type: String, default: "" },
  },
  { _id: false }
);

const ExamSummarySubSchema = new Schema(
  {
    totalStudents: { type: Number, default: 0 },
    appearedCount: { type: Number, default: 0 },
    absentCount: { type: Number, default: 0 },
    passedCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    passPercentage: { type: Number, default: 0 },
    highestMarks: { type: Number, default: 0 },
    lowestMarks: { type: Number, default: 0 },
    averageMarks: { type: Number, default: 0 },
  },
  { _id: false }
);

// 2. Exam Definition, Completion Lifecycle, Summary & Embedded Roster Marks
const ExamScheduleSchema = new Schema(
  {
    talimBatch: { type: String, required: true, index: true },
    examName: { type: String, required: true, trim: true },
    examType: { type: Schema.Types.ObjectId, ref: "MasterItem", default: null },
    examMaster: { type: Schema.Types.ObjectId, ref: "ExamMaster", default: null },
    examDate: { type: Date, required: true, index: true },
    totalMarks: { type: Number, required: true, min: 1 },
    passingMarks: { type: Number, required: true, min: 0, default: 35 },
    status: {
      type: String,
      enum: ["Scheduled", "Completed"],
      default: "Scheduled",
      index: true,
    },
    completedAt: { type: Date, default: null },
    marksSavedAt: { type: Date, default: null },
    marksUpdatedBy: { type: String, default: "" },
    marksEntryStartDate: { type: Date, default: Date.now },
    numberOfDays: { type: Number, default: 365, min: 1 },
    marksEntryEndDate: { type: Date, default: () => new Date(Date.now() + 365 * 86400000) },
    remarks: { type: String, default: "", trim: true },
    summary: { type: ExamSummarySubSchema, default: () => ({}) },
    marksEntries: { type: [MarkEntrySubSchema], default: [] },
  },
  { timestamps: true }
);

ExamScheduleSchema.index({ talimBatch: 1, examDate: -1 });
ExamScheduleSchema.index({ talimBatch: 1, examName: 1, examDate: 1 });

// 3. Normalized Student-Level Exam Marks Collection (queryable per student or per exam)
const ExamMarkSchema = new Schema(
  {
    examId: { type: Schema.Types.ObjectId, ref: "ExamSchedule", required: true, index: true },
    talimBatch: { type: String, required: true, index: true },
    examName: { type: String, required: true },
    examDate: { type: Date, required: true },
    sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true, index: true },
    ytkId: { type: String, default: "" },
    rollNo: { type: Number, required: true },
    sevakName: { type: String, required: true },
    maxMarks: { type: Number, required: true },
    passingMarks: { type: Number, required: true },
    marksObtained: { type: Number, default: 0, min: 0 },
    percentage: { type: Number, default: 0 },
    grade: { type: String, default: "-" },
    status: { type: String, enum: ["Present", "Absent"], default: "Present" },
    result: {
      type: String,
      enum: ["Pass", "Fail", "Absent", "Pending"],
      default: "Pending",
    },
    remark: { type: String, default: "", trim: true },
    enteredBy: { type: String, default: "" },
  },
  { timestamps: true }
);

ExamMarkSchema.index({ examId: 1, sevakId: 1 }, { unique: true });
ExamMarkSchema.index({ talimBatch: 1, sevakId: 1 });

if (mongoose.models.ExamMaster) {
  delete mongoose.models.ExamMaster;
}
if (mongoose.models.ExamSchedule) {
  delete mongoose.models.ExamSchedule;
}
if (mongoose.models.ExamMark) {
  delete mongoose.models.ExamMark;
}

export const ExamMaster = mongoose.model("ExamMaster", ExamMasterSchema);
export const ExamSchedule = mongoose.model("ExamSchedule", ExamScheduleSchema);
export const ExamMark = mongoose.model("ExamMark", ExamMarkSchema);
