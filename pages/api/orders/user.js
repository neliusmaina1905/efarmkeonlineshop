import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'
import { getSession } from 'next-auth/react'

export default async function handler(req, res) {
  const session = await getSession({ req })
  if (!session) return res.status(401).end('Not signed in')

  await dbConnect()
  const orders = await Order.find({ user: session.user.id })
    .sort({ placedAt: -1 })
    .select('tracking status placedAt')

  res.status(200).json(orders)
}
