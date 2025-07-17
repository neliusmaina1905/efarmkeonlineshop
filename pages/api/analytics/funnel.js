// pages/api/analytics/funnel.js
import handler from './[action]'

export default async function funnelHandler(req, res) {
  // force the dynamic handler to see action === 'funnel'
  req.query = { action: 'funnel' }
  return handler(req, res)
}
