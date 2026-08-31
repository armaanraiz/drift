export type DriftPreferences = {
  realtimeAlerts: boolean
  weeklyDigest: boolean
  reducedMotion: boolean
  defaultCurrency: "USD" | "AUD"
}

const PREFS_KEY = "drift_preferences_v1"

export const DEFAULT_PREFERENCES: DriftPreferences = {
  realtimeAlerts: true,
  weeklyDigest: true,
  reducedMotion: false,
  defaultCurrency: "USD",
}

export function readPreferences(): DriftPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return DEFAULT_PREFERENCES
    const parsed = JSON.parse(raw) as Partial<DriftPreferences>
    return { ...DEFAULT_PREFERENCES, ...parsed }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

export function writePreferences(prefs: DriftPreferences): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* ignore quota errors */
  }
}
