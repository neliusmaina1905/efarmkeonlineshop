// pages/api/auth/[...nextauth].js
import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import dbConnect from '../../../lib/mongodb'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email:    { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const { email, password } = credentials || {}
        if (!email || !password) return null

        await dbConnect()

        // 1) ENV-BASED ADMIN LOGIN (main dashboard)
        const adminEmail = process.env.ADMIN_EMAIL
        const adminPassword = process.env.ADMIN_PASSWORD

        if (
          adminEmail &&
          adminPassword &&
          email.toLowerCase() === adminEmail.toLowerCase() &&
          password === adminPassword
        ) {
          return {
            id: 'admin',
            name: 'Platform Admin',
            email: adminEmail,
            role: 'admin',
          }
        }

        // 2) DB USER (sub-admins created via /api/subadmins/register)
        const user = await User.findOne({ email: email.toLowerCase() }).lean()
        if (!user) {
          return null
        }

        const ok = await bcrypt.compare(password, user.passwordHash)
        if (!ok) {
          return null
        }

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role || 'subadmin', // default for invited users
          phone: user.phone || null,
          constituency: user.constituency || null,
          ward: user.ward || null,
        }
      },
    }),
  ],

  session: {
    strategy: 'jwt',
  },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role
        token.phone = user.phone
        token.constituency = user.constituency
        token.ward = user.ward
      }
      return token
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.role = token.role || 'subadmin'
        session.user.phone = token.phone || null
        session.user.constituency = token.constituency || null
        session.user.ward = token.ward || null
      }
      return session
    },
  },

  pages: {
    // your custom sign-in page
    signIn: '/auth/signin',
  },

  secret: process.env.NEXTAUTH_SECRET,
}

export default NextAuth(authOptions)
