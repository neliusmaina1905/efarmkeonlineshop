// pages/index.js
import Head from 'next/head'
import { useRouter } from 'next/router'

export default function Home() {
  const { basePath } = useRouter()
  const asset = (p) => `${basePath || ''}${p}`

  return (
    <>
      <Head>
        <title>EfarmerKE | Under Maintenance</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.10.5/font/bootstrap-icons.css"
        />
      </Head>

      {/* Maintenance Hero Section (keeps theme colors + background image) */}
      <section
        className="hero-section text-white"
        style={{ backgroundImage: `url('${asset('/goats-hero.jpg')}')` }}
      >
        <div className="overlay">
          <div className="container-fluid px-3 text-center hero-content">
            <div className="gears mb-3" aria-hidden="true">
              <i className="bi bi-gear-fill gear gear-1"></i>
              <i className="bi bi-gear-fill gear gear-2"></i>
              <i className="bi bi-gear-fill gear gear-3"></i>
            </div>

            <h1 className="display-4 fw-bold mb-3">We’re Under Maintenance</h1>

            <p className="lead mb-4">
              We’re currently performing scheduled updates to improve your
              experience.
              <br />
              Please check back shortly.
            </p>

            <div className="badge-wrap">
              <span className="status-badge">
                <i className="bi bi-tools me-2"></i>
                Maintenance in progress
              </span>
            </div>
          </div>
        </div>
      </section>

      <style jsx>{`
        .hero-section {
          position: relative;
          min-height: calc(100vh - 56px);
          background-color: #001f3f; /* theme fallback */
          background-size: contain;
          background-repeat: no-repeat;
          background-position: center top;
        }

        .overlay {
          background: rgba(0, 0, 0, 0.6);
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

        /* Status badge */
        .badge-wrap {
          margin-top: 0.25rem;
        }
        .status-badge {
          display: inline-flex;
          align-items: center;
          padding: 0.5rem 0.9rem;
          border-radius: 999px;
          background: rgba(0, 43, 107, 0.55); /* theme blue */
          border: 1px solid rgba(255, 180, 0, 0.35); /* gold tint */
          color: #f8f9fa;
          font-weight: 600;
          letter-spacing: 0.02em;
        }

        /* Gear icons + animation */
        .gears {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.75rem;
          filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4));
        }

        .gear {
          color: #ffb400; /* gold */
          opacity: 0.95;
        }

        .gear-1 {
          font-size: 3.25rem;
          animation: spin 2.6s linear infinite;
        }
        .gear-2 {
          font-size: 2.6rem;
          margin-top: 0.6rem;
          animation: spinReverse 2.1s linear infinite;
        }
        .gear-3 {
          font-size: 2.1rem;
          margin-top: -0.25rem;
          animation: spin 3.2s linear infinite;
        }

        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        @keyframes spinReverse {
          from {
            transform: rotate(360deg);
          }
          to {
            transform: rotate(0deg);
          }
        }

        /* Mobile tweaks */
        @media (max-width: 576px) {
          .display-4 {
            font-size: 1.75rem;
          }
          .lead {
            font-size: 1rem;
          }
          .hero-section {
            background-size: cover;
            background-position: center;
          }
          .gear-1 {
            font-size: 2.8rem;
          }
          .gear-2 {
            font-size: 2.25rem;
          }
          .gear-3 {
            font-size: 1.9rem;
          }
        }
      `}</style>
    </>
  )
}
