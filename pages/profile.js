// pages/profile.js
import { useContext } from 'react'
import { AuthContext } from '../context/AuthContext'
import { useRouter } from 'next/router'

export default function Profile() {
  const { user, token } = useContext(AuthContext)
  const router = useRouter()

  // If not logged in, redirect to signin
  if (typeof window !== 'undefined' && !token) {
    router.replace('/signin')
    return null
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
