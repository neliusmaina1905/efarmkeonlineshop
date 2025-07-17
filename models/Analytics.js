// models/Analytics.js
import mongoose from 'mongoose'

const AnalyticsSchema = new mongoose.Schema({
  visits:     { type: Number, default: 10000 },  // start at 10 000
  addToCart:  { type: Number, default:  6000 },  // start at  6 000
  checkouts:  { type: Number, default:  4000 },  // start at  4 000
  purchases:  { type: Number, default:  3800 }   // start at  3 800
})

// reuse compiled model in dev
export default mongoose.models.Analytics ||
  mongoose.model('Analytics', AnalyticsSchema)
