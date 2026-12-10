import { HistoryIcon } from "lucide-react"
import { useState } from "react"

import { JobConsole } from "@/components/job-console"
import { JobStatusBadge } from "@/components/status-badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useJobs } from "@/hooks/queries"
import { useJobStream } from "@/hooks/use-job-stream"
import type { Job } from "@/lib/api"
import { ago, dateTime, duration, num } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"

function summary(j: Job): string {
  const s = j.stats ?? {}
  const parts: string[] = []
  if (s.total) parts.push(`${num(s.done)}/${num(s.total)}`)
  for (const [k, label] of [
    ["forms", "forms"],
    ["sent", "sent"],
    ["failed", "failed"],
    ["skipped", "skipped"],
    ["replies", "replies"],
    ["filled", "filled"],
  ] as const) {
    if (s[k]) parts.push(`${num(s[k])} ${label}`)
  }
  return parts.join(" · ")
}

export function JobHistory({
  jobs,
  initialId,
  onLead,
}: {
  jobs: Job[]
  initialId?: number | null
  onLead?: (id: number) => void
}) {
  const [selected, setSelected] = useState<number | null>(initialId ?? null)
  const current = jobs.find((j) => j.id === selected) ?? jobs[0]
  const stream = useJobStream(current?.id ?? null)

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Card className="gap-0 py-0 lg:max-h-[calc(100svh-14rem)] lg:overflow-y-auto">
        <ul className="divide-y">
          {jobs.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                onClick={() => setSelected(j.id)}
                className={cn(
                  "flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_3%,transparent)]",
                  j.id === current?.id &&
                    "bg-[color-mix(in_oklch,var(--foreground)_5%,transparent)]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">
                    {JOB_KIND[j.kind]}
                    {j.campaign_name && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {j.campaign_name}
                      </span>
                    )}
                  </span>
                  <JobStatusBadge status={j.status} />
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {ago(j.started_at)}
                  {summary(j) && (
                    <>
                      {" · "}
                      {summary(j)
                        .split(/(\d[\d,./]*)/)
                        .map((part, i) =>
                          i % 2 ? (
                            <span key={i} className="tabular">
                              {part}
                            </span>
                          ) : (
                            part
                          )
                        )}
                    </>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {current && (
        <Card className="min-w-0 gap-0 pb-0">
          <CardHeader className="border-b">
            <CardTitle>
              {JOB_KIND[current.kind]} #{current.id}
            </CardTitle>
            <CardDescription>
              {dateTime(current.started_at)} ·{" "}
              {duration(current.started_at, current.finished_at)}
              {current.error && (
                <span className="text-destructive"> · {current.error}</span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <JobConsole
              logs={stream.logs}
              onLead={onLead}
              className="h-[min(36rem,calc(100svh-20rem))]"
              empty="No log lines"
            />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export function ActivityTab({
  campaignId,
  onLead,
}: {
  campaignId: number
  onLead: (id: number) => void
}) {
  const { data, isLoading } = useJobs(campaignId)
  if (isLoading) return <Skeleton className="h-96 w-full rounded-lg" />
  if (!data?.length) {
    return (
      <Card>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HistoryIcon />
            </EmptyMedia>
            <EmptyTitle>No runs yet</EmptyTitle>
            <EmptyDescription>
              Every “Find contacts”, dry run and send is recorded here with a
              full log.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Card>
    )
  }
  return <JobHistory jobs={data} onLead={onLead} />
}
