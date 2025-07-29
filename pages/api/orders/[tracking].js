// pages/api/orders/[tracking].js

import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'
// your M-PESA STK push wrapper:
import { sendStkPush } from '../../../lib/mpesa'

export default async function handler(req, res) {
  const {
    query: { tracking },
    method,
    body,
  } = req

  await dbConnect()

  switch (method) {
    case 'GET': {
      try {
        const order = await Order.findOne({ tracking }).lean()
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }
        return res.status(200).json({
          status:       order.status,
          paid:         order.paid,
          failedReason: order.failedReason || null,
          phone:        order.phone,
          balance:      order.balance ?? 0,
          customerName: order.customerName,
        })
      } catch (error) {
        console.error('Error fetching order:', error)
        return res.status(500).json({ error: 'Internal server error' })
      }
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
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }

        // 2) if they clicked “delivered” but there's still a balance,
        //    trigger an M-PESA STK push for the remaining amount:
        if (status === 'delivered' && order.balance > 0) {
          await sendStkPush({
            phoneNumber:     order.phone,
            amount:          order.balance,
            accountReference: order.tracking,
            transactionDesc: 'Final balance payment'
          })
        }

        // 3) return the updated order object
        return res.status(200).json(order)
      } catch (error) {
        console.error('Error updating order or sending STK push:', error)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'PATCH'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
