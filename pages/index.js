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

      {/* Tiny brand cluster pinned top-left (logo + name) */}
      <div className="brand-top-left">
        <Link href="/" legacyBehavior>
          <a className="brand-link" aria-label="EfarmerKE Home">
            <Image
              src={asset('/logo.png')}
              alt="EfarmerKE Logo"
              width={28}
              height={28}
              priority
            />
            <span className="brand-name">EfarmerKE</span>
          </a>
        </Link>
      </div>

      {/* Homepage-only announcement */}
      <HomeAnnouncement />

      {/* Hero Section with background image */}
      <section
        className="hero-section text-white"
        style={{ backgroundImage: `url('${asset('/goats-hero.jpg')}')` }}
      >
        <div className="overlay">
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
        /* Tiny brand (logo + name) pinned top-left */
        .brand-top-left {
          position: fixed;      /* sits at the very top-left of the viewport */
          top: 8px;
          left: 16px;
          z-index: 2000;        /* above hero and behind any modal */
        }
        .brand-link {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          text-decoration: none;
        }
        .brand-name {
          font-weight: 700;
          color: #ffffff;
          text-shadow: 0 1px 2px rgba(0,0,0,0.5);
          font-size: 1.1rem;    /* small; tweak as needed */
          line-height: 1;
        }

        /* Hero background image + safe fallback */
        .hero-section {
          position: relative;
          min-height: calc(100vh - 56px);
          background-color: #001f3f; /* fallback color */
          background-image:
            linear-gradient(rgba(0,0,0,0.25), rgba(0,0,0,0.25)),
            var(--bg); /* not used; inline backgroundImage is set above */
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        .overlay {
          background: rgba(0, 0, 0, 0.55);
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          position: relative;
        }

        .hero-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }

        .text-nowrap { white-space: nowrap; }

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
          .brand-name { font-size: 1rem; }     /* even smaller on phones */
        }
        @media (min-width: 577px) and (max-width: 768px) {
          .display-4 { font-size: 2.5rem; }
        }
      `}</style>
    </>
  )
}
