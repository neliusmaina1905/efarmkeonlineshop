// pages/api/upload.js

import formidable from 'formidable-serverless'
import fs from 'fs'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

export const config = {
  api: {
    bodyParser: false,  // Let formidable parse multipart/form-data
  },
}

// Read endpoint and bucket from env
const spacesEndpoint = process.env.DO_SPACE_ENDPOINT  // e.g. https://nyc3.digitaloceanspaces.com
const spacesBucket   = process.env.DO_SPACE_BUCKET    // e.g. sokomoja360

// Derive region from endpoint hostname (e.g. "nyc3")
const region = new URL(spacesEndpoint).hostname.split('.')[0]

const s3 = new S3Client({
  region,
  endpoint: spacesEndpoint,
  credentials: {
    accessKeyId: process.env.DO_SPACE_KEY,
    secretAccessKey: process.env.DO_SPACE_SECRET,
  },
})

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  const form = new formidable.IncomingForm()

  try {
    // Parse the request to get the uploaded file
    const { files } = await new Promise((resolve, reject) => {
      form.parse(req, (err, _fields, files) => {
        if (err) reject(err)
        else resolve({ files })
      })
    })

    const file = files.file
    const filepath = file.filepath || file.path
    if (!filepath) {
      return res.status(400).json({ error: 'No file path returned by formidable' })
    }

    // Read file into a Buffer
    const fileBuffer = fs.readFileSync(filepath)
    const filename   = `${Date.now()}-${file.originalFilename}`
    const key        = `products/${filename}`

    // Upload to Spaces
    const command = new PutObjectCommand({
      Bucket: spacesBucket,
      Key: key,
      Body: fileBuffer,
      ACL: 'public-read',
      ContentType: file.mimetype,
    })
    await s3.send(command)

    // Construct public URL
    const publicUrl = `${spacesEndpoint}/${spacesBucket}/${key}`
    return res.status(200).json({ url: publicUrl })

  } catch (err) {
    console.error('Upload error:', err)
    return res.status(500).json({ error: err.message })
  }
}
