// pages/api/users/index.js
import dbConnect from '../../../lib/mongodb'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  const { name, email, password } = req.body || {}
  if (!name || !email || !password) {
    return res
      .status(400)
      .json({ error: 'Name, email & password required' })
  }

  await dbConnect()

  const normalized = email.trim().toLowerCase()
  if (await User.findOne({ email: normalized })) {
    return res.status(409).json({ error: 'Email already in use' })
  }

  // hash the password and generate a verification token
  const hashed      = await bcrypt.hash(password, 10)
  const verifyToken = nanoid(32)

  // create the user
  await User.create({
    name,
    email:       normalized,
    password:    hashed,
    verified:    false,
    verifyToken
  })

  // return success
  return res
    .status(201)
    .json({
      message:
        'Registration successful! Please check your email to verify your account before logging in.'
    })
}
