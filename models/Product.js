// models/Product.js
import mongoose from 'mongoose'

const FarmerUploadSchema = new mongoose.Schema(
  {
    imageUrl:   { type: String, required: true },
    phone:      { type: String },
    uploadedAt: { type: Date, default: Date.now },
    approved:   { type: Boolean, default: false }, // ✅ new field
  },
  { _id: false }
)

const ProductSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true },
    description: { type: String, default: '' },
    price:       { type: Number, required: true },
    quantity:    { type: Number, required: true, default: 0 },

    gender: {
      type: String,
      enum: ['Buck', 'Doe', 'Mixed'],
      default: 'Mixed',
    },
    ageRange: {
      type: String,
      enum: ['1-6 months', '7-12 months', '13-24 months', '25+ months'],
      default: '13-24 months',
    },

    images: { type: [String], default: [] },
    video:  { type: String, default: null },

    source: {
      type: String,
      enum: ['catalog', 'auction'],
      default: 'catalog',
      index: true,
    },

    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      default: null,
      index: true,
    },

    approved: {
      type: Boolean,
      default: true,
      index: true,
    },

    reservedUntil: { type: Date, default: null },
    sold:          { type: Boolean, default: false },

    farmer: {
      name:          { type: String },
      phone:         { type: String },
      constituency:  { type: String },
      ward:          { type: String },
      goatsSupplied: { type: Number },
    },

    // ✅ log of extra photos from farmers, each with its own approved flag
    farmerUploads: { type: [FarmerUploadSchema], default: [] },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
)

export default mongoose.models.Product ||
  mongoose.model('Product', ProductSchema)
