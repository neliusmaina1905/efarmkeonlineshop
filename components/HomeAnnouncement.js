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
        const data = await res.json()
        if (!Array.isArray(data) || data.length === 0) return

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
    <div className="announcement-bar">
      <div className="container d-flex align-items-center justify-content-between">
        {/* Scrolling text */}
        <marquee
          behavior="scroll"
          direction="left"
          scrollamount="6"
          className="flex-grow-1 me-3"
        >
          <strong>{ann.title}:</strong> {ann.message}
        </marquee>

        {/* Dismiss button */}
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

      <style jsx>{`
        .announcement-bar {
          background: #001f3f;
          color: #fff;
          padding: 0.3rem 0;
        }
        marquee {
          color: #fff;
          font-weight: 500;
        }
      `}</style>
    </div>
  )
}
