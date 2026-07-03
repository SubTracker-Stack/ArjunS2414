import { generateText, Output } from "ai"
import { z } from "zod"

export const maxDuration = 60

const reportSchema = z.object({
  ticker: z.string().describe("The uppercase stock ticker symbol"),
  company: z.string().describe("The full company name"),
  asOf: z.string().describe("A short label for the period this reflects, e.g. 'Most recent quarter'"),
  rating: z.enum(["BUY", "HOLD", "SELL"]).describe("Overall directional call"),
  conviction: z.enum(["LOW", "MEDIUM", "HIGH"]).describe("Confidence in the call"),
  signals: z
    .array(
      z.object({
        label: z.string().describe("Short signal name, e.g. 'Margin expansion'"),
        detail: z.string().describe("One concise sentence explaining the material signal"),
        direction: z.enum(["positive", "negative", "neutral"]),
      }),
    )
    .describe("3 to 5 material market signals"),
  insiderActivity: z.object({
    summary: z.string().describe("Concise read on insider buying/selling sentiment"),
    direction: z.enum(["positive", "negative", "neutral"]),
  }),
  filings: z
    .array(
      z.object({
        source: z.string().describe("Filing type or source, e.g. '10-K Risk Factors'"),
        risk: z.string().describe("One concise sentence describing the material risk"),
      }),
    )
    .describe("2 to 4 risk factors extracted from filings"),
  bullCase: z.array(z.string()).describe("2 to 4 concise bullish points"),
  bearCase: z.array(z.string()).describe("2 to 4 concise bearish points"),
  tradeThesis: z.string().describe("A single punchy one-line trade thesis"),
})

export async function POST(req: Request) {
  try {
    const { ticker } = await req.json()

    if (!ticker || typeof ticker !== "string" || ticker.trim().length === 0) {
      return Response.json({ error: "A ticker is required." }, { status: 400 })
    }

    const clean = ticker.trim().toUpperCase().slice(0, 8)

    const { output } = await generateText({
      model: "openai/gpt-4.1",
      output: Output.object({ schema: reportSchema }),
      system:
        "You are a hedge fund analyst. Analyze the given stock ticker using publicly known financial logic. " +
        "Extract only material signals from earnings, filings, insider activity, and guidance. " +
        "Output structured sections only. Be concise, specific, and institutional in tone. " +
        "Do not include disclaimers or hedging filler. If the ticker is unknown, infer the most likely company.",
      prompt: `Produce a research report for the stock ticker: ${clean}`,
      temperature: 0.4,
    })

    return Response.json(output)
  } catch (err) {
    console.log("[v0] /api/analyze error:", err instanceof Error ? err.message : String(err))
    return Response.json({ error: "Failed to generate report. Please try again." }, { status: 500 })
  }
}
