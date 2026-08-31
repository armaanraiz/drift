import type { UserProfile } from "@/lib/api"

const TOKEN_KEY = "drift_access_token"
const USER_KEY = "drift_user_profile"

export function persistAuth(token: string, user: UserProfile): void {
  if (typeof window === "undefined") {
    return
  }
  window.localStorage.setItem(TOKEN_KEY, token)
  window.localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearAuth(): void {
  if (typeof window === "undefined") {
    return
  }
  window.localStorage.removeItem(TOKEN_KEY)
  window.localStorage.removeItem(USER_KEY)
}

export function readToken(): string | null {
  if (typeof window === "undefined") {
    return null
  }
  return window.localStorage.getItem(TOKEN_KEY)
}

export function readStoredUser(): UserProfile | null {
  if (typeof window === "undefined") {
    return null
  }
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) {
    return null
  }
  try {
    return JSON.parse(raw) as UserProfile
  } catch {
    return null
  }
}
