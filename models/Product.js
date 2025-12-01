// models/Product.js
import mongoose from 'mongoose'

const ProductSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true },
    description: { type: String, default: '' },
    price:       { type: Number, required: true },

    // stock count
    quantity:    { type: Number, required: true, default: 0 },

    // 🔹 NOT required any more, give a safe default so auction lots pass validation
    gender: {
      type: String,
      enum: ['Buck', 'Doe', 'Mixed'],
      default: 'Mixed',
    },

    // 🔹 Also not required; use a generic default
    ageRange: {
      type: String,
      enum: ['1-6 months', '7-12 months', '13-24 months', '25+ months'],
      default: '13-24 months',
    },

    images: { type: [String], default: [] }, // array of image URLs
    video:  { type: String, default: null }, // optional video URL

    // catalog vs auction products
    source: {
      type: String,
      enum: ['catalog', 'auction'],
      default: 'catalog',
      index: true,
    },

    // 🔹 Link to an auction (so lots belong to an auction)
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      default: null,
      index: true,
    },

    // 🔹 Admin approval flag (farmer lots start as false)
    approved: {
      type: Boolean,
      default: true, // normal products visible by default
      index: true,
    },

    reservedUntil: { type: Date, default: null },
    sold:          { type: Boolean, default: false },

    // farmer details captured at the auction
    farmer: {
      name:          { type: String },   // farmer full name
      phone:         { type: String },   // M-Pesa phone
      constituency:  { type: String },
      ward:          { type: String },
      goatsSupplied: { type: Number },   // often same as quantity
    },

    // which user (admin / sub-admin) created this product
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true } // adds createdAt & updatedAt automatically
)

export default mongoose.models.Product ||
  mongoose.model('Product', ProductSchema)
