// models/Order.js
import mongoose from 'mongoose'

const ItemSchema = new mongoose.Schema({
  id:        { type: String, required: true },
  name:      { type: String, required: true },
  gender:    { type: String, required: true },   // “Buck” or “Doe”
  ageRange:  { type: String, required: true },   // e.g. “1–6 months”
  price:     { type: Number, required: true },
  image:     { type: String },
  quantity:  { type: Number, required: true },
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
  county:       { type: String, required: true },
  transportFee: { type: Number, required: true },

  items: [ItemSchema],

  placedAt: {
    type: Date,
    default: Date.now
  },

  // PAYMENT METADATA
  total:      { type: Number, required: true },   // full order value (items + transport)
  paid:       { type: Number, required: true },   // amount paid so far
  balance:    { type: Number, required: true },   // remaining KSh

  paidAt:     { type: Date },     // timestamp of last payment
  receipt:    { type: String },   // MpesaReceiptNumber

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
  failedReason: { type: String }
})

export default mongoose.models.Order || mongoose.model('Order', OrderSchema)
