// lib/getStripe.js
import { loadStripe } from '@stripe/stripe-js'

let stripePromise = null

export default function getStripe() {
  const pk = process.env.NEXT_PUBLIC_STRIPE_PK

  // Guard: only initialize Stripe if key is valid
  if (!pk || typeof pk !== 'string') {
    console.warn('⚠️ Stripe not configured: NEXT_PUBLIC_STRIPE_PK missing or invalid.')
    return null
  }

  if (!stripePromise) {
    stripePromise = loadStripe(pk)
  }

  return stripePromise
}
