// pages/api/users/index.js

import dbConnect from '../../../lib/mongodb'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  const { name, email, password } = req.body || {}
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email & password required' })
  }

  try {
    await dbConnect()

    // Normalize email & check existence
    const normalized = email.toLowerCase()
    const exists = await User.findOne({ email: normalized })
    if (exists) {
      return res.status(409).json({ error: 'Email already in use' })
    }

    // Hash the password
    const hashed = await bcrypt.hash(password, 10)

    // Create the user (must match your schema’s passwordHash field)
    const user = await User.create({
      name,
      email: normalized,
      passwordHash: hashed
    })

    // Sign a token (expires in 7 days)
    const token = jwt.sign(
      { sub: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    // Return both token + safe user info
    return res.status(201).json({
      token,
      user: {
        _id:  user._id,
        name: user.name,
        email: user.email
      }
    })
  } catch (err) {
    console.error('🔥 SIGNUP ERROR:', err)
    // ⚠️ DEBUG ONLY: expose the real error and stack
    return res
      .status(500)
      .json({ error: err.message, stack: err.stack })
  }
}
