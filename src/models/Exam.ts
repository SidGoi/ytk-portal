import mongoose, { Schema } from "mongoose";

// 1. Exam Master (Exam Type -> Exam Name)
const ExamMasterSchema = new Schema(
  {
    examType: { type: Schema.Types.ObjectId, ref: "MasterItem", required: true },
    examName: { type: String, required: true, trim: true }, // e.g., "Revision Test 1"
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// 2. Scheduled Exam & Marks Records
const ExamScheduleSchema = new Schema(
  {
    talimBatch: { type: String, required: true, index: true },
    examType: { type: Schema.Types.ObjectId, ref: "MasterItem", required: true },
    examMaster: { type: Schema.Types.ObjectId, ref: "ExamMaster", required: true },
    examDate: { type: Date, required: true },
    totalMarks: { type: Number, required: true, min: 1 },
    marksEntryStartDate: { type: Date, required: true, default: Date.now },
    numberOfDays: { type: Number, required: true, default: 7, min: 1 },
    marksEntryEndDate: { type: Date, required: true },
    remarks: { type: String, default: "" },
    marksEntries: [
      {
        sevakId: { type: Schema.Types.ObjectId, ref: "Sevak", required: true },
        rollNo: { type: Number, required: true },
        sevakName: { type: String, required: true },
        marks: { type: Number, default: 0 },
        status: { type: String, enum: ["Present", "Absent"], default: "Present" },
        remark: { type: String, default: "" },
      },
    ],
  },
  { timestamps: true }
);

if (mongoose.models.ExamMaster) {
  delete mongoose.models.ExamMaster;
}
if (mongoose.models.ExamSchedule) {
  delete mongoose.models.ExamSchedule;
}

export const ExamMaster = mongoose.model("ExamMaster", ExamMasterSchema);
export const ExamSchedule = mongoose.model("ExamSchedule", ExamScheduleSchema);