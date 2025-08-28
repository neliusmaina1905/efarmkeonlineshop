// models/Product.js
import mongoose from 'mongoose'

const ProductSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true },
    description: { type: String, default: '' },
    price:       { type: Number, required: true },
    quantity:    { type: Number, required: true, default: 0 }, // stock count
    gender:      { type: String, required: true, enum: ['Buck', 'Doe'] },
    ageRange:    {
      type: String,
      required: true,
      enum: ['1-6 months', '7-12 months', '13-24 months', '25+ months'],
    },
    images:       { type: [String], default: [] }, // array of image URLs
    video:        { type: String, default: null }, // optional video URL

    // NEW: separate catalog vs auction products
    source: {
      type: String,
      enum: ['catalog', 'auction'],
      default: 'catalog',
      index: true,
    },

    // optional fields you already had
    reservedUntil: { type: Date, default: null },
    sold:          { type: Boolean, default: false },
    // NOTE: remove manual createdAt; timestamps below will add createdAt & updatedAt
  },
  { timestamps: true } // adds createdAt & updatedAt automatically
)

export default mongoose.models.Product ||
  mongoose.model('Product', ProductSchema)
