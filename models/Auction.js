// models/Auction.js
import mongoose from 'mongoose'

const FarmerSubSchema = new mongoose.Schema(
  {
    name:          { type: String, required: true, trim: true },
    phone:         { type: String, required: true, trim: true },
    constituency:  { type: String, default: '', trim: true },
    ward:          { type: String, default: '', trim: true },
    goatsSupplied: { type: Number, required: true, min: 1 },

    // NEW: optional price per goat (used by sub-admin form / lot price)
    pricePerGoat:  { type: Number },

    // NEW: base64 PNG string captured from the signature canvas
    signature:     { type: String, default: '' },

    createdAt:     { type: Date, default: Date.now },
  },
  { _id: false }
)

// NEW: farmer upload link subdocument
const FarmerUploadLinkSchema = new mongoose.Schema(
  {
    // normalized digits only (e.g. 2547xxxxxxxx)
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    token: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'used', 'revoked'],
      default: 'pending',
    },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date },
  },
  { _id: false }
)

const AuctionSchema = new mongoose.Schema(
  {
    title:        { type: String, required: true, trim: true },
    description:  { type: String, default: '' },
    location:     { type: String, default: '' },

    startTime:    { type: Date,   required: true },
    endTime:      { type: Date,   required: true },

    reservePrice: { type: Number, default: 0 },

    items:        [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],

    totalGoatsSupplied: { type: Number, default: 0 },

    // existing farmer summary records
    farmers:            { type: [FarmerSubSchema], default: [] },

    // NEW: per-auction farmer upload links
    farmerUploadLinks:  { type: [FarmerUploadLinkSchema], default: [] },

    isActive:     { type: Boolean, default: true },

    externalLink:      { type: String, default: '', trim: true },
    externalLinkLabel: { type: String, default: '', trim: true },
  },
  { timestamps: true }
)

export default mongoose.models.Auction ||
  mongoose.model('Auction', AuctionSchema)
