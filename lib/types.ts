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
}
