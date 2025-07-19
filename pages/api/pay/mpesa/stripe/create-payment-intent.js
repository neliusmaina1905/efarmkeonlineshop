//pages/api/pay/stripe/create-payment-intent.js
import { NextApiRequest, NextApiResponse } from 'next'
import Stripe from 'stripe'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2022-11-15' })

export default async function handler(req = NextApiRequest, res = NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end('Method Not Allowed')

  const { amount, currency = 'kes', metadata } = req.body

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount,
      currency,
      metadata,            // e.g. { orderTracking: 'ws_CO_…' }
    })
    res.status(200).json({ clientSecret: paymentIntent.client_secret })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: err.message })
  }
}
