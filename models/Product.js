// models/Product.js
import mongoose from 'mongoose'

const FarmerUploadSchema = new mongoose.Schema(
  {
    imageUrl:   { type: String, required: true, trim: true },
    phone:      { type: String, trim: true },
    uploadedAt: { type: Date, default: Date.now },
    approved:   { type: Boolean, default: false },
  },
  { _id: false }
)

const ProductSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 5000,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
      // guard against NaN/Infinity
      validate: {
        validator: (v) => Number.isFinite(v),
        message: 'Price must be a finite number',
      },
    },

    quantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: (v) => Number.isFinite(v),
        message: 'Quantity must be a finite number',
      },
    },

    gender: {
      type: String,
      enum: ['Buck', 'Doe', 'Mixed'],
      default: 'Mixed',
      index: true, // helps filtering
    },

    ageRange: {
      type: String,
      enum: ['1-6 months', '7-12 months', '13-24 months', '25+ months'],
      default: '13-24 months',
      index: true, // helps filtering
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

    reservedUntil: {
      type: Date,
      default: null,
      index: true, // important for release queries (find expired)
    },

    sold: {
      type: Boolean,
      default: false,
      index: true,
    },

    farmer: {
      name:          { type: String, trim: true },
      phone:         { type: String, trim: true },
      constituency:  { type: String, trim: true },
      ward:          { type: String, trim: true },
      goatsSupplied: { type: Number, min: 0 },
    },

    farmerUploads: { type: [FarmerUploadSchema], default: [] },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
  },
  {
    timestamps: true,

    // helps avoid accidental document overwrite in concurrent admin edits
    optimisticConcurrency: true,
  }
)

/**
 * ✅ High-impact indexes (elastic reads)
 * These match your actual API filters:
 * - Public catalog: source=catalog, sold!=true, approved=true
 * - Admin: sort by newest
 * - Auction pages: auction filter
 */

// Public catalog listing: fast filter + fast sort
ProductSchema.index({ source: 1, approved: 1, sold: 1, createdAt: -1 })

// Auction listing: fast filter + fast sort
ProductSchema.index({ auction: 1, sold: 1, createdAt: -1 })

// If you often search by name/description (optional; enable only if used)
// ProductSchema.index({ name: 'text', description: 'text' })

export default mongoose.models.Product || mongoose.model('Product', ProductSchema)
