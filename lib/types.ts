export type Direction = "positive" | "negative" | "neutral"

export interface ReportSignal {
  label: string
  detail: string
  direction: Direction
}

export interface ReportFiling {
  source: string
  risk: string
}

export interface Quote {
  price: number | null
  changePct: number | null
  asOfDate: string | null
  currency: string
}

export interface FinancialFact {
  label: string
  value: number
  unit: string
  fiscalPeriod: string
  end: string
}

export interface RecentFiling {
  form: string
  filingDate: string
  primaryDoc: string
  accessionNoDashes: string
}

export interface Report {
  ticker: string
  company: string
  asOf: string
  rating: "BUY" | "HOLD" | "SELL"
  conviction: "LOW" | "MEDIUM" | "HIGH"
  signals: ReportSignal[]
  insiderActivity: {
    summary: string
    direction: Direction
  }
  filings: ReportFiling[]
  bullCase: string[]
  bearCase: string[]
  tradeThesis: string
  // Deterministic real data merged in server-side.
  quote: Quote | null
  financials: FinancialFact[]
  insiderStats: { buys: number; sells: number; windowDays: number }
  recentFilings: RecentFiling[]
  dataGaps: string[]
}
