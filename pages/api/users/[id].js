// pages/api/users/[id].js
import dbConnect from '../../../lib/mongodb'
import User from '../../../models/User'

export default async function handler(req, res) {
  await dbConnect()
  const {
    query: { id },
    method
  } = req

  if (method === 'DELETE') {
    // Remove the user
    await User.findByIdAndDelete(id)
    return res.status(204).end()
  }

  if (method === 'GET') {
    // Fetch single user, excluding their password
    const user = await User.findById(id)
      .select('-password -verifyToken') // ← exclude sensitive fields
    if (!user) return res.status(404).json({ error: 'User not found' })
    return res.status(200).json(user)
  }

  res.setHeader('Allow', ['GET','DELETE'])
  res.status(405).end(`Method ${method} Not Allowed`)
}
