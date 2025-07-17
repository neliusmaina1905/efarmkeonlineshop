// models/Analytics.js
import mongoose from 'mongoose'

const AnalyticsSchema = new mongoose.Schema({
  visits:     { type: Number, default: 10000 },
  addToCart:  { type: Number, default: 6000 },
  checkouts:  { type: Number, default: 4000 },
  purchases:  { type: Number, default: 3800 },
})

// avoid recompilation/redefinition in dev
export default mongoose.models.Analytics ||
  mongoose.model('Analytics', AnalyticsSchema)
