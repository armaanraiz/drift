type CpiEntry = { year: number; value: number }
export type CpiData = { US: CpiEntry[]; AUS: CpiEntry[] }

let cached: CpiData | null = null
let fetchPromise: Promise<CpiData> | null = null

const WORLD_BANK_URL =
  "https://api.worldbank.org/v2/country/AUS;USA/indicator/FP.CPI.TOTL.ZG?format=json&per_page=200&date=2000:2026"

function parseWorldBankResponse(pages: unknown[]): CpiData {
  const entries = (pages[1] ?? []) as Array<{
    country: { id: string }
    date: string
    value: number | null
  }>

  const us: CpiEntry[] = []
  const aus: CpiEntry[] = []

  for (const e of entries) {
    if (e.value == null) continue
    const entry = { year: parseInt(e.date, 10), value: e.value }
    if (e.country.id === "US" || e.country.id === "USA") us.push(entry)
    else if (e.country.id === "AU" || e.country.id === "AUS") aus.push(entry)
  }

  us.sort((a, b) => a.year - b.year)
  aus.sort((a, b) => a.year - b.year)

  return { US: us, AUS: aus }
}

export async function fetchInflationData(): Promise<CpiData> {
  if (cached) return cached
  if (fetchPromise) return fetchPromise

  fetchPromise = fetch(WORLD_BANK_URL)
    .then((res) => res.json())
    .then((json) => {
      cached = parseWorldBankResponse(json)
      return cached
    })
    .catch(() => {
      // Fallback — empty data, inflation adjustment becomes a no-op
      cached = { US: [], AUS: [] }
      return cached
    })
    .finally(() => {
      fetchPromise = null
    })

  return fetchPromise
}

/**
 * Adjust a cost basis for inflation from purchaseDate to today.
 *
 * Uses annual CPI rates from the World Bank. For the purchase year and current
 * year, the rate is pro-rated by the fraction of the year elapsed.
 *
 * @param costBasis     Original cost basis (price × quantity)
 * @param purchaseDate  ISO date string (e.g. "2023-06-15")
 * @param market        "US" or "AUS" — determines which country's CPI to use
 * @param cpiData       Pre-fetched CPI data
 */
export function adjustForInflation(
  costBasis: number,
  purchaseDate: string,
  market: "US" | "AUS",
  cpiData: CpiData,
): number {
  const rates = cpiData[market]
  if (!rates.length || !purchaseDate) return costBasis

  const purchase = new Date(purchaseDate)
  const now = new Date()
  if (isNaN(purchase.getTime())) return costBasis

  const purchaseYear = purchase.getFullYear()
  const currentYear = now.getFullYear()
  if (purchaseYear >= currentYear) return costBasis

  // Day-of-year fraction (0–1) for pro-rating partial years
  const dayOfYear = (d: Date) => {
    const start = new Date(d.getFullYear(), 0, 0)
    return (d.getTime() - start.getTime()) / 86_400_000
  }
  const daysInYear = (y: number) => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365)

  const rateMap = new Map(rates.map((r) => [r.year, r.value]))

  let multiplier = 1

  for (let y = purchaseYear; y <= currentYear; y++) {
    const annualRate = (rateMap.get(y) ?? 0) / 100
    if (y === purchaseYear) {
      // Fraction of purchase year remaining after purchase date
      const frac = 1 - dayOfYear(purchase) / daysInYear(y)
      multiplier *= 1 + annualRate * frac
    } else if (y === currentYear) {
      // Fraction of current year elapsed so far
      const frac = dayOfYear(now) / daysInYear(y)
      multiplier *= 1 + annualRate * frac
    } else {
      multiplier *= 1 + annualRate
    }
  }

  return costBasis * multiplier
}

/**
 * Determine market from portfolio name.
 */
export function marketFromPortfolioName(name: string): "US" | "AUS" {
  return name.toLowerCase().includes("aus") ? "AUS" : "US"
}
