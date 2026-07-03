import { generateText, Output } from "ai"
import { z } from "zod"
import { getMarketData, formatMarketDataForPrompt } from "@/lib/market-data"

export const maxDuration = 60

const reportSchema = z.object({
  asOf: z.string().describe("Short label for the period this reflects, e.g. 'Q3 FY2024' or the latest filing date"),
  rating: z.enum(["BUY", "HOLD", "SELL"]).describe("Overall directional call, justified by the supplied data"),
  conviction: z.enum(["LOW", "MEDIUM", "HIGH"]).describe("Confidence, lower it when data is sparse"),
  signals: z
    .array(
      z.object({
        label: z.string().describe("Short signal name, e.g. 'Insider buying' or 'Revenue growth'"),
        detail: z.string().describe("One concise sentence citing a specific number or fact from the provided data"),
        direction: z.enum(["positive", "negative", "neutral"]),
      }),
    )
    .describe("3 to 5 material signals, each grounded in a specific fact from the supplied data"),
  insiderActivity: z.object({
    summary: z.string().describe("Read on insider sentiment based ONLY on the supplied Form 4 counts/transactions"),
    direction: z.enum(["positive", "negative", "neutral"]),
  }),
  filings: z
    .array(
      z.object({
        source: z.string().describe("Filing type from the supplied list, e.g. '10-Q filed 2024-05-02'"),
        risk: z.string().describe("One concise, plausible risk associated with that filing type or the business"),
      }),
    )
    .describe("2 to 4 items referencing the supplied recent filings"),
  bullCase: z.array(z.string()).describe("2 to 4 concise bullish points tied to the supplied data"),
  bearCase: z.array(z.string()).describe("2 to 4 concise bearish points tied to the supplied data"),
  tradeThesis: z.string().describe("A single punchy one-line trade thesis consistent with the rating"),
})

export async function POST(req: Request) {
  try {
    const { ticker } = await req.json()

    if (!ticker || typeof ticker !== "string" || ticker.trim().length === 0) {
      return Response.json({ error: "A ticker is required." }, { status: 400 })
    }

    const clean = ticker.trim().toUpperCase().slice(0, 8)

    // 1. Pull real data (SEC EDGAR filings/financials/insider + Stooq quote).
    const marketData = await getMarketData(clean)

    if (!marketData.company && !marketData.quote) {
      return Response.json(
        { error: `No public data found for "${clean}". Check the ticker symbol.` },
        { status: 404 },
      )
    }

    const digest = formatMarketDataForPrompt(marketData)

    // 2. Ground the model strictly on the supplied facts.
    const { output } = await generateText({
      model: "openai/gpt-4.1",
      output: Output.object({ schema: reportSchema }),
      system:
        "You are a hedge fund analyst writing a factual research note. " +
        "You are given REAL market data pulled from SEC EDGAR filings and live price feeds. " +
        "Base every claim strictly on the supplied data. Cite specific numbers, filing dates, and insider transaction counts from it. " +
        "Do NOT invent prices, revenue figures, insider names, dates, or filings that are not present in the data. " +
        "If a data point is missing, say so or lower conviction rather than fabricating. " +
        "Be concise, specific, and institutional in tone. No disclaimers or filler.",
      prompt: `Write a research note using ONLY the following verified data:\n\n${digest}`,
      temperature: 0.2,
    })

    // 3. Merge deterministic real data into the response so the UI shows facts, not model guesses.
    const response = {
      ...output,
      ticker: marketData.ticker,
      company: marketData.company ?? marketData.ticker,
      quote: marketData.quote,
      financials: marketData.financials,
      insiderStats: marketData.insiderSummary,
      recentFilings: marketData.filings,
      dataGaps: marketData.errors,
    }

    return Response.json(response)
  } catch (err) {
    console.log("[v0] /api/analyze error:", err instanceof Error ? err.message : String(err))
    return Response.json({ error: "Failed to generate report. Please try again." }, { status: 500 })
  }
}
