"use client"

import { useEffect, useRef, useState } from "react"
import { Activity, Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ReportView } from "@/components/report-view"
import type { Report } from "@/lib/types"

const LOADING_STAGES = ["Scanning filings…", "Analyzing earnings…", "Generating signal report…"]

const SUGGESTIONS = ["AAPL", "NVDA", "TSLA", "MSFT", "AMZN"]

export default function Page() {
  const [ticker, setTicker] = useState("")
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState(0)
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!loading) return
    setStage(0)
    const id = setInterval(() => {
      setStage((s) => (s + 1) % LOADING_STAGES.length)
    }, 1400)
    return () => clearInterval(id)
  }, [loading])

  async function runAnalysis(symbol: string) {
    const clean = symbol.trim().toUpperCase()
    if (!clean || loading) return
    setLoading(true)
    setError(null)
    setReport(null)
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker: clean }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error ?? "Something went wrong.")
      }
      setReport(data as Report)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.")
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    runAnalysis(ticker)
  }

  return (
    <main className="min-h-svh">
      {/* Top bar */}
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-sm bg-signal">
              <Activity className="size-3.5 text-signal-foreground" aria-hidden />
            </span>
            <span className="font-mono text-sm font-semibold tracking-[0.2em] text-foreground">REDLINE</span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            Financial Intelligence
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-6">
        {/* Hero */}
        <section className="py-16 md:py-24">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-signal">AI Research Terminal</p>
          <h1 className="mt-4 max-w-2xl text-balance text-4xl font-semibold leading-tight tracking-tight text-foreground md:text-5xl">
            Find what changed before the stock moves.
          </h1>
          <p className="mt-4 max-w-xl text-pretty leading-relaxed text-muted-foreground">
            Enter a ticker to generate an institutional-grade signal report — earnings, filings, insider activity, and a
            one-line trade thesis.
          </p>

          {/* Input */}
          <form onSubmit={onSubmit} className="mt-8 flex max-w-md flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={inputRef}
                value={ticker}
                onChange={(e) => setTicker(e.target.value.toUpperCase())}
                placeholder="AAPL"
                aria-label="Stock ticker"
                autoComplete="off"
                spellCheck={false}
                maxLength={8}
                className="w-full rounded-sm border border-border bg-card py-2.5 pl-9 pr-3 font-mono text-sm uppercase tracking-wider text-foreground placeholder:text-muted-foreground focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
              />
            </div>
            <Button
              type="submit"
              disabled={loading || ticker.trim().length === 0}
              className="bg-signal font-mono text-sm tracking-wider text-signal-foreground hover:bg-signal/90"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : "Analyze"}
            </Button>
          </form>

          {/* Suggestions */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Try</span>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setTicker(s)
                  runAnalysis(s)
                }}
                disabled={loading}
                className="rounded-sm border border-border px-2 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-signal hover:text-foreground disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        </section>

        {/* Output */}
        <section className="pb-24" aria-live="polite">
          {loading && (
            <div className="flex items-center gap-3 border-t border-border py-8">
              <Loader2 className="size-4 animate-spin text-signal" />
              <span className="font-mono text-sm text-muted-foreground">{LOADING_STAGES[stage]}</span>
            </div>
          )}

          {error && !loading && (
            <div className="border-t border-border py-8">
              <p className="rounded-sm border border-signal/40 bg-signal/10 px-4 py-3 font-mono text-sm text-signal">
                {error}
              </p>
            </div>
          )}

          {report && !loading && <ReportView report={report} />}
        </section>
      </div>
    </main>
  )
}
