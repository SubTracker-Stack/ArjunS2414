// Real-data layer for Redline.
// Sources (all free, no API key):
//   - SEC EDGAR: ticker->CIK, recent filings, XBRL financial facts, Form 4 insider transactions
//   - Stooq: live price quote + recent daily history for % change
//
// SEC requires a descriptive User-Agent with contact info.
const SEC_UA = "Redline Research (contact: research@redline.example)"

export interface Quote {
  price: number | null
  changePct: number | null
  asOfDate: string | null
  currency: string
}

export interface FilingItem {
  form: string
  filingDate: string
  primaryDoc: string
  accessionNoDashes: string
}

export interface InsiderTrade {
  owner: string
  title: string
  code: string // P = purchase, S = sale, A = grant, etc.
  action: "buy" | "sell" | "other"
  shares: number | null
  price: number | null
  date: string
}

export interface FinancialFact {
  label: string
  value: number
  unit: string
  fiscalPeriod: string
  end: string
}

export interface MarketData {
  ticker: string
  company: string | null
  cik: string | null
  quote: Quote | null
  filings: FilingItem[]
  insiderTrades: InsiderTrade[]
  insiderSummary: { buys: number; sells: number; windowDays: number }
  financials: FinancialFact[]
  errors: string[]
}

async function secFetch(url: string): Promise<Response> {
  return fetch(url, {
    headers: { "User-Agent": SEC_UA, Accept: "application/json" },
    cache: "no-store",
  })
}

// Resolve a ticker to a zero-padded 10-digit CIK using SEC's ticker map.
async function resolveCik(ticker: string): Promise<{ cik: string; name: string } | null> {
  try {
    const res = await secFetch("https://www.sec.gov/files/company_tickers.json")
    if (!res.ok) return null
    const data = (await res.json()) as Record<string, { cik_str: number; ticker: string; title: string }>
    const match = Object.values(data).find((row) => row.ticker.toUpperCase() === ticker.toUpperCase())
    if (!match) return null
    return { cik: String(match.cik_str).padStart(10, "0"), name: match.title }
  } catch {
    return null
  }
}

// Live price + daily % change from Stooq (free CSV, no key).
async function getQuote(ticker: string): Promise<Quote | null> {
  try {
    const sym = `${ticker.toLowerCase()}.us`
    // Recent daily history — take the last two closes to compute change.
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - 14)
    const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "")
    const url = `https://stooq.com/q/d/l/?s=${sym}&d1=${fmt(start)}&d2=${fmt(end)}&i=d`
    const res = await fetch(url, { cache: "no-store" })
    if (!res.ok) return null
    const csv = (await res.text()).trim()
    const lines = csv.split("\n").filter(Boolean)
    // Header: Date,Open,High,Low,Close,Volume
    if (lines.length < 2 || !/close/i.test(lines[0])) return null
    const rows = lines.slice(1).map((l) => l.split(","))
    const last = rows[rows.length - 1]
    const prev = rows.length >= 2 ? rows[rows.length - 2] : null
    const close = Number(last[4])
    if (!Number.isFinite(close)) return null
    const prevClose = prev ? Number(prev[4]) : NaN
    const changePct = Number.isFinite(prevClose) && prevClose !== 0 ? ((close - prevClose) / prevClose) * 100 : null
    return { price: close, changePct, asOfDate: last[0], currency: "USD" }
  } catch {
    return null
  }
}

// Recent filings from the SEC submissions feed.
async function getSubmissions(cik: string): Promise<{ filings: FilingItem[]; cikNoPad: string } | null> {
  try {
    const res = await secFetch(`https://data.sec.gov/submissions/CIK${cik}.json`)
    if (!res.ok) return null
    const data = await res.json()
    const recent = data?.filings?.recent
    if (!recent) return null
    const out: FilingItem[] = []
    const n = recent.form?.length ?? 0
    for (let i = 0; i < n; i++) {
      out.push({
        form: recent.form[i],
        filingDate: recent.filingDate[i],
        primaryDoc: recent.primaryDocument?.[i] ?? "",
        accessionNoDashes: (recent.accessionNumber?.[i] ?? "").replace(/-/g, ""),
      })
    }
    return { filings: out, cikNoPad: String(Number(cik)) }
  } catch {
    return null
  }
}

