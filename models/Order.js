// models/Order.js
import mongoose from 'mongoose'

const OrderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
    // no `required: true` anymore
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
  paidAt: Date,
  status: {
    type: String,
    enum: ['pending', 'paid', 'failed'],  // now allow “failed”
    default: 'pending'
  },
  failedReason: String,   // store why it failed
  receipt:      String,   // the MpesaReceiptNumber
  paidAmount:   Number    // metadata.Amount
})

export default mongoose.models.Order || mongoose.model('Order', OrderSchema)
