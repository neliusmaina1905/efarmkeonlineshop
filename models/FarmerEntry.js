// models/FarmerEntry.js
import mongoose from 'mongoose'

const { Schema } = mongoose

const FarmerEntrySchema = new Schema(
  {
    auction: {
      type: Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
      index: true,
    },

    // farmer details (never shown on public marketplace)
    farmerName: { type: String, required: true, trim: true },
    farmerPhone: { type: String, required: true, trim: true },
    constituency: { type: String, default: '', trim: true },
    ward: { type: String, default: '', trim: true },

    goatsSupplied: { type: Number, required: true, min: 1 },

    // who captured the record (optional but useful)
    createdByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
  },
  { timestamps: true }
)

export default mongoose.models.FarmerEntry ||
  mongoose.model('FarmerEntry', FarmerEntrySchema)
