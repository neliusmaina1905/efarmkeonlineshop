// pages/index.js
import Head from 'next/head'
import Link from 'next/link'
import dynamic from 'next/dynamic'

// Lazy-load the homepage-only announcement bar (client-side only because it uses localStorage)
const HomeAnnouncement = dynamic(() => import('../components/HomeAnnouncement'), { ssr: false })

export default function Home() {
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

      {/* Hero Section */}
      <section
        className="d-flex align-items-center justify-content-center text-center text-white"
        style={{
          background: 'linear-gradient(135deg, #0a2540 0%, #001f3f 100%)',
          minHeight: 'calc(100vh - 56px)',
          padding: '0 1rem',
        }}
      >
        <div className="container-fluid px-3">
          <h1 className="display-4 fw-bold mb-3 text-nowrap">
            Welcome to EfarmerKE
          </h1>
          <p className="lead mb-4">
            Kenya’s premier online marketplace for quality goats.
            <br />
            Enjoy seamless payments, real-time tracking, and verified sellers.
          </p>

          {/* Buttons + Google Play in a 2×2 grid */}
          <div
            className="mb-4"
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto auto',
              columnGap: '0.5rem',
              rowGap: '0.5rem',
              justifyContent: 'center',
            }}
          >
            {/* Browse Goats */}
            <Link href="/products" prefetch={false} legacyBehavior>
              <a className="btn btn-success btn-lg px-2 px-md-4">
                Browse Goats
              </a>
            </Link>

            {/* Visit Sokomoja360 */}
            <a
              href="https://sokomoja360.co.ke/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline-light btn-lg px-2 px-md-4"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
            >
              Visit Sokomoja360
            </a>

            {/* empty cell */}
            <div />

            {/* SM360 label + badge under Visit button */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <span className="text-white fw-bold mb-1">SM360</span>
              <a
                href="https://play.google.com/store/apps/details?id=ke.co.sokomoja360.app"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline-light btn-lg px-2 px-md-4"
                style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
              >
                <img
                  src="https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png"
                  alt="Get it on Google Play"
                  style={{ height: '60px' }}
                />
              </a>
            </div>
          </div>

          <p className="lead mb-4">
            Sokomoja360 is your all-in-one Kenyan marketplace for buying and
            selling everything else—fresh produce, artisan crafts,
            electronics, home goods, and more.
          </p>

          {/* Upcoming Auctions button */}
          <div className="text-center mb-5">
            <Link href="/auctions" prefetch={false} legacyBehavior>
              <a className="btn btn-outline-light btn-lg px-3 px-md-4">
                Upcoming Auctions
              </a>
            </Link>
          </div>
        </div>
      </section>

      {/* Fixed-position call & WhatsApp icons */}
      <a
        href="tel:+254704155710"
        className="call-icon text-white"
        aria-label="Call us"
      >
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
        .call-icon {
          left: 1rem;
        }
        .whatsapp-icon {
          right: 1rem;
          color: #25d366;
        }

        /* Responsive tweaks */
        @media (max-width: 576px) {
          .display-4 {
            font-size: 1.75rem;
          }
          .lead {
            font-size: 1rem;
          }
          .btn-lg {
            font-size: 1rem;
            line-height: 1.4;
          }
        }
        @media (min-width: 577px) and (max-width: 768px) {
          .display-4 {
            font-size: 2.5rem;
          }
        }
      `}</style>
    </>
  )
}
