// components/CardDepositForm.js
import { useState } from 'react'
import { useStripe, useElements, CardElement } from '@stripe/react-stripe-js'

export default function CardDepositForm({ amount, onPending, onSuccess, onError }) {
  const stripe = useStripe()
  const elements = useElements()
  const [processing, setProcessing] = useState(false)

  const handleSubmit = async e => {
    e.preventDefault()
    if (!stripe || !elements) return  // <— button stays disabled until stripe is ready

    setProcessing(true)
    try {
      // 1) create a PaymentIntent on your backend
      const { clientSecret, checkoutRequestID } = await fetch(
        '/api/pay/stripe/create-payment-intent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount })
        }
      ).then(r => r.json())

      // 2) confirm the card payment
      const { error, paymentIntent } = await stripe.confirmCardPayment(
        clientSecret,
        { payment_method: { card: elements.getElement(CardElement) } }
      )
      if (error) throw error

      // 3) notify parent that we should flip into “waiting” UI
      onPending(checkoutRequestID)

      // 4) ...polling & onSuccess() when done...
      onSuccess(paymentIntent)
    } catch (err) {
      onError(err.message)
    } finally {
      setProcessing(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <CardElement options={{ style: { base: { fontSize: '16px' } } }} />
      <button type="submit" className="btn btn-primary" disabled={!stripe || processing}>
        {processing ? 'Processing…' : `Pay KSH ${(amount/100).toLocaleString()} with Card`}
      </button>
    </form>
  )
}
