import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  CircleDotIcon,
  MinusIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"

import type { LogEntry, LogLevel } from "@/lib/api"
import { clock } from "@/lib/format"
import { cn } from "@/lib/utils"

const LEVEL: Record<LogLevel, { icon: LucideIcon; className: string }> = {
  info: { icon: CircleDotIcon, className: "text-muted-foreground" },
  success: { icon: CheckIcon, className: "text-success" },
  warn: { icon: AlertTriangleIcon, className: "text-warning" },
  error: { icon: XIcon, className: "text-destructive" },
  skip: { icon: MinusIcon, className: "text-muted-foreground/70" },
  action: { icon: ArrowRightIcon, className: "text-brand" },
}

export function LogLine({
  entry,
  onLead,
}: {
  entry: LogEntry
  onLead?: (id: number) => void
}) {
  const { icon: Icon, className } = LEVEL[entry.level] ?? LEVEL.info
  return (
    <div
      className={cn(
        "group grid grid-cols-[4.25rem_1rem_minmax(0,1fr)] items-start gap-2 rounded-[4px] px-2 py-[3px] text-[12.5px] leading-5 hover:bg-[color-mix(in_oklch,var(--foreground)_2.5%,transparent)]",
        entry.level === "action" && "bg-brand/8",
        entry.level === "error" && "bg-destructive/5"
      )}
    >
      <span className="tabular text-[11.5px] text-faint">
        {clock(entry.ts)}
      </span>
      <Icon className={cn("mt-0.5 size-3.5", className)} />
      <span
        className={cn(
          "min-w-0 break-words text-muted-foreground",
          entry.level === "skip" && "text-faint"
        )}
      >
        {entry.domain && (
          <button
            type="button"
            disabled={!entry.lead_id || !onLead}
            onClick={() => entry.lead_id && onLead?.(entry.lead_id)}
            className="mr-2 font-mono text-[12px] font-medium tracking-[-0.01em] text-foreground enabled:hover:underline"
          >
            {entry.domain}
          </button>
        )}
        {entry.message}
      </span>
    </div>
  )
}

/** Scrolling log view that follows new lines unless the user has scrolled up. */
export function JobConsole({
  logs,
  onLead,
  className,
  empty = "Waiting for activity…",
}: {
  logs: LogEntry[]
  onLead?: (id: number) => void
  className?: string
  empty?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [follow, setFollow] = useState(true)

  useEffect(() => {
    if (follow && ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [logs.length, follow])

  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget
        setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40)
      }}
      className={cn(
        "overflow-y-auto rounded-md border bg-well p-1 shadow-[inset_0_1px_2px_oklch(0_0_0/0.12)]",
        className
      )}
    >
      {logs.length === 0 ? (
        <div className="flex h-full min-h-24 items-center justify-center text-sm text-muted-foreground">
          {empty}
        </div>
      ) : (
        logs.map((l) => <LogLine key={l.id} entry={l} onLead={onLead} />)
      )}
    </div>
  )
}
