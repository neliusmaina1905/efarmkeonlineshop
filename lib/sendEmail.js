// lib/sendEmail.js
import fetch from 'node-fetch'

/**
 * Send an email via Infobip Email API.
 *
 * Requires these env vars:
 *   INFIBIP_BASE_URL  (e.g. "e5w3d2.api.infobip.com")
 *   INFIBIP_API_KEY   (your Infobip API key)
 *   FROM_EMAIL        (your verified sender, e.g. "efarmerke <no-reply@efarmer.co.ke>")
 *
 * @param {{ to: string, subject: string, html: string }} options
 */
export default async function sendEmail({ to, subject, html }) {
  // Ensure protocol on base URL
  const base =
    process.env.INFIBIP_BASE_URL.startsWith('http')
      ? process.env.INFIBIP_BASE_URL
      : `https://${process.env.INFIBIP_BASE_URL}`

  const url = `${base}/email/3/send`
  const payload = {
    from:    process.env.FROM_EMAIL,
    to:      [to],
    subject,
    html
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `App ${process.env.INFIBIP_API_KEY}`
    },
    body: JSON.stringify(payload)
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Infobip sendEmail failed: ${res.status} ${text}`)
  }

  return res.json()
}
