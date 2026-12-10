import { cn } from "@/lib/utils"

/** The pipeline's stages, each with its own pressboard divider. */
export type Stage =
  "leads" | "visited" | "found" | "submitted" | "replied" | "emails"

const BOARD: Record<Stage, string> = {
  leads: "bg-stage-leads text-on-stage",
  visited: "bg-stage-visited text-on-stage",
  found: "bg-stage-found text-on-stage",
  submitted: "bg-stage-submitted text-on-stage",
  replied: "bg-stage-replied text-on-stage-light",
  emails: "bg-stage-emails text-on-stage",
}
const INK: Record<Stage, string> = {
  leads: "bg-stage-leads",
  visited: "bg-stage-visited",
  found: "bg-stage-found",
  submitted: "bg-stage-submitted",
  replied: "bg-stage-replied",
  emails: "bg-stage-emails",
}
/** Tabs step across the drawer so every divider's label shows. */
const STAGGER = ["", "lg:ml-[9%]", "lg:ml-[18%]"]

/** The drawer: the pipeline as a row of colour-coded dividers. */
export function MetricStrip({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      role="list"
      className={cn(
        "grid grid-cols-2 gap-x-2.5 gap-y-6 pt-3 sm:grid-cols-3 lg:grid-cols-6",
        className
      )}
    >
      {children}
    </div>
  )
}

export function Metric({
  stage,
  index = 0,
  label,
  value,
  sub,
  rate,
  share,
  current,
}: {
  stage: Stage
  /** Position in the drawer: sets where this divider's tab sits. */
  index?: number
  label: React.ReactNode
  value: React.ReactNode
  sub?: React.ReactNode
  /** Conversion from the previous stage, e.g. "7.6%". */
  rate?: string
  /** 0–1: how much of the file sits behind this divider. */
  share?: number
  /** The divider work is waiting at: its tab is pulled up and stamped. */
  current?: boolean
}) {
  return (
    <div role="listitem" className="relative flex min-w-0 flex-col">
      <div
        className={cn(
          "relative flex w-[92%] items-center justify-between gap-2 rounded-t-[5px] px-2.5 transition-[height,margin] duration-200 lg:w-[82%]",
          BOARD[stage],
          STAGGER[index % 3],
          current
            ? "-mt-2.5 h-[42px] shadow-[0_-4px_10px_-4px_oklch(0.255_0.035_262/0.35)]"
            : "h-8"
        )}
      >
        <span className="truncate text-[11.5px] font-bold tracking-[0.07em] uppercase [font-stretch:80%]">
          {label}
        </span>
        {rate && (
          <span
            className="shrink-0 font-mono text-[11.5px] font-bold tabular-nums opacity-90"
            title="Conversion from the previous stage"
          >
            {rate}
          </span>
        )}
      </div>
      <div className="relative flex flex-1 flex-col overflow-hidden rounded-[3px] rounded-tl-none bg-card shadow-edge">
        <span aria-hidden className={cn("h-[3px]", INK[stage])} />
        {current && (
          <span className="absolute top-4 right-3 stamp stamp-land text-brand">
            Next
          </span>
        )}
        <div className="border-b border-head/60 px-3.5 pt-3.5 pb-3">
          <div className="font-mono text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[34px]">
            {value}
          </div>
        </div>
        {share !== undefined && (
          <div className="border-b border-rule/60 px-3.5 py-2.5">
            <div className="relative h-2 overflow-hidden rounded-[1px] bg-muted">
              <div
                className={cn(
                  "h-full transition-[width] duration-700 ease-out",
                  INK[stage]
                )}
                style={{
                  width: `${Math.max(share > 0 ? 2 : 0, share * 100)}%`,
                }}
              />
              <span
                aria-hidden
                className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_9px,var(--card)_9px_10px)]"
              />
            </div>
          </div>
        )}
        {sub && (
          <div className="truncate px-3.5 py-2 text-xs text-muted-foreground">
            {sub}
          </div>
        )}
      </div>
    </div>
  )
}
