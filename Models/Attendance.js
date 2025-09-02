const mongoose = require("mongoose");

const AttendanceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  date: { type: String, required: true },
  status: {
    type: String,
    enum: ["present", "absent", "leave", "late"],
    default: "present",
  },
  checkInTime: { type: String, default: null }, // Format: "HH:MM"
  checkOutTime: { type: String, default: null }, // Format: "HH:MM"
  isLate: { type: Boolean, default: false },
  lateMinutes: { type: Number, default: 0 }, // Minutes late
  notes: { type: String, default: "" }, // User notes
  createdBy: { type: String, default: "admin" }, // Who created the record
  createdAt: { type: Date, default: Date.now() }, // When record was created
  editedAt: { type: Date, default: null }, // When record was last edited
  editedBy: { type: String, default: null }, // Who last edited the record
  originalStatus: { type: String, default: null }, // Track original status for audit
}, {
  timestamps: true
});

// Index for efficient queries
AttendanceSchema.index({ userId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("Attendance", AttendanceSchema);