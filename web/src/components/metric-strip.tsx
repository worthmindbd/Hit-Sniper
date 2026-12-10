import { ChevronRightIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * One instrument, not a row of cards: a bordered strip divided into cells.
 * With `flow`, cells read as pipeline stages and show their conversion.
 */
export function MetricStrip({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border bg-border shadow-edge sm:grid-cols-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none",
        className
      )}
    >
      {children}
    </div>
  )
}

export function Metric({
  label,
  value,
  sub,
  rate,
  share,
  step,
  emphasis,
  current,
}: {
  label: React.ReactNode
  value: React.ReactNode
  sub?: React.ReactNode
  /** Conversion from the previous stage, e.g. "7.6%". */
  rate?: string
  /** 0–1: fill of the hairline meter under the value. */
  share?: number
  /** Draw the stage arrow before this cell. */
  step?: boolean
  /** Live or attention: the one place the signal colour may appear. */
  emphasis?: boolean
  /** The stage work is waiting at: a steady signal dot (pulsing means running). */
  current?: boolean
}) {
  return (
    <div className="relative flex min-w-0 flex-col bg-card px-4 pt-3.5 pb-4">
      {step && (
        <span
          aria-hidden
          className="absolute top-[46px] -left-[10px] z-10 hidden size-[19px] items-center justify-center rounded-full border bg-card text-faint shadow-edge lg:flex"
        >
          <ChevronRightIcon className="size-3" />
        </span>
      )}
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5 font-medium">
          <span className="truncate">{label}</span>
          {current && (
            <span
              className="size-2 shrink-0 rounded-full border-[1.5px] border-brand"
              title="Next stage"
            >
              <span className="sr-only">(next stage)</span>
            </span>
          )}
        </span>
        {rate && (
          <span
            className="tabular shrink-0 rounded-[4px] bg-muted px-1 py-px text-[10.5px] text-muted-foreground"
            title="Conversion from the previous stage"
          >
            {rate}
          </span>
        )}
      </div>
      <div
        className={cn(
          "tabular mt-2 text-[26px] leading-8 font-medium tracking-[-0.04em]",
          emphasis && "text-brand"
        )}
      >
        {value}
      </div>
      {share !== undefined && (
        <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-foreground/55 transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(share > 0 ? 1.5 : 0, share * 100)}%` }}
          />
        </div>
      )}
      {sub && (
        <div className="mt-2 truncate text-xs text-muted-foreground">{sub}</div>
      )}
    </div>
  )
}
