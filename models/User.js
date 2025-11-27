// models/User.js
import mongoose from 'mongoose'

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },

    // NEW: phone (optional)
    phone: {
      type: String,
      default: null,
      trim: true,
    },

    // NEW: role so we can distinguish admin / subadmin / normal user
    role: {
      type: String,
      enum: ['admin', 'subadmin', 'user'],
      default: 'user',
      index: true,
    },
  },
  {
    timestamps: true,
  }
)

export default mongoose.models.User ||
  mongoose.model('User', UserSchema)
