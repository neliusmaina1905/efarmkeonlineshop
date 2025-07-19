// lib/mongodb.js
import mongoose from 'mongoose'

const MONGODB_URI = process.env.MONGODB_URI
if (!MONGODB_URI) {
  throw new Error(
    'Please define the MONGODB_URI environment variable inside .env.local'
  )
}

// Create (or reuse) a global cache object. This prevents
// opening new connections on every hot reload in development.
const globalCache = globalThis.__mongooseCache || { conn: null, promise: null }
if (!globalThis.__mongooseCache) {
  globalThis.__mongooseCache = globalCache
}

async function dbConnect() {
  // If we’ve already established a connection, use it
  if (globalCache.conn) {
    return globalCache.conn
  }

  // If we’re already connecting, wait for that promise
  if (!globalCache.promise) {
    const opts = {
      bufferCommands: false,
      useNewUrlParser: true,
      useUnifiedTopology: true,
    }

    globalCache.promise = mongoose
      .connect(MONGODB_URI, opts)
      .then((mongooseInstance) => {
        console.log('✅ MongoDB connected')
        return mongooseInstance
      })
      .catch((err) => {
        console.error('❌ MongoDB connection error:', err)
        // rethrow so callers also see the error
        throw err
      })
  }

  // Wait for initial connection to resolve, then cache it
  globalCache.conn = await globalCache.promise
  return globalCache.conn
}

export default dbConnect
