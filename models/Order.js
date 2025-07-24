// models/Order.js
import mongoose from 'mongoose'

// Cart item sub‐schema
const CartItemSchema = new mongoose.Schema({
  id:        { type: String, required: true },
  name:      { type: String, required: true },
  gender:    { type: String, default: null },
  ageRange:  { type: String, default: null },
  price:     { type: Number, required: true },
  image:     { type: String, default: '' },
  quantity:  { type: Number, required: true }
}, { _id: false })

const OrderSchema = new mongoose.Schema({
  user:         { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  tracking:     { type: String, required: true, unique: true },
  customerName: { type: String, required: true },
  phone:        { type: String, required: true },

  // structured address
  county:       { type: String, required: true },
  constituency: { type: String, required: true },
  ward:         { type: String, required: true },
  town:         { type: String, required: true },

  // full text for convenience / legacy
  address:      { type: String, required: true },

  cart:         { type: [CartItemSchema], default: [] },
  placedAt:     { type: Date, default: Date.now },

  total:        { type: Number, required: true },
  paid:         { type: Number, required: true },
  balance:      { type: Number, required: true },

  paidAt:       Date,
  receipt:      String,

  status: {
    type: String,
    enum: ['pending','paid','packed','out_for_delivery','delivered','failed'],
    default: 'pending'
  },
  failedReason: { type: String }
})

export default mongoose.models.Order || mongoose.model('Order', OrderSchema)
