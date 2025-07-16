// models/Auction.js
import mongoose from 'mongoose'

const AuctionSchema = new mongoose.Schema({
  title:       { type: String,  required: true },
  description: { type: String },
  location:    { type: String },
  startTime:   { type: Date,    required: true },
  endTime:     { type: Date,    required: true },
  reservePrice:{ type: Number,  default: 0 },
  items:       [{ type: mongoose.ObjectId, ref: 'Product' }],
  isActive:    { type: Boolean, default: true },
}, { timestamps: true })

export default mongoose.models.Auction ||
       mongoose.model('Auction', AuctionSchema)

