// models/Order.js
import mongoose from 'mongoose'

// Sub-schema for cart items, including gender and ageRange
const CartItemSchema = new mongoose.Schema({
  id:        { type: String, required: true },
  name:      { type: String, required: true },
  gender:    { type: String, default: null },    // 'buck' or 'doe'
  ageRange:  { type: String, default: null },    // e.g. '6-12 months'
  price:     { type: Number, required: true },
  image:     { type: String, default: '' },
  quantity:  { type: Number, required: true }
}, { _id: false })

const OrderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  tracking: {
    type: String,
    required: true,
    unique: true
  },
  customerName: { type: String, required: true },
  phone:        { type: String, required: true },
  address:      { type: String, required: true },

  // Cart with detailed items
  cart: { type: [CartItemSchema], default: [] },

  placedAt: {
    type: Date,
    default: Date.now
  },

  // PAYMENT METADATA
  total:      { type: Number, required: true },   // full order value
  paid:       { type: Number, required: true },   // amount paid so far
  balance:    { type: Number, required: true },   // remaining KSH

  paidAt:     Date,                               // timestamp of last payment
  receipt:    String,                             // MpesaReceiptNumber

  status: {
    type: String,
    enum: [
      'pending',        // STK push sent but not confirmed
      'paid',           // deposit or full confirmed
      'packed',         // packed for delivery
      'out_for_delivery',
      'delivered',
      'failed'
    ],
    default: 'pending'
  },
  failedReason: { type: String, default: null }
})

export default mongoose.models.Order || mongoose.model('Order', OrderSchema)
