import mongoose, { Schema } from "mongoose";

const UserSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ["SUPER_ADMIN", "ADMIN", "OPERATOR"],
      default: "ADMIN",
    },
    isActive: { type: Boolean, default: true },
    isPermanent: { type: Boolean, default: false },
    permissions: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

if (mongoose.models.User) {
  delete mongoose.models.User;
}

export default mongoose.model("User", UserSchema);