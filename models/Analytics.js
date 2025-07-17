// models/Analytics.js
import mongoose from 'mongoose'

const AnalyticsSchema = new mongoose.Schema({
  visits:     { type: Number, default: 0 },
  addToCart:  { type: Number, default: 0 },
  checkouts:  { type: Number, default: 0 },
  purchases:  { type: Number, default: 0 }
})

// If model already compiled, use that (avoids recompilation errors in dev)
export default mongoose.models.Analytics ||
  mongoose.model('Analytics', AnalyticsSchema)
