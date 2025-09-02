const mongoose = require("mongoose");

// Define user schema
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true
  },
  role: {
    type: String,
    default: "user",
    enum: ["user", "admin"]
  },
  department: {
    type: String,
    trim: true
  },
  position: {
    type: String,
    trim: true
  },
  phone: {
    type: String,
    trim: true
  },
  address: {
    type: String,
    trim: true
  },
  blocked: {
    type: Boolean,
    default: false
  },
  hourlyRate: {
    type: Number,
    default: 0,
    min: 0
  }
}, {
  timestamps: true // Automatically adds createdAt & updatedAt
});

// Export the model
module.exports = mongoose.model("User", userSchema);
