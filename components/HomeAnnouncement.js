import { useEffect, useState } from 'react'

const LS_DISMISSED_KEY = 'efk_home_ann_dismissed_id'

export default function HomeAnnouncement() {
  const [ann, setAnn] = useState(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/promotions/announcements')
        const data = await res.json() // expects [{ _id, title, message, createdAt? }]
        if (!Array.isArray(data) || data.length === 0) return

        // pick latest; if API isn’t sorted, sort by createdAt desc if available
        let latest = data[0]
        if (data[0]?.createdAt) {
          latest = [...data].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]
        }

        const dismissedId = localStorage.getItem(LS_DISMISSED_KEY)
        if (!cancelled) {
          setAnn(latest)
          setHidden(dismissedId && dismissedId === latest._id)
        }
      } catch (e) {
        console.error('Failed to load announcements', e)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  if (!ann || hidden) return null

  return (
    <div className="w-100" style={{ background: '#001f3f', color: '#fff' }}>
      <div className="container d-flex align-items-center justify-content-between py-2">
        <div className="me-3">
          <strong className="me-2">{ann.title}:</strong>
          <span>{ann.message}</span>
        </div>
        <button
          className="btn btn-sm btn-outline-light"
          onClick={() => {
            localStorage.setItem(LS_DISMISSED_KEY, ann._id)
            setHidden(true)
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  )
}
