'use server'

import { auth, currentUser } from '@clerk/nextjs/server'

export interface AuthenticatedUser {
  id: string
  email: string | undefined
  firstName: string | null
  lastName: string | null
  fullName: string
  username: string | null
  imageUrl: string
  createdAt: number
  updatedAt: number
}

export type UserDetailsResult =
  | { success: true; user: AuthenticatedUser }
  | { success: false; error: string }

export async function getUserDetails(): Promise<UserDetailsResult> {
  try {
    // Read the session server-side; never trust a user id from the client.
    const { userId } = await auth()

    if (!userId) {
      return { success: false, error: 'Not authenticated' }
    }

    const user = await currentUser()

    if (!user) {
      return { success: false, error: 'User not found' }
    }

    return {
      success: true,
      user: {
        id: user.id,
        email: user.emailAddresses[0]?.emailAddress,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
        username: user.username,
        imageUrl: user.imageUrl,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    }
  } catch (error) {
    console.error('Error fetching user details:', error)
    return { success: false, error: 'Failed to fetch user details' }
  }
}

// Lightweight variant: only the session user id.
export async function getUserId(): Promise<{ userId: string | null }> {
  const { userId } = await auth()
  return { userId }
}
