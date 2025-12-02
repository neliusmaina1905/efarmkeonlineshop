// models/Product.js
import mongoose from 'mongoose'

const ProductSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true },
    description: { type: String, default: '' },
    price:       { type: Number, required: true },

    // Stock count (for auction lots this is usually 1 or a group size)
    quantity:    { type: Number, required: true, default: 0 },

    // Optional goat metadata – used mainly for auction lots.
    // Not required so old products / catalog items still validate.
    gender: {
      type: String,
      enum: ['Buck', 'Doe', 'Mixed'],
      default: 'Mixed',       // safe default for generic lots
      required: false,
    },

    ageRange: {
      type: String,
      enum: ['1-6 months', '7-12 months', '13-24 months', '25+ months'],
      default: '13-24 months', // generic mid-range default
      required: false,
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

    // Auction this lot belongs to (null for normal products)
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      default: null,
      index: true,
    },

    // Admin approval flag (farmer lots start as false)
    approved: {
      type: Boolean,
      default: true, // normal catalog products visible by default
      index: true,
    },

    reservedUntil: { type: Date, default: null },
    sold:          { type: Boolean, default: false },

    // Farmer details captured when goats are registered / uploaded
    farmer: {
      name:          { type: String },
      phone:         { type: String },
      constituency:  { type: String },
      ward:          { type: String },
      // informational only; sub-admin controls official counts
      goatsSupplied: { type: Number },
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