// Best-effort parse of a Form 4 XML to extract real insider transactions.
async function parseForm4(cikNoPad: string, accessionNoDashes: string, primaryDoc: string): Promise<InsiderTrade[]> {
  try {
    // The primary doc is often an XSL-wrapped view; the raw XML sits alongside it.
    const base = `https://www.sec.gov/Archives/edgar/data/${cikNoPad}/${accessionNoDashes}`
    const candidates = [
      `${base}/${primaryDoc}`,
      `${base}/${primaryDoc.replace(/^xslF345X\d+\//, "")}`,
    ]
    let xml = ""
    for (const url of candidates) {
      const res = await fetch(url, { headers: { "User-Agent": SEC_UA }, cache: "no-store" })
      if (res.ok) {
        const text = await res.text()
        if (text.includes("<ownershipDocument") || text.includes("nonDerivativeTransaction")) {
          xml = text
          break
        }
      }
    }
    if (!xml) return []

    const owner = /<rptOwnerName>([^<]+)<\/rptOwnerName>/.exec(xml)?.[1]?.trim() ?? "Insider"
    const isDirector = /<isDirector>\s*(1|true)\s*<\/isDirector>/i.test(xml)
    const isOfficer = /<isOfficer>\s*(1|true)\s*<\/isOfficer>/i.test(xml)
    const officerTitle = /<officerTitle>([^<]+)<\/officerTitle>/.exec(xml)?.[1]?.trim()
    const title = officerTitle || (isDirector ? "Director" : isOfficer ? "Officer" : "10% Owner")

    const trades: InsiderTrade[] = []
    const txnRegex = /<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/g
    let m: RegExpExecArray | null
    while ((m = txnRegex.exec(xml))) {
      const block = m[1]
      const code = /<transactionCode>([^<]+)<\/transactionCode>/.exec(block)?.[1]?.trim() ?? "?"
      const date = /<transactionDate>[\s\S]*?<value>([^<]+)<\/value>/.exec(block)?.[1]?.trim() ?? ""
      const sharesRaw = /<transactionShares>[\s\S]*?<value>([^<]+)<\/value>/.exec(block)?.[1]?.trim()
      const priceRaw = /<transactionPricePerShare>[\s\S]*?<value>([^<]*)<\/value>/.exec(block)?.[1]?.trim()
      const shares = sharesRaw ? Number(sharesRaw) : null
      const price = priceRaw ? Number(priceRaw) : null
      const action: InsiderTrade["action"] = code === "P" ? "buy" : code === "S" ? "sell" : "other"
      trades.push({ owner, title, code, action, shares: Number.isFinite(shares) ? shares : null, price: Number.isFinite(price) ? price : null, date })
    }
    return trades
  } catch {
    return []
  }
}

