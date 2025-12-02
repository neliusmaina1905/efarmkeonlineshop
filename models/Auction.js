// models/Auction.js
import mongoose from 'mongoose'

const RevenuePortionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['percent', 'flat'],
      default: 'percent',
    },
    value: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
)

const RevenueConfigSchema = new mongoose.Schema(
  {
    county: {
      type: RevenuePortionSchema,
      default: () => ({
        type: 'percent',
        value: 11, // 11% to county
      }),
    },
    platform: {
      type: RevenuePortionSchema,
      default: () => ({
        type: 'percent',
        value: 4, // 4% to website
      }),
    },
  },
  { _id: false }
)

const FarmerSubSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    constituency: { type: String, default: '', trim: true },
    ward: { type: String, default: '', trim: true },
    goatsSupplied: { type: Number, required: true, min: 1 },

    // optional price per goat (used by sub-admin form / lot price)
    pricePerGoat: { type: Number },

    // base64 PNG string captured from the signature canvas
    signature: { type: String, default: '' },

    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
)

// Farmer-upload link used for WhatsApp/SMS invites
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
      unique: true, // unique per collection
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
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    location: { type: String, default: '' },

    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },

    reservePrice: { type: Number, default: 0 },

    items: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],

    totalGoatsSupplied: { type: Number, default: 0 },

    // existing farmer summary records
    farmers: { type: [FarmerSubSchema], default: [] },

    // per-auction farmer upload links
    farmerUploadLinks: { type: [FarmerUploadLinkSchema], default: [] },

    // ✅ NEW: revenue split config (county + platform)
    revenueConfig: {
      type: RevenueConfigSchema,
      default: () => ({
        county: { type: 'percent', value: 11 },
        platform: { type: 'percent', value: 4 },
      }),
    },

    isActive: { type: Boolean, default: true },

    externalLink: { type: String, default: '', trim: true },
    externalLinkLabel: { type: String, default: '', trim: true },
  },
  { timestamps: true }
)

export default mongoose.models.Auction ||
  mongoose.model('Auction', AuctionSchema)
