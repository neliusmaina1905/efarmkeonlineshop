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
  customerName: String,
  phone:        String,
  address:      String,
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
    enum: ['pending', 'paid'],
    default: 'pending'
  }
})

export default mongoose.models.Order || mongoose.model('Order', OrderSchema)
