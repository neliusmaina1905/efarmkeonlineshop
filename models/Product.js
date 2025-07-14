// models/Product.js
import mongoose from 'mongoose'

const ProductSchema = new mongoose.Schema({
  name:        { type: String, required: true },
  description: { type: String },
  price:       { type: Number, required: true },
  images:      { type: [String], default: [] },   // array of image URLs
  video:       { type: String },                  // single video URL
  createdAt:   { type: Date, default: Date.now },
  // when this product is reserved until (held in someone’s cart)
  reservedUntil: { type: Date, default: null },
  // once paid, mark sold = true so it never reappears
  sold:          { type: Boolean, default: false },
})

export default mongoose.models.Product ||
  mongoose.model('Product', ProductSchema)
