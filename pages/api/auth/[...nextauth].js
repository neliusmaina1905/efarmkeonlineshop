// pages/api/auth/[...nextauth].js
import NextAuth from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"

// TIP: replace this with a real user lookup (e.g., Mongo users + hashed passwords).
async function verifyUser({ email, password }) {
  // Demo users:
  if (email === "admin@efarmer.co.ke" && password === "supersecret") {
    return { id: "1", name: "Admin", email, role: "admin" }
  }
  if (email === "user@efarmer.co.ke" && password === "userpass") {
    return { id: "2", name: "Regular User", email, role: "user" }
  }
  return null
}

// Exportable authOptions so API routes can reuse it
export const authOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email:    { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const user = await verifyUser(credentials || {})
        return user // null to reject
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user }) {
      // Persist role on first login
      if (user?.role) token.role = user.role
      return token
    },
    async session({ session, token }) {
      // Expose role to client/server
      session.user.role = token.role || "user"
      return session
    },
  },
  pages: {
    signIn: "/signin", // your custom sign-in page
  },
  // Required in prod (set in Vercel env)
  secret: process.env.NEXTAUTH_SECRET,
}

export default NextAuth(authOptions)
