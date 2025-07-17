// pages/api/analytics/visit.js
import handler from './[action]'

export default async function visitHandler(req, res) {
  // force the dynamic handler to see action === 'visit'
  req.query = { action: 'visit' }
  return handler(req, res)
}