// Pull a couple of key XBRL financial concepts (with fallbacks across taxonomies).
async function getFinancials(cik: string): Promise<FinancialFact[]> {
  const concepts: { label: string; tags: string[] }[] = [
    { label: "Revenue", tags: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"] },
    { label: "Net income", tags: ["NetIncomeLoss"] },
    { label: "Total assets", tags: ["Assets"] },
    { label: "Cash & equivalents", tags: ["CashAndCashEquivalentsAtCarryingValue"] },
  ]
  const out: FinancialFact[] = []
  await Promise.all(
    concepts.map(async ({ label, tags }) => {
      for (const tag of tags) {
        try {
          const res = await secFetch(`https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/us-gaap/${tag}.json`)
          if (!res.ok) continue
          const data = await res.json()
          const usd = data?.units?.USD as { end: string; val: number; fp?: string; fy?: number; form?: string }[] | undefined
          if (!usd || usd.length === 0) continue
          // Prefer the most recently reported value.
          const sorted = [...usd].sort((a, b) => (a.end < b.end ? 1 : -1))
          const latest = sorted[0]
          out.push({
            label,
            value: latest.val,
            unit: "USD",
            fiscalPeriod: latest.fp && latest.fy ? `${latest.fp} ${latest.fy}` : (latest.form ?? ""),
            end: latest.end,
          })
          break
        } catch {
          // try next tag
        }
      }
    }),
  )
  return out
}

export async function getMarketData(ticker: string): Promise<MarketData> {
  const errors: string[] = []
  const clean = ticker.trim().toUpperCase().slice(0, 8)

  const [resolved, quote] = await Promise.all([resolveCik(clean), getQuote(clean)])
  if (!quote) errors.push("Live quote unavailable")

  let filings: FilingItem[] = []
  let insiderTrades: InsiderTrade[] = []
  let financials: FinancialFact[] = []
  let cikNoPad = ""

  if (resolved) {
    const [subs, fin] = await Promise.all([getSubmissions(resolved.cik), getFinancials(resolved.cik)])
    financials = fin
    if (subs) {
      cikNoPad = subs.cikNoPad
      filings = subs.filings
    }
  } else {
    errors.push("Company not found in SEC EDGAR (CIK lookup failed)")
  }

  // Recent periodic + current-report filings for the report context.
  const keyForms = new Set(["10-K", "10-Q", "8-K", "S-1", "20-F", "40-F"])
  const recentFilings = filings.filter((f) => keyForms.has(f.form)).slice(0, 6)

  // Insider Form 4 activity in the last ~90 days.
  const windowDays = 90
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - windowDays)
  const recentForm4 = filings.filter((f) => f.form === "4" && new Date(f.filingDate) >= cutoff)

  if (cikNoPad && recentForm4.length > 0) {
    // Parse up to 6 recent Form 4 filings for real transaction detail.
    const parsed = await Promise.all(
      recentForm4.slice(0, 6).map((f) => parseForm4(cikNoPad, f.accessionNoDashes, f.primaryDoc)),
    )
    insiderTrades = parsed.flat().slice(0, 20)
  }

  const buys = insiderTrades.filter((t) => t.action === "buy").length
  const sells = insiderTrades.filter((t) => t.action === "sell").length

  return {
    ticker: clean,
    company: resolved?.name ?? null,
    cik: resolved?.cik ?? null,
    quote,
    filings: recentFilings,
    insiderTrades,
    insiderSummary: { buys, sells, windowDays },
    financials,
    errors,
  }
}

// Compact, human-readable digest to ground the model's prompt.
export function formatMarketDataForPrompt(data: MarketData): string {
  const lines: string[] = []
  lines.push(`TICKER: ${data.ticker}`)
  lines.push(`COMPANY: ${data.company ?? "unknown"}`)

  if (data.quote) {
    const chg = data.quote.changePct != null ? `${data.quote.changePct >= 0 ? "+" : ""}${data.quote.changePct.toFixed(2)}%` : "n/a"
    lines.push(`PRICE (${data.quote.asOfDate ?? "recent"}): $${data.quote.price?.toFixed(2)} (${chg} vs prior close)`)
  } else {
    lines.push("PRICE: unavailable")
  }

  if (data.financials.length) {
    lines.push("\nLATEST REPORTED FINANCIALS (from SEC XBRL):")
    for (const f of data.financials) {
      const scaled = Math.abs(f.value) >= 1e9 ? `$${(f.value / 1e9).toFixed(2)}B` : `$${(f.value / 1e6).toFixed(1)}M`
      lines.push(`  - ${f.label}: ${scaled} (${f.fiscalPeriod || "period"} ending ${f.end})`)
    }
  }

  if (data.filings.length) {
    lines.push("\nRECENT SEC FILINGS:")
    for (const f of data.filings) lines.push(`  - ${f.form} filed ${f.filingDate}`)
  }

  lines.push(`\nINSIDER ACTIVITY (Form 4, last ${data.insiderSummary.windowDays} days): ${data.insiderSummary.buys} buy transactions, ${data.insiderSummary.sells} sell transactions.`)
  if (data.insiderTrades.length) {
    for (const t of data.insiderTrades.slice(0, 10)) {
      const sh = t.shares != null ? t.shares.toLocaleString() : "?"
      const pr = t.price != null && t.price > 0 ? ` @ $${t.price}` : ""
      lines.push(`  - ${t.date} ${t.owner} (${t.title}): code ${t.code} ${t.action} ${sh} shares${pr}`)
    }
  }

  if (data.errors.length) lines.push(`\nDATA GAPS: ${data.errors.join("; ")}`)

  return lines.join("\n")
}
