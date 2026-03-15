// pages/index.js
import Head from 'next/head'
import { useRouter } from 'next/router'

export default function Home() {
  const { basePath } = useRouter()
  const asset = (p) => `${basePath || ''}${p}`

  return (
    <>
      <Head>
        <title>EfarmerKE | Buy & Sell Goats in Kenya</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      {/* Hero Section */}
      <section
        className="hero-section text-white"
        style={{ backgroundImage: `url('${asset('/goats-hero.jpg')}')` }}
      >
        <div className="overlay">
          <div className="container text-center hero-content">

            <h1 className="display-4 fw-bold mb-3">
              Welcome to EfarmerKE
            </h1>

            <p className="lead mb-4">
              Kenya’s trusted online marketplace for buying and selling goats.
              <br />
              Connect farmers and buyers easily across the country.
            </p>

            <div className="mt-3">
              <a href="/marketplace" className="btn btn-warning btn-lg me-3">
                Browse Goats
              </a>

              <a href="/sell" className="btn btn-outline-light btn-lg">
                Sell Your Goats
              </a>
            </div>

          </div>
        </div>
      </section>

      <style jsx>{`
        .hero-section {
          position: relative;
          min-height: 100vh;
          background-color: #001f3f;
          background-size: cover;
          background-repeat: no-repeat;
          background-position: center;
        }

        .overlay {
          background: rgba(0, 0, 0, 0.6);
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .hero-content {
          max-width: 700px;
        }

        @media (max-width: 576px) {
          .display-4 {
            font-size: 2rem;
          }

          .lead {
            font-size: 1rem;
          }
        }
      `}</style>
    </>
  )
}
