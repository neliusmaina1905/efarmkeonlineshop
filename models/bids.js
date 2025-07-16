// models/bids.js
import mongoose from 'mongoose'

const BidSchema = new mongoose.Schema({
  auction: { type: mongoose.ObjectId, ref: 'Auction', required: true },
  userId:  { type: mongoose.ObjectId, ref: 'User',    required: true },
  amount:  { type: Number,              required: true },
}, { timestamps: true })

export default mongoose.models.Bid ||
       mongoose.model('Bid', BidSchema)
