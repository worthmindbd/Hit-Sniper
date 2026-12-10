import {
  ChevronDownIcon,
  ChevronUpIcon,
  MonitorPlayIcon,
  SquareIcon,
} from "lucide-react"
import { useState } from "react"
import { Link, useLocation } from "react-router"

import { LogLine } from "@/components/job-console"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { useStopJob, useSystem } from "@/hooks/queries"
import { useJobStream } from "@/hooks/use-job-stream"
import { duration } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"

/** Floating card that shows the running job anywhere in the app. Hidden on that campaign's own page. */
export function JobDock() {
  const { data: sys } = useSystem()
  const job = sys?.job ?? null
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const stream = useJobStream(job?.id ?? null)
  const stop = useStopJob()

  if (!job) return null
  const href = job.campaign_id ? `/campaigns/${job.campaign_id}` : "/activity"
  if (
    pathname === "/live" ||
    (job.campaign_id && pathname.startsWith(`/campaigns/${job.campaign_id}`))
  )
    return null

  const p = stream.progress ?? job.progress
  const pctDone = p && p.total ? Math.round((p.done / p.total) * 100) : 0
  const last = stream.logs.slice(open ? -6 : -1)

  return (
    <div className="fixed right-4 bottom-4 z-40 w-[min(26rem,calc(100vw-2rem))] animate-in fade-in slide-in-from-bottom-3">
      <div className="overflow-hidden rounded-xl border border-border-strong bg-popover text-popover-foreground shadow-float">
        <div className="flex items-center gap-3 px-3.5 pt-3">
          <span className="size-2 shrink-0 signal-pulse rounded-full bg-brand" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">
              {JOB_KIND[job.kind]}
              {job.campaign_name && (
                <span className="text-muted-foreground">
                  {" "}
                  · {job.campaign_name}
                </span>
              )}
            </div>
            <div className="tabular text-xs text-muted-foreground">
              {p ? `${p.done}/${p.total}` : "Starting"} ·{" "}
              {duration(job.started_at, null)}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setOpen((o) => !o)}
            aria-label="Toggle details"
          >
            {open ? <ChevronDownIcon /> : <ChevronUpIcon />}
          </Button>
        </div>
        <div className="px-3.5 pt-2.5">
          <Progress value={pctDone} className="h-[3px]" />
        </div>
        <div className={cn("px-1.5 pt-1.5", !last.length && "hidden")}>
          {last.map((l) => (
            <LogLine key={l.id} entry={l} />
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 px-3.5 pt-1.5 pb-3">
          <Button
            variant="ghost"
            size="sm"
            disabled={stop.isPending}
            onClick={() => stop.mutate(job.id)}
          >
            <SquareIcon data-icon="inline-start" />
            Stop
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/live">
              <MonitorPlayIcon data-icon="inline-start" />
              Watch
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to={href}>Open</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
