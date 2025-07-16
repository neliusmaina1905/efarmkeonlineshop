// pages/index.js
import Head from 'next/head'
import Link from 'next/link'

export default function Home() {
  return (
    <>
      <Head>
        <title>EfarmerKE | Marketplace for Goats</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Bootstrap Icons for phone & WhatsApp */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.10.5/font/bootstrap-icons.css"
        />
      </Head>

      {/* Hero Section */}
      <section
        className="d-flex align-items-center justify-content-center text-center text-white"
        style={{
          background: 'linear-gradient(135deg, #0a2540 0%, #001f3f 100%)',
          minHeight: 'calc(100vh - 56px)',
          padding: '0 1rem',
        }}
      >
        <div>
          <h1 className="display-4 fw-bold mb-3">Welcome to EfarmerKE</h1>
          <p className="lead mb-4">
            Kenya’s premier online marketplace for quality goats.
            <br />
            Enjoy seamless payments, real-time tracking, and verified sellers.
          </p>

          {/* ← Three buttons in one line */}
          <div className="d-flex justify-content-center gap-3 mb-5">
            <Link href="/products" prefetch={false} legacyBehavior>
              <a className="btn btn-success btn-lg px-4">Browse Goats</a>
            </Link>

            <Link href="/auctions" prefetch={false} legacyBehavior>
              <a className="btn btn-outline-light btn-lg px-4">
                Upcoming Auctions
              </a>
            </Link>

            <a
              href="https://sokomoja360-app.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline-light btn-lg px-4"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
            >
              Visit Sokomoja360
            </a>
          </div>

          <p className="lead">
            Sokomoja360 is your all‑in‑one Kenyan marketplace for buying and
            selling everything else—fresh produce, artisan crafts,
            electronics, home goods, and more.
          </p>

          {/* Icon‑only Call & WhatsApp */}
          <div className="d-flex justify-content-center gap-4 mt-4">
            <a
              href="tel:+254704155710"
              className="text-white fs-2"
              title="Call us"
            >
              <i className="bi bi-telephone-fill"></i>
            </a>
            <a
              href="https://wa.me/254719204143"
              target="_blank"
              rel="noopener noreferrer"
              className="text-success fs-2"
              title="Chat on WhatsApp"
            >
              <i className="bi bi-whatsapp"></i>
            </a>
          </div>
        </div>
      </section>
    </>
  )
}
