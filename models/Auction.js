// models/Auction.js
import mongoose from 'mongoose'

const AuctionSchema = new mongoose.Schema(
  {
    title:        { type: String, required: true, trim: true },
    description:  { type: String, default: '' },
    location:     { type: String, default: '' },

    startTime:    { type: Date,   required: true },
    endTime:      { type: Date,   required: true },

    reservePrice: { type: Number, default: 0 },

    items:        [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],

    // running total of all goats recorded for this auction
    totalGoatsSupplied: {
      type: Number,
      default: 0,
    },

    isActive:     { type: Boolean, default: true },

    // optional external marketplace link and label
    externalLink:      { type: String, default: '', trim: true },
    externalLinkLabel: { type: String, default: '', trim: true }, // e.g. "View Products"
  },
  { timestamps: true }
)

export default mongoose.models.Auction ||
  mongoose.model('Auction', AuctionSchema)
