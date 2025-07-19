// models/Order.js
import mongoose from 'mongoose'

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
  cart: [
    {
      id:       String,
      name:     String,
      price:    Number,
      image:    String,
      quantity: Number
    }
  ],
  placedAt: {
    type: Date,
    default: Date.now
  },

  // PAYMENT METADATA
  total:      { type: Number, required: true },   // full order value
  paid:       { type: Number, required: true },   // amount paid so far (deposit or full)
  balance:    { type: Number, required: true },   // remaining KSH

  paidAt:     Date,           // timestamp of last payment
  receipt:    String,         // MpesaReceiptNumber

  status: {
    type: String,
    enum: [
      'pending',        // deposit STK pushed but not yet confirmed
      'paid',           // deposit (or full) confirmed
      'packed',         // packed for delivery
      'out_for_delivery',
      'delivered',
      'failed'
    ],
    default: 'pending'
  },
  failedReason: String
})

export default mongoose.models.Order || mongoose.model('Order', OrderSchema)
