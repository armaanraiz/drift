const WELCOME_TOUR_KEY_PREFIX = "drift_welcome_tour"

function keyFor(userId: number): string {
  return `${WELCOME_TOUR_KEY_PREFIX}:${userId}`
}

export function markWelcomeTourPending(userId: number): void {
  if (typeof window === "undefined") {
    return
  }

  window.localStorage.setItem(keyFor(userId), "pending")
}

export function shouldShowWelcomeTour(userId: number): boolean {
  if (typeof window === "undefined") {
    return false
  }

  return window.localStorage.getItem(keyFor(userId)) === "pending"
}

export function dismissWelcomeTour(userId: number): void {
  if (typeof window === "undefined") {
    return
  }

  window.localStorage.removeItem(keyFor(userId))
}
