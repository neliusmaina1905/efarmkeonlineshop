// pages/index.js
import Head from 'next/head'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'

// Homepage-only announcement (uses localStorage, so disable SSR)
const HomeAnnouncement = dynamic(
  () => import('../components/HomeAnnouncement'),
  { ssr: false }
)

export default function Home() {
  const { basePath } = useRouter()
  const asset = (p) => `${basePath || ''}${p}`

  return (
    <>
      <Head>
        <title>EfarmerKE | Marketplace for Goats</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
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
        style={{ backgroundImage: `url('${asset('/goats-hero.jpg')}')` }}
      >
        <div className="overlay">
          <div className="container-fluid px-3 text-center hero-content">
            <h1 className="display-4 fw-bold mb-3 text-nowrap">
              Welcome to EfarmerKE
            </h1>
            <p className="lead mb-4">
              Kenya’s premier online marketplace for quality goats.
              <br />
              Enjoy seamless payments, real-time tracking, and verified sellers.
            </p>

            {/* Browse Goats button */}
            <div className="mb-4 d-grid" style={{ justifyContent: 'center' }}>
              <Link href="/products" prefetch={false} legacyBehavior>
                <a className="btn btn-success btn-lg px-3 px-md-4">
                  Browse Goats
                </a>
              </Link>
            </div>

            {/* Upcoming Auctions button with visible gold color */}
            <div className="text-center mb-5">
              <Link href="/auctions" prefetch={false} legacyBehavior>
                <a className="btn btn-auctions btn-lg px-3 px-md-4">
                  Upcoming Auctions
                </a>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Partners section */}
      <section className="partners-section py-5">
        <div className="container text-center">
          <h2 className="mb-4 fw-bold text-primary">Our Partners</h2>
          <div className="row justify-content-center">
            {/* Baringo County */}
            <div className="col-6 col-md-3 mb-4">
              <div className="partner-card">
                <img
                  src={asset('/Baring county logo.png')}
                  alt="Baringo County Government Logo"
                  className="img-fluid partner-logo"
                />
                <p className="mt-2 mb-0 partner-name">
                  Baringo County Government
                </p>
              </div>
            </div>

            {/* KCB Bank */}
            <div className="col-6 col-md-3 mb-4">
              <div className="partner-card">
                <img
                  src={asset('/KCB BANK LOGO.png')}
                  alt="KCB Bank Logo"
                  className="img-fluid partner-logo"
                />
                <p className="mt-2 mb-0 partner-name">KCB Bank</p>
              </div>
            </div>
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
        .hero-section {
          position: relative;
          min-height: calc(100vh - 56px);
          background-color: #001f3f; /* fallback behind the image */
          background-size: contain; /* zoomed-out: show more of the image */
          background-repeat: no-repeat;
          background-position: center top;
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

        /* Custom gold button for Upcoming Auctions */
        .btn-auctions {
          background-color: #ffb400;
          color: #001f3f;
          font-weight: 600;
          border: none;
        }
        .btn-auctions:hover {
          background-color: #e0a800;
          color: #fff;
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

        /* Partners section */
        .partners-section {
          background-color: #f8f9fa;
        }

        .partner-card {
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .partner-logo {
          max-height: 80px;
          object-fit: contain;
        }

        .partner-name {
          font-weight: 600;
          font-size: 0.95rem;
        }

        /* On very small screens, revert to cover to avoid empty bands */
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
          .hero-section {
            background-size: cover;
            background-position: center;
          }
        }
      `}</style>
    </>
  )
}
