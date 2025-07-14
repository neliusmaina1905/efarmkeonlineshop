// context/AuthContext.js
import { createContext, useState, useEffect } from 'react'
import { useRouter } from 'next/router'

export const AuthContext = createContext({
  user: null,
  token: null,
  signIn: () => {},
  signOut: () => {}
})

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const router = useRouter()

  // On mount, pull from localStorage
  useEffect(() => {
    const t = localStorage.getItem('EF_KM_TOKEN')
    const u = localStorage.getItem('EF_KM_USER')
    if (t && u) {
      setToken(t)
      setUser(JSON.parse(u))
    }
  }, [])

  // Call this after sign-up or sign-in
  const signIn = ({ token, user }) => {
    localStorage.setItem('EF_KM_TOKEN', token)
    localStorage.setItem('EF_KM_USER', JSON.stringify(user))
    setToken(token)
    setUser(user)
  }

  const signOut = () => {
    localStorage.removeItem('EF_KM_TOKEN')
    localStorage.removeItem('EF_KM_USER')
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
