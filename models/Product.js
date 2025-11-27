// models/Product.js
import mongoose from 'mongoose'

const ProductSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true },
    description: { type: String, default: '' },
    price:       { type: Number, required: true },
    quantity:    { type: Number, required: true, default: 0 }, // stock count
    gender:      { type: String, required: true, enum: ['Buck', 'Doe'] },
    ageRange: {
      type: String,
      required: true,
      enum: ['1-6 months', '7-12 months', '13-24 months', '25+ months'],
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

    // 🔗 NEW: which auction this product/lot belongs to (if any)
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      default: null,
      index: true,
    },

    reservedUntil: { type: Date, default: null },
    sold:          { type: Boolean, default: false },

    // NEW: farmer details captured at the auction
    farmer: {
      name:          { type: String },   // farmer full name
      phone:         { type: String },   // M-Pesa phone
      constituency:  { type: String },
      ward:          { type: String },
      goatsSupplied: { type: Number },   // often same as quantity
    },

    // NEW: which user (admin / sub-admin) created this product
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true } // adds createdAt & updatedAt automatically
)

export default mongoose.models.Product ||
  mongoose.model('Product', ProductSchema)
