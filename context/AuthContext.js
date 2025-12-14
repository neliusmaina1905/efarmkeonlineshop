// context/AuthContext.js
import { createContext, useState, useEffect } from 'react'
import { useRouter } from 'next/router'

export const AuthContext = createContext({
  user: null,
  token: null,
  signIn: () => {},
  signOut: () => {},
})

const TOKEN_KEY = 'EF_KM_TOKEN'
const USER_KEY = 'EF_KM_USER'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const router = useRouter()

  // On mount, pull from localStorage (safe)
  useEffect(() => {
    if (typeof window === 'undefined') return

    try {
      const t = localStorage.getItem(TOKEN_KEY)
      const u = localStorage.getItem(USER_KEY)

      if (t && u) {
        const parsedUser = JSON.parse(u) // can throw
        setToken(t)
        setUser(parsedUser)
      }
    } catch (err) {
      // Storage is corrupted or invalid -> clear to prevent app crash
      try {
        localStorage.removeItem(TOKEN_KEY)
        localStorage.removeItem(USER_KEY)
      } catch {}
      setToken(null)
      setUser(null)
    }
  }, [])

  // Call this after sign-up or sign-in
  const signIn = ({ token: newToken, user: newUser }) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(TOKEN_KEY, newToken)
      localStorage.setItem(USER_KEY, JSON.stringify(newUser))
    }
    setToken(newToken)
    setUser(newUser)
  }

  const signOut = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
    }
    setToken(null)
    setUser(null)
    router.push('/')
  }

  return (
    <AuthContext.Provider value={{ user, token, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
