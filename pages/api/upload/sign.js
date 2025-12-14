// pages/api/upload/sign.js
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import crypto from 'crypto'
import path from 'path'

const spacesEndpoint = process.env.DO_SPACE_ENDPOINT
const spacesBucket = process.env.DO_SPACE_BUCKET

if (!spacesEndpoint || !spacesBucket) {
  console.warn('⚠️ Missing DO_SPACE_ENDPOINT or DO_SPACE_BUCKET in env')
}

const region = spacesEndpoint
  ? new URL(spacesEndpoint).hostname.split('.')[0]
  : 'us-east-1'

const s3 = new S3Client({
  region,
  endpoint: spacesEndpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.DO_SPACE_KEY || '',
    secretAccessKey: process.env.DO_SPACE_SECRET || ''
  }
})

const MAX_FILE_BYTES = 15 * 1024 * 1024 // 15MB
const ALLOWED_MIME = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime'
])

function safeExt(filename = '') {
  const ext = path.extname(filename).toLowerCase()
  return ext && ext.length <= 10 ? ext : ''
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    const { filename, contentType, size } = req.body || {}

    if (!filename || !contentType || !Number.isFinite(Number(size))) {
      return res.status(400).json({ error: 'filename, contentType, size required' })
    }
    if (!ALLOWED_MIME.has(contentType)) {
      return res.status(400).json({ error: `Unsupported type: ${contentType}` })
    }
    if (Number(size) > MAX_FILE_BYTES) {
      return res.status(413).json({ error: 'File too large' })
    }

    const id = crypto.randomBytes(12).toString('hex')
    const ext = safeExt(filename)
    const key = `products/${Date.now()}-${id}${ext}`

    const command = new PutObjectCommand({
      Bucket: spacesBucket,
      Key: key,
      ContentType: contentType,
      ACL: 'public-read'
    })

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 60 })

    const base = String(spacesEndpoint || '').replace(/\/+$/, '')
    // ✅ Works when DO_SPACE_ENDPOINT is like https://nyc3.digitaloceanspaces.com
    const publicUrl = `${base}/${spacesBucket}/${key}`

    return res.status(200).json({ uploadUrl, publicUrl, key })
  } catch (e) {
    console.error('sign upload error:', e)
    return res.status(500).json({ error: 'Failed to sign upload' })
  }
}
