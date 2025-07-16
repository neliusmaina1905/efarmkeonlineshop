//pages/auctions/[id].js
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import Link from 'next/link'
import { AuthContext } from '../../context/AuthContext'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'

export default function AuctionDetail({ auction }) {
  const { user } = useContext(AuthContext)
  const [bids, setBids] = useState([])
  const [bidAmt, setBidAmt] = useState('')

  useEffect(() => {
    fetch(`/api/auctions/${auction._id}/bids`)
      .then(r => r.json())
      .then(setBids)
  }, [auction._id])

  const placeBid = async () => {
    if (!user) return
    await fetch(`/api/auctions/${auction._id}/bids`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: Number(bidAmt) }),
    })
    setBidAmt('')
    setBids(await (await fetch(`/api/auctions/${auction._id}/bids`)).json())
  }

  return (
    <>
      <Head><title>{auction.title} • EfarmerKE</title></Head>
      <main className="container py-4">
        <h2>{auction.title}</h2>
        <p>{auction.description}</p>
        <p>
          <strong>Location:</strong> {auction.location}<br/>
          <strong>Starts:</strong> {new Date(auction.startTime).toLocaleString()}<br/>
          <strong>Ends:</strong>   {new Date(auction.endTime).toLocaleString()}
        </p>

        <h4>Bids</h4>
        <ul className="list-group mb-4">
          {bids.map(b => (
            <li key={b._id} className="list-group-item">
              {b.userName} bid KSH {b.amount} on{' '}
              {new Date(b.createdAt).toLocaleTimeString()}
            </li>
          ))}
        </ul>

        <div className="input-group mb-3" style={{ maxWidth: '200px' }}>
          <input
            type="number"
            className="form-control"
            placeholder="Your bid"
            value={bidAmt}
            onChange={e => setBidAmt(e.target.value)}
          />
          <button className="btn btn-primary" onClick={placeBid}>
            Place Bid
          </button>
        </div>

        <Link href="/auctions" legacyBehavior>
          <a className="btn btn-outline-secondary">← Back to Auctions</a>
        </Link>
      </main>
    </>
  )
}

export async function getStaticPaths() {
  await dbConnect()
  const all = await Auction.find({ startTime: { $gte: new Date() } })
  return {
    paths: all.map(a => ({ params: { id: a._id.toString() } })),
    fallback: 'blocking',
  }
}

export async function getStaticProps({ params }) {
  await dbConnect()
  const a = await Auction.findById(params.id).lean()
  if (!a) return { notFound: true }
  return {
    props: {
      auction: {
        _id:         a._id.toString(),
        title:       a.title,
        description: a.description || '',
        location:    a.location || '',
        startTime:   a.startTime.toISOString(),
        endTime:     a.endTime.toISOString(),
      }
    },
    revalidate: 30,
  }
}
