// pages/farmer/auction-upload/[token].js
import { useRouter } from 'next/router'
import Head from 'next/head'
import { useEffect, useState } from 'react'

function normalizePhone(p = '') {
  return p.replace(/\D+/g, '')
}

export default function FarmerAuctionUploadPage() {
  const router = useRouter()
  const { token } = router.query

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [auctionInfo, setAuctionInfo] = useState(null)

  // phone verification
  const [phone, setPhone] = useState('')
  const [phoneVerified, setPhoneVerified] = useState(false)
  const [verifyBusy, setVerifyBusy] = useState(false)
  const [verifyError, setVerifyError] = useState('')

  // lot form
  const [price, setPrice] = useState('')
  const [gender, setGender] = useState('')
  const [ageRange, setAgeRange] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [submitBusy, setSubmitBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState('')

  useEffect(() => {
    if (!token) return
    ;(async () => {
      setLoading(true)
      setLoadError('')
      try {
        const res = await fetch(`/api/farmer-upload/${token}`)
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Invalid or expired link')
        }
        setAuctionInfo(data)
      } catch (err) {
        console.error(err)
        setLoadError(err.message)
      } finally {
        setLoading(false)
      }
    })()
  }, [token])

  const handleVerifyPhone = async e => {
    e.preventDefault()
    setVerifyError('')
    setSubmitSuccess('')
    const clean = normalizePhone(phone)
    if (!clean) {
      setVerifyError('Please enter your phone number.')
      return
    }

    setVerifyBusy(true)
    try {
      const res = await fetch(`/api/farmer-upload/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'verify', phone: clean }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Phone not
