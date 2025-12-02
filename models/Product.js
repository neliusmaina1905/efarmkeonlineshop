// models/Product.js
import mongoose from 'mongoose'

const FarmerUploadSchema = new mongoose.Schema(
  {
    imageUrl:   { type: String, required: true },
    phone:      { type: String },
    uploadedAt: { type: Date, default: Date.now },
    approved:   { type: Boolean, default: false },
  }
) // keep default _id so we can reference this upload later

const ProductSchema = new mongoose.Schema(
  {
    // ...existing fields...

    images: { type: [String], default: [] },

    // NEW: farmer-submitted photos (pending until approved)
    farmerUploads: { type: [FarmerUploadSchema], default: [] },

    // ...rest of schema...
  },
  { timestamps: true }
)

export default mongoose.models.Product ||
  mongoose.model('Product', ProductSchema)
