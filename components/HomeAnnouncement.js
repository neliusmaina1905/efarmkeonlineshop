import { useEffect, useMemo, useState } from 'react'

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

        // pick latest (sort if API not sorted)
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

  const text = useMemo(() => {
    if (!ann) return ''
    // e.g. "19/09/2025: Kimalel Goat Auction"
    return `${ann.title}: ${ann.message}`.trim()
  }, [ann])

  // 🔧 Speed based on length (longer text = longer loop so it’s readable)
  const speedSecs = useMemo(() => {
    if (!text) return 18
    // ~10–35s range
    return Math.min(35, Math.max(10, Math.ceil(text.length / 4)))
  }, [text])

  if (!ann || hidden) return null

  return (
    <div className="announcement-bar" style={{ ['--speed']: `${speedSecs}s` }}>
      <div className="container d-flex align-items-center gap-3">
        <div className="ticker" aria-label="Site announcement">
          {/* The track contains repeated items for a seamless loop */}
          <div className="track">
            <span className="item">{text} • </span>
            <span className="item" aria-hidden="true">{text} • </span>
            <span className="item" aria-hidden="true">{text} • </span>
            <span className="item" aria-hidden="true">{text} • </span>
          </div>
        </div>

        <button
          className="btn btn-sm btn-outline-light ms-auto"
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
          padding: 0.35rem 0;
        }

        .ticker {
          position: relative;
          overflow: hidden;
          flex: 1 1 auto;
          min-width: 0; /* allow shrink */
        }

        .track {
          display: inline-block;
          white-space: nowrap;
          will-change: transform;
          animation: ticker-scroll var(--speed) linear infinite;
        }

        /* Pause on hover for readability */
        .announcement-bar:hover .track {
          animation-play-state: paused;
        }

        .item {
          display: inline-block;
          padding-right: 2rem; /* gap between repeats */
          font-weight: 600;
        }

        @keyframes ticker-scroll {
          0%   { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }

        /* Respect reduced-motion preferences */
        @media (prefers-reduced-motion: reduce) {
          .track { animation: none; }
        }
      `}</style>
    </div>
  )
}
