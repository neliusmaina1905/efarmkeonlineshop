// pages/api/auth/signin.js

import dbConnect from '../../../lib/mongodb'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  const { email, password } = req.body || {}
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' })
  }

  try {
    await dbConnect()

    const user = await User.findOne({ email: email.toLowerCase() }).lean()
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    // Make sure there's a stored password hash
    if (!user.password) {
      return res.status(500).json({ error: 'No password set for this account' })
    }

    // Compare submitted password against the stored hash
    const match = await bcrypt.compare(password, user.password)
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    // Sign a JWT
    const token = jwt.sign(
      { userId: user._id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    )

    return res.status(200).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      }
    })
  } catch (err) {
    console.error('Signin error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
