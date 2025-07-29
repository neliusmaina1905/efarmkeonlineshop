// pages/api/orders/[tracking].js

import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'

export default async function handler(req, res) {
  const {
    query: { tracking },
    method,
    body,
  } = req

  await dbConnect()

  switch (method) {
    case 'GET': {
      // … your existing GET logic unchanged …
    }

    case 'PATCH': {
      try {
        const { status, newTracking, paid } = body || {}
        const update = {}
        if (newTracking)              update.tracking = newTracking
        if (status)                   update.status   = status
        if (typeof paid === 'number') update.paid     = paid

        // 1) update in DB
        const order = await Order.findOneAndUpdate(
          { tracking },
          update,
          { new: true }
        )
        if (!order) return res.status(404).json({ error: 'Order not found' })

        // 2) whenever admin clicks “delivered” …
        if (order.status === 'delivered' && order.balance > 0) {
          // hit your existing mpesa/STK‑push endpoint
          await fetch(`${process.env.APP_URL}/api/pay/mpesa/initiate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone:  order.phone,
              amount: order.balance,
              // whatever your initiate.js expects:
              // maybe accountReference: order.tracking, etc.
            })
          })
        }

        // 3) return the updated order
        return res.status(200).json(order)
      } catch (error) {
        console.error(error)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    default:
      res.setHeader('Allow', ['GET','PATCH'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
