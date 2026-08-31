"use client"

const FAVORITES_KEY = "drift_playground_favorites_v1"
const MAX_FAVORITES = 12

function normalize(symbol: string): string {
  return symbol.trim().toUpperCase()
}

export function readPlaygroundFavorites(): string[] {
  if (typeof window === "undefined") return []

  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed
      .map((item) => normalize(String(item)))
      .filter(Boolean)
      .filter((item, index, items) => items.indexOf(item) === index)
      .slice(0, MAX_FAVORITES)
  } catch {
    return []
  }
}

export function writePlaygroundFavorites(symbols: string[]): void {
  if (typeof window === "undefined") return

  try {
    window.localStorage.setItem(
      FAVORITES_KEY,
      JSON.stringify(
        symbols
          .map(normalize)
          .filter(Boolean)
          .filter((item, index, items) => items.indexOf(item) === index)
          .slice(0, MAX_FAVORITES),
      ),
    )
  } catch {
    /* ignore quota errors */
  }
}

export function togglePlaygroundFavorite(symbol: string): string[] {
  const normalized = normalize(symbol)
  if (!normalized) return readPlaygroundFavorites()

  const current = readPlaygroundFavorites()
  const next = current.includes(normalized)
    ? current.filter((item) => item !== normalized)
    : [normalized, ...current].slice(0, MAX_FAVORITES)

  writePlaygroundFavorites(next)
  return next
}

export function isPlaygroundFavorite(symbol: string, favorites: string[]): boolean {
  return favorites.includes(normalize(symbol))
}
