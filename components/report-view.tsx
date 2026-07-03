import type { Direction, Report } from "@/lib/types"
import { ArrowDownRight, ArrowRight, ArrowUpRight, TrendingDown, TrendingUp, Users } from "lucide-react"

function DirectionMark({ direction }: { direction: Direction }) {
  if (direction === "positive") {
    return <ArrowUpRight className="size-4 text-positive" aria-label="Positive" />
  }
  if (direction === "negative") {
    return <ArrowDownRight className="size-4 text-signal" aria-label="Negative" />
  }
  return <ArrowRight className="size-4 text-muted-foreground" aria-label="Neutral" />
}

function Section({
  index,
  title,
  children,
}: {
  index: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="border-t border-border py-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="font-mono text-xs text-signal">{index}</span>
        <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">{title}</h2>
      </div>
      {children}
    </section>
  )
}

function ratingColor(rating: Report["rating"]) {
  if (rating === "BUY") return "text-positive border-positive/40 bg-positive/10"
  if (rating === "SELL") return "text-signal border-signal/40 bg-signal/10"
  return "text-muted-foreground border-border bg-muted"
}

export function ReportView({ report }: { report: Report }) {
  return (
    <article className="mx-auto w-full max-w-3xl">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-4xl font-semibold tracking-tight text-foreground">{report.ticker}</h1>
            <span
              className={`rounded-sm border px-2 py-0.5 font-mono text-xs font-semibold tracking-wider ${ratingColor(report.rating)}`}
            >
              {report.rating}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground text-pretty">{report.company}</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Conviction</p>
          <p className="mt-1 font-mono text-sm text-foreground">{report.conviction}</p>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">{report.asOf}</p>
        </div>
      </header>

      {/* Trade thesis */}
      <div className="rounded-sm border border-signal/40 bg-signal/10 px-4 py-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-signal">Trade Thesis</p>
        <p className="mt-1 text-pretty text-base leading-relaxed text-foreground">{report.tradeThesis}</p>
      </div>

      {/* Signals */}
      <Section index="01" title="Signals">
        <ul className="divide-y divide-border">
          {report.signals.map((s, i) => (
            <li key={i} className="flex items-start gap-3 py-3">
              <span className="mt-0.5">
                <DirectionMark direction={s.direction} />
              </span>
              <div>
                <p className="font-mono text-sm text-foreground">{s.label}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground text-pretty">{s.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {/* Insider activity */}
      <Section index="02" title="Insider Activity">
        <div className="flex items-start gap-3">
          <Users className="mt-0.5 size-4 text-muted-foreground" aria-hidden />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <DirectionMark direction={report.insiderActivity.direction} />
              <span className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                {report.insiderActivity.direction}
              </span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-foreground text-pretty">
              {report.insiderActivity.summary}
            </p>
          </div>
        </div>
      </Section>

      {/* Filings */}
      <Section index="03" title="Filings & Risk Factors">
        <ul className="space-y-3">
          {report.filings.map((f, i) => (
            <li key={i} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <span className="font-mono text-xs text-signal">{f.source}</span>
              <span className="text-sm leading-relaxed text-muted-foreground text-pretty">{f.risk}</span>
            </li>
          ))}
        </ul>
      </Section>

      {/* Bull vs Bear */}
      <Section index="04" title="Bull vs Bear">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-sm border border-border bg-card p-4">
            <div className="mb-3 flex items-center gap-2">
              <TrendingUp className="size-4 text-positive" aria-hidden />
              <span className="font-mono text-xs uppercase tracking-wider text-positive">Bull Case</span>
            </div>
            <ul className="space-y-2">
              {report.bullCase.map((point, i) => (
                <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground text-pretty">
                  <span className="text-positive">+</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-sm border border-border bg-card p-4">
            <div className="mb-3 flex items-center gap-2">
              <TrendingDown className="size-4 text-signal" aria-hidden />
              <span className="font-mono text-xs uppercase tracking-wider text-signal">Bear Case</span>
            </div>
            <ul className="space-y-2">
              {report.bearCase.map((point, i) => (
                <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground text-pretty">
                  <span className="text-signal">−</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>
    </article>
  )
}
