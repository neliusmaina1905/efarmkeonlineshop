// pages/profile.js
import { useContext, useEffect } from 'react'
import { AuthContext } from '../context/AuthContext'
import { useRouter } from 'next/router'

export const dynamic = 'force-dynamic' // prevents static pre-render errors

export default function Profile() {
  const { user, token } = useContext(AuthContext)
  const router = useRouter()

  useEffect(() => {
    if (!token) {
      router.replace('/signin')
    }
  }, [token, router])

  if (!token || !user) {
    return <p>Loading profile...</p>
  }

  return (
    <>
      <h1>Your Profile</h1>
      <p><strong>Name:</strong>  {user.name}</p>
      <p><strong>Email:</strong> {user.email}</p>
      <p><strong>ID:</strong>    {user.id}</p>
    </>
  )
}
