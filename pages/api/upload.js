// pages/api/upload.js
import formidable from 'formidable-serverless'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

export const config = {
  api: {
    bodyParser: false // Let formidable parse multipart/form-data
  }
}

// Env
const spacesEndpoint = process.env.DO_SPACE_ENDPOINT // e.g. https://nyc3.digitaloceanspaces.com
const spacesBucket = process.env.DO_SPACE_BUCKET    // e.g. sokomoja360

if (!spacesEndpoint || !spacesBucket) {
  // fail early in production rather than random crashes
  console.warn('⚠️ Missing DO_SPACE_ENDPOINT or DO_SPACE_BUCKET')
}

// Derive region from endpoint hostname (e.g. "nyc3")
const region = spacesEndpoint ? new URL(spacesEndpoint).hostname.split('.')[0] : 'us-east-1'

// S3 client (Spaces)
const s3 = new S3Client({
  region,
  endpoint: spacesEndpoint,
  forcePathStyle: true, // helps with S3-compatible endpoints in some setups
  credentials: {
    accessKeyId: process.env.DO_SPACE_KEY || '',
    secretAccessKey: process.env.DO_SPACE_SECRET || ''
  }
})

// Limits + allowlist
const MAX_FILE_BYTES = 15 * 1024 * 1024 // 15MB (tune this)
const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime'
])

function safeExt(originalFilename = '', mimetype = '') {
  const extFromName = path.extname(originalFilename).toLowerCase()
  if (extFromName && extFromName.length <= 10) return extFromName

  // fallback if no extension
  if (mimetype === 'image/jpeg') return '.jpg'
  if (mimetype === 'image/png') return '.png'
  if (mimetype === 'image/webp') return '.webp'
  if (mimetype === 'image/gif') return '.gif'
  if (mimetype === 'video/mp4') return '.mp4'
  if (mimetype === 'video/webm') return '.webm'
  if (mimetype === 'video/quicktime') return '.mov'
  return ''
}

function makeKey(originalFilename, mimetype) {
  const ext = safeExt(originalFilename, mimetype)
  const id = crypto.randomBytes(12).toString('hex')
  const ts = Date.now()
  return `products/${ts}-${id}${ext}`
}

function publicUrlForKey(key) {
  // Ensure no double slashes
  const base = String(spacesEndpoint || '').replace(/\/+$/, '')
  return `${base}/${spacesBucket}/${key}`
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  // Configure formidable with limits
  const form = new formidable.IncomingForm({
    multiples: false,
    maxFileSize: MAX_FILE_BYTES,
    keepExtensions: true
  })

  let tempPath = null

  try {
    const { files } = await new Promise((resolve, reject) => {
      form.parse(req, (err, _fields, files) => {
        if (err) reject(err)
        else resolve({ files })
      })
    })

    const file = files?.file
    if (!file) {
      return res.status(400).json({ error: 'No file uploaded (field name must be "file")' })
    }

    const filepath = file.filepath || file.path
    tempPath = filepath || null

    if (!filepath) {
      return res.status(400).json({ error: 'No file path returned by formidable' })
    }

    const mimetype = file.mimetype || 'application/octet-stream'
    if (!ALLOWED_MIME.has(mimetype)) {
      safeUnlink(filepath)
      return res.status(400).json({ error: `Unsupported file type: ${mimetype}` })
    }

    // Enforce size (formidable also enforces, but this is extra safety)
    const size = Number(file.size || 0)
    if (size > MAX_FILE_BYTES) {
      safeUnlink(filepath)
      return res.status(413).json({ error: `File too large. Max is ${MAX_FILE_BYTES} bytes.` })
    }

    const key = makeKey(file.originalFilename, mimetype)

    // Stream upload (NO buffering full file in memory)
    const stream = fs.createReadStream(filepath)

    const command = new PutObjectCommand({
      Bucket: spacesBucket,
      Key: key,
      Body: stream,
      ACL: 'public-read',
      ContentType: mimetype
    })

    await s3.send(command)

    // Cleanup temp file
    safeUnlink(filepath)

    return res.status(200).json({ url: publicUrlForKey(key) })
  } catch (err) {
    // Handle formidable "maxFileSize exceeded" nicely
    const msg = String(err?.message || err)
    if (msg.toLowerCase().includes('maxfilesize') || msg.toLowerCase().includes('max file size')) {
      if (tempPath) safeUnlink(tempPath)
      return res.status(413).json({ error: 'File too large' })
    }

    console.error('Upload error:', err)
    if (tempPath) safeUnlink(tempPath)
    return res.status(500).json({ error: 'Upload failed' })
  }
}

function safeUnlink(p) {
  try {
    fs.unlinkSync(p)
  } catch {
    // ignore
  }
}
