// lib/mongodb.js
import mongoose from 'mongoose'

const { MONGODB_URI, MONGODB_DB } = process.env
if (!MONGODB_URI) {
  throw new Error('Please define the MONGODB_URI environment variable')
}

// Reuse a global cached connection across reloads / serverless invocations
const globalCache = globalThis.__mongooseCache || { conn: null, promise: null }
if (!globalThis.__mongooseCache) {
  globalThis.__mongooseCache = globalCache
}

async function dbConnect() {
  // Use existing connection
  if (globalCache.conn) return globalCache.conn

  // Start a new connection if none in-flight
  if (!globalCache.promise) {
    const opts = {
      bufferCommands: false,
      ...(MONGODB_DB ? { dbName: MONGODB_DB } : {}),
    }

    globalCache.promise = mongoose.connect(MONGODB_URI, opts)
      .then((m) => {
        if (process.env.NODE_ENV !== 'production') {
          console.log('✅ MongoDB connected')
        }
        return m
      })
      .catch((err) => {
        console.error('❌ MongoDB connection error:', err)
        // IMPORTANT: allow future retries
        globalCache.promise = null
        throw err
      })
  }

  // Wait for initial connection and cache it
  globalCache.conn = await globalCache.promise
  return globalCache.conn
}

export default dbConnect
