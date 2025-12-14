// pages/auctions/[id].js
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'
import mongoose from 'mongoose'

export async function getServerSideProps({ params, res }) {
  try {
    await dbConnect()

    // optional: prevent caching for SSR
    res.setHeader('Cache-Control', 'no-store')

    const id = params?.id
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return { notFound: true }
    }

    const now = new Date()

    const rows = await Auction.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(id) } },

      // Join products referenced by items[]
      {
        $lookup: {
          from: 'products',
          let: { itemIds: '$items' },
          pipeline: [
            { $match: { $expr: { $in: ['$_id', '$$itemIds'] } } },
            { $match: { sold: { $ne: true } } },

            // only project what the page needs
            {
              $project: {
                name: 1,
                title: 1,
                price: 1,
                quantity: 1,
                stock: 1,
                available: 1,
                images: 1,
                photos: 1,
                description: 1,
                farmerUploads: 1,
              },
            },
          ],
          as: 'prods',
        },
      },

      // Compute total available goats = sum(quantity || 1)
      {
        $addFields: {
          totalAvailable: {
            $sum: {
              $map: {
                input: '$prods',
                as: 'p',
                in: { $ifNull: ['$$p.quantity', 1] },
              },
            },
          },
        },
      },

      // Build a flattened photos array from approved farmerUploads
      {
        $addFields: {
          approvedPhotos: {
            $reduce: {
              input: '$prods',
              initialValue: [],
              in: {
                $concatArrays: [
                  '$$value',
                  {
                    $map: {
                      input: {
                        $filter: {
                          input: { $ifNull: ['$$this.farmerUploads', []] },
                          as: 'fu',
                          cond: {
                            $and: [
                              { $eq: ['$$fu.approved', true] },
                              { $ne: ['$$fu.removed', true] },
                              { $ne: ['$$fu.imageUrl', null] },
                              { $ne: ['$$fu.imageUrl', ''] },
                            ],
                          },
                        },
                      },
                      as: 'fu2',
                      in: {
                        _id: {
                          $ifNull: [
                            { $toString: '$$fu2._id' },
                            { $concat: [{ $toString: '$$this._id' }, '-upload'] },
                          ],
                        },
                        image: '$$fu2.imageUrl',
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      },

      // Keep only required auction fields + computed fields
      {
        $project: {
          title: 1,
          description: 1,
          location: 1,
          startTime: 1,
          endTime: 1,
          totalAvailable: 1,
          prods: 1,
          approvedPhotos: 1,
        },
      },
    ])

    if (!rows?.length) return { notFound: true }
    const a = rows[0]

    // ✅ sanitize product images (avoid undefined/empty strings)
    const products = (a.prods || []).map((p) => {
      const rawImages = Array.isArray(p.images) ? p.images : Array.isArray(p.photos) ? p.photos : []
      const images = rawImages.filter((x) => typeof x === 'string' && x.trim())

      return {
        _id: String(p._id),
        name: p.name || p.title || 'Goat lot',
        price: typeof p.price === 'number' ? p.price : 0,
        quantity:
          Number.isFinite(p.quantity) ? p.quantity :
          Number.isFinite(p.stock) ? p.stock :
          Number.isFinite(p.available) ? p.available : null,
        images,
        shortDescription: p.description ? String(p.description).slice(0, 120) : '',
      }
    })

    const photos = (a.approvedPhotos || []).filter(
      (ph) => ph && typeof ph.image === 'string' && ph.image.trim()
    )

    return {
      props: {
        error: null,
        auction: {
          _id: String(a._id),
          title: a.title ?? '',
          description: a.description ?? '',
          location: a.location ?? '',
          startTime: a.startTime ? new Date(a.startTime).toISOString() : null,
          endTime: a.endTime ? new Date(a.endTime).toISOString() : null,
          totalAvailable: a.totalAvailable || 0,
        },
        products,
        photos,
      },
    }
  } catch (err) {
    console.error('Error loading auction detail page', err)
    return {
      props: {
        error: err.message || 'Failed to load auction.',
        auction: null,
        products: [],
        photos: [],
      },
    }
  }
}
