// models/SubadminInvite.js
import mongoose from 'mongoose'

const SubadminInviteSchema = new mongoose.Schema(
  {
    email: { type: String, required: true },
    token: { type: String, required: true, unique: true },
    role:  { type: String, default: 'subadmin' },
    used:  { type: Boolean, default: false },
  },
  { timestamps: true }
)

export default mongoose.models.SubadminInvite ||
  mongoose.model('SubadminInvite', SubadminInviteSchema)
