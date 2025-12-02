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
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [phoneVerified, setPhoneVerified] = useState(false)
  const [verifyBusy, setVerifyBusy] = useState(false)
  const [verifyError, setVerifyError] = useState('')

  // farmer registration info (for display only)
  const [farmerName, setFarmerName] = useState('')
  const [registeredCount, setRegisteredCount] = useState(null) // goats recorded by sub-admin
  const [uploadedCount, setUploadedCount] = useState(null)     // photos already uploaded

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

  // Load token / auction info
  useEffect(() => {
    if (!token || typeof token !== 'string') return

    ;(async () => {
      setLoading(true)
      setLoadError('')
      try {
        const res = await fetch(
          `/api/farmer-upload/${encodeURIComponent(token)}`
        )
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

  const handleVerifyPhone = async (e) => {
    e.preventDefault()
    setVerifyError('')
    setSubmitSuccess('')
    const clean = normalizePhone(phone)
    if (!clean) {
      setVerifyError('Please enter your phone number.')
      return
    }
    if (!token || typeof token !== 'string') {
      setVerifyError('Invalid upload link.')
      return
    }

    setVerifyBusy(true)
    try {
      const res = await fetch(
        `/api/farmer-upload/${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'verify', phone: clean }),
        }
      )
      const data = await res.json()
      if (!res.ok) {
        throw new Error(
          data.error || 'Phone not recognized for this link.'
        )
      }

      setPhoneVerified(true)
      setNormalizedPhone(clean)

      // Optional extra info from the API (display only)
      const nameFromServer =
        data.farmerName || data.farmer || data.name || ''
      setFarmerName(nameFromServer)

      let maxFromServer = null
      if (typeof data.allowedLots === 'number')
        maxFromServer = data.allowedLots
      else if (typeof data.totalGoats === 'number')
        maxFromServer = data.totalGoats
      else if (typeof data.registeredGoats === 'number')
        maxFromServer = data.registeredGoats
      setRegisteredCount(maxFromServer)

      let usedFromServer = null
      if (typeof data.usedLots === 'number')
        usedFromServer = data.usedLots
      else if (typeof data.uploadedLots === 'number')
        usedFromServer = data.uploadedLots
      else if (typeof data.uploadedGoats === 'number')
        usedFromServer = data.uploadedGoats
      setUploadedCount(usedFromServer)

      const extra =
        maxFromServer != null
          ? ` You are registered with ${maxFromServer} goat(s) for this auction.`
          : ''
      setSubmitSuccess(
        'Phone verified. You can now upload goat photos.' + extra
      )
    } catch (err) {
      console.error(err)
      setVerifyError(err.message)
      setPhoneVerified(false)
      setRegisteredCount(null)
      setUploadedCount(null)
    } finally {
      setVerifyBusy(false)
    }
  }

  const handleFileChange = (e) => {
    const f = e.target.files?.[0]
    setFile(f || null)
    setPreview(f ? URL.createObjectURL(f) : '')
  }

  const handleCreateLot = async (e) => {
    e.preventDefault()
    setSubmitError('')
    setSubmitSuccess('')

    if (!phoneVerified || !normalizedPhone) {
      setSubmitError('Please verify your phone number first.')
      return
    }
    if (!token || typeof token !== 'string') {
      setSubmitError('Invalid upload link.')
      return
    }

    // 🔴 NOTE: we do NOT restrict uploads based on registeredCount.
    // The numeric counts for the auction are managed by sub-admin/admin,
    // and photos do not affect the total goats.

    const priceNum = Number(price)
    if (!priceNum || priceNum <= 0) {
      setSubmitError('Please enter a valid price.')
      return
    }
    if (!gender || !['Buck', 'Doe'].includes(gender)) {
      setSubmitError('Please select gender: Buck or Doe.')
      return
    }
    if (!ageRange.trim()) {
      setSubmitError('Please select the age range.')
      return
    }
    if (!file) {
      setSubmitError('Please choose a clear photo of ONE goat.')
      return
    }

    setSubmitBusy(true)
    try {
      // 1) Upload image
      const fd = new FormData()
      fd.append('file', file)

      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: fd,
      })
      const uploadJson = await uploadRes.json()
      if (!uploadRes.ok || !uploadJson.url) {
        throw new Error(uploadJson.error || 'Image upload failed.')
      }
      const imageUrl = uploadJson.url

      // 2) Create lot via farmer-upload endpoint
      const res = await fetch(
        `/api/farmer-upload/${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'createLot',
            phone: normalizedPhone,
            price: priceNum,
            gender,
            ageRange,
            description,
            imageUrl,
          }),
        }
      )
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not create lot.')
      }

      setSubmitSuccess(
        'Goat uploaded successfully! It will be reviewed by the market admin before going live.'
      )
      setPrice('')
      setGender('')
      setAgeRange('')
      setDescription('')
      setFile(null)
      setPreview('')

      // increment local uploaded count if we know it (for display only)
      setUploadedCount((prev) =>
        typeof prev === 'number' ? prev + 1 : prev
      )
    } catch (err) {
      console.error(err)
      setSubmitError(err.message)
    } finally {
      setSubmitBusy(false)
    }
  }

  // ------------- UI --------------

  if (loading) {
    return (
      <div className="container py-5">
        <Head>
          <title>Auction Upload • eFarmerKE</title>
        </Head>
        <p>Loading auction link…</p>
      </div>
    )
  }

  if (loadError || !auctionInfo) {
    return (
      <div className="container py-5">
        <Head>
          <title>Auction Upload • eFarmerKE</title>
        </Head>
        <div className="alert alert-danger">
          {loadError || 'This upload link is not valid.'}
        </div>
      </div>
    )
  }

  const expired =
    auctionInfo.status && auctionInfo.status !== 'pending'

  const remaining =
    typeof registeredCount === 'number' &&
    typeof uploadedCount === 'number'
      ? Math.max(registeredCount - uploadedCount, 0)
      : null

  return (
    <>
      <Head>
        <title>Auction Upload • eFarmerKE</title>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1"
        />
      </Head>

      <div className="container py-4" style={{ maxWidth: 720 }}>
        <h2 className="mb-3">
          Upload Goats for Auction:{' '}
          <span className="text-primary">
            {auctionInfo.auctionTitle || 'Auction'}
          </span>
        </h2>

        {auctionInfo.auctionLocation && (
          <p className="text-muted">
            Location: {auctionInfo.auctionLocation}
          </p>
        )}

        {auctionInfo.expiresAt && (
          <p className="small text-muted">
            Link expiry:{' '}
            {new Date(auctionInfo.expiresAt).toLocaleString()}
          </p>
        )}

        {expired && (
          <div className="alert alert-warning">
            This upload link is no longer active. Please contact the
            auction organizer.
          </div>
        )}

        {!expired && (
          <>
            <div className="alert alert-info">
              <h5 className="mb-2">Important:</h5>
              <ul className="mb-0">
                <li>
                  <strong>
                    Upload a clear photo of <u>one goat only</u> per
                    lot.
                  </strong>
                </li>
                <li>Do NOT upload photos of groups of goats.</li>
                <li>
                  You can repeat the form to add several goats, one
                  by one.
                </li>
              </ul>
            </div>

            {/* Phone verification */}
            <section className="mb-4">
              <h5>Step 1: Verify Your Phone Number</h5>
              <p className="text-muted">
                Enter the phone number that the auction organizer used
                when sending this link.
              </p>
              <form
                className="row g-2"
                onSubmit={handleVerifyPhone}
              >
                <div className="col-sm-8">
                  <input
                    type="tel"
                    className="form-control"
                    placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={phoneVerified || verifyBusy}
                  />
                </div>
                <div className="col-sm-4">
                  <button
                    type="submit"
                    className="btn btn-primary w-100"
                    disabled={phoneVerified || verifyBusy}
                  >
                    {phoneVerified
                      ? 'Verified'
                      : verifyBusy
                      ? 'Checking…'
                      : 'Verify Phone'}
                  </button>
                </div>
              </form>
              {verifyError && (
                <div className="alert alert-danger mt-2">
                  {verifyError}
                </div>
              )}
              {submitSuccess && phoneVerified && (
                <div className="alert alert-success mt-2">
                  {submitSuccess}
                </div>
              )}

              {phoneVerified && registeredCount != null && (
                <div className="alert alert-secondary mt-3">
                  {farmerName && (
                    <p className="mb-1">
                      Farmer: <strong>{farmerName}</strong>
                    </p>
                  )}
                  <p className="mb-1">
                    Goats registered for this auction:{' '}
                    <strong>{registeredCount}</strong>
                  </p>
                  {uploadedCount != null && (
                    <>
                      <p className="mb-1">
                        Photos uploaded so far:{' '}
                        <strong>{uploadedCount}</strong>
                      </p>
                      <p className="mb-0">
                        Remaining goats (for your reference):{' '}
                        <strong>
                          {remaining != null ? remaining : '—'}
                        </strong>
                      </p>
                    </>
                  )}
                  <p className="small text-muted mt-1 mb-0">
                    Goat numbers are managed by the field/sub-admin
                    team. Uploading photos here does not change the
                    official count for the auction.
                  </p>
                </div>
              )}
            </section>

            {/* Lot upload form */}
            <section className="mb-5">
              <h5>Step 2: Upload One Goat (One Lot)</h5>
              {!phoneVerified && (
                <p className="text-danger">
                  Please verify your phone number first.
                </p>
              )}

              <form onSubmit={handleCreateLot}>
                <div className="mb-3">
                  <label className="form-label">
                    Price (KSh)
                  </label>
                  <input
                    type="number"
                    className="form-control"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    disabled={!phoneVerified || submitBusy}
                  />
                </div>

                <div className="mb-3">
                  <label className="form-label">Gender</label>
                  <select
                    className="form-select"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    disabled={!phoneVerified || submitBusy}
                  >
                    <option value="">-- Select --</option>
                    <option value="Buck">Buck</option>
                    <option value="Doe">Doe</option>
                  </select>
                </div>

                <div className="mb-3">
                  <label className="form-label">Age Range</label>
                  <select
                    className="form-select"
                    value={ageRange}
                    onChange={(e) => setAgeRange(e.target.value)}
                    disabled={!phoneVerified || submitBusy}
                  >
                    <option value="">-- Select age range --</option>
                    <option value="1-6 months">1-6 months</option>
                    <option value="7-12 months">7-12 months</option>
                    <option value="13-24 months">13-24 months</option>
                    <option value="25+ months">25+ months</option>
                  </select>
                </div>

                <div className="mb-3">
                  <label className="form-label">
                    Description (optional)
                  </label>
                  <textarea
                    className="form-control"
                    rows={3}
                    placeholder="Any extra details about this goat."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={!phoneVerified || submitBusy}
                  />
                </div>

                <div className="mb-3">
                  <label className="form-label">
                    Photo (ONE goat only)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    className="form-control"
                    onChange={handleFileChange}
                    disabled={!phoneVerified || submitBusy}
                  />
                  {preview && (
                    <div className="mt-2">
                      <img
                        src={preview}
                        alt="Preview"
                        style={{
                          maxWidth: '100%',
                          maxHeight: 240,
                          objectFit: 'cover',
                        }}
                      />
                    </div>
                  )}
                  <div className="form-text text-danger">
                    Please ensure this photo shows a single goat only.
                  </div>
                </div>

                {submitError && (
                  <div className="alert alert-danger">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-success"
                  disabled={!phoneVerified || submitBusy}
                >
                  {submitBusy ? 'Uploading…' : 'Submit Goat Lot'}
                </button>
              </form>

              <p className="mt-3 small text-muted">
                After review by the market admin, approved goats will
                appear in the online auction for buyers to view and
                purchase. The total number of goats in the auction is
                managed separately by the field/sub-admin team.
              </p>
            </section>
          </>
        )}
      </div>
    </>
  )
}
