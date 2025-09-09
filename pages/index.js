// pages/index.js
import Head from 'next/head'
import Link from 'next/link'
import Image from 'next/image'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'

// Homepage-only announcement (uses localStorage, so disable SSR)
const HomeAnnouncement = dynamic(() => import('../components/HomeAnnouncement'), { ssr: false })

export default function Home() {
  const { basePath } = useRouter()  // handles deployments under a subpath

  // Helper to prefix public assets when basePath is set
  const asset = (p) => `${basePath || ''}${p}`

  return (
    <>
      <Head>
        <title>EfarmerKE | Marketplace for Goats</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Bootstrap Icons */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.10.5/font/bootstrap-icons.css"
        />
      </Head>

      {/* Homepage-only announcement */}
      <HomeAnnouncement />

      {/* Hero Section with background image */}
      <section
        className="hero-section text-white"
        // Inline style so we can use basePath-aware URL
        style={{
          backgroundImage: `url('${asset('/goats-hero.jpg')}')`,
        }}
      >
        <div className="overlay">
          {/* Top-left logo */}
          <div className="logo-container">
            <Image
              src={asset('/logo.png')}
              alt="EfarmerKE Logo"
              width={160}
              height={48}
              priority
              style={{ height: 'auto', width: 'auto', maxWidth: '160px' }}
            />
          </div>

          {/* Centered content */}
          <div className="container-fluid px-3 text-center hero-content">
            <h1 className="display-4 fw-bold mb-3 text-nowrap">
              Welcome to EfarmerKE
            </h1>
            <p className="lead mb-4">
              Kenya’s premier online marketplace for quality goats.
              <br />
              Enjoy seamless payments, real-time tracking, and verified sellers.
            </p>

            {/* Buttons */}
            <div className="mb-4 d-grid" style={{ justifyContent: 'center' }}>
              <Link href="/products" prefetch={false} legacyBehavior>
                <a className="btn btn-success btn-lg px-3 px-md-4">Browse Goats</a>
              </Link>
            </div>

            <div className="text-center mb-5">
              <Link href="/auctions" prefetch={false} legacyBehavior>
                <a className="btn btn-outline-light btn-lg px-3 px-md-4">Upcoming Auctions</a>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Fixed-position call & WhatsApp icons */}
      <a href="tel:+254704155710" className="call-icon text-white" aria-label="Call us">
        <i className="bi bi-telephone-fill"></i>
      </a>
      <a
        href="https://wa.me/254719204143"
        target="_blank"
        rel="noopener noreferrer"
        className="whatsapp-icon"
        aria-label="Chat on WhatsApp"
      >
        <i className="bi bi-whatsapp"></i>
      </a>

      <style jsx>{`
        /* Hero background image
           - We add a gradient fallback under it so if the image 404s,
             you still get a nice dark hero instead of a flat gray. */
        .hero-section {
          position: relative;
          min-height: calc(100vh - 56px);
          background-color: #001f3f; /* fallback color */
          background-image:
            linear-gradient(rgba(0,0,0,0.25), rgba(0,0,0,0.25)), /* subtle darkening underlay */
            var(--bg); /* replaced via inline style above */
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        /* We can’t reference CSS variables from inline style directly in styled-jsx,
           so we just set backgroundImage inline and keep these properties here. */
        .overlay {
          background: rgba(0, 0, 0, 0.55);
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          position: relative;
        }

        /* Logo top-left */
        .logo-container {
          position: absolute;
          top: 1rem;
          left: 1rem;
        }

        /* Center content */
        .hero-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }

        .text-nowrap {
          white-space: nowrap;
        }

        .call-icon,
        .whatsapp-icon {
          position: fixed;
          bottom: 1rem;
          font-size: 2.5rem;
          z-index: 1000;
        }
        .call-icon { left: 1rem; }
        .whatsapp-icon { right: 1rem; color: #25d366; }

        /* Responsive tweaks */
        @media (max-width: 576px) {
          .display-4 { font-size: 1.75rem; }
          .lead { font-size: 1rem; }
          .btn-lg { font-size: 1rem; line-height: 1.4; }
        }
        @media (min-width: 577px) and (max-width: 768px) {
          .display-4 { font-size: 2.5rem; }
        }
      `}</style>
    </>
  )
}
