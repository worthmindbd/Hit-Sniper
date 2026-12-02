import {
  AppWindowIcon,
  ExternalLinkIcon,
  LockIcon,
  Maximize2Icon,
  MonitorPlayIcon,
  SquareIcon,
} from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { Link } from "react-router"

import { ConcurrencyCard } from "@/components/concurrency-card"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { useLive, useStopJob, useSystem } from "@/hooks/queries"
import { useJobStream } from "@/hooks/use-job-stream"
import { useLiveFrames } from "@/hooks/use-live-frames"
import type { LiveSlot } from "@/lib/api"
import { duration, num, shortUrl } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

const RESULT_TONE: Record<string, string> = {
  success: "bg-success/90 text-white",
  warn: "bg-warning/90 text-black",
  error: "bg-destructive/90 text-white",
  skip: "bg-foreground/70 text-background",
  info: "bg-foreground/70 text-background",
}

function Screen({
  slot,
  src,
  large,
}: {
  slot: LiveSlot
  src?: string
  large?: boolean
}) {
  const working = slot.state === "working"
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-muted",
        large ? "aspect-[16/10] w-full" : "aspect-[16/10]"
      )}
    >
      {src ? (
        <img
          src={src}
          alt={`Browser ${slot.index + 1} screen`}
          className={cn(
            "size-full bg-white object-contain object-top transition-[filter] duration-500",
            !working && "brightness-[0.55] saturate-50"
          )}
        />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
          {working ? (
            <Spinner className="size-5" />
          ) : (
            <AppWindowIcon className="size-6 opacity-60" />
          )}
          <span className="text-xs">
            {working ? "Opening…" : "Waiting for a site"}
          </span>
        </div>
      )}
      {!working && slot.result && (
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <span
            className={cn(
              "max-w-[90%] truncate rounded-full px-3 py-1 text-xs font-medium shadow-sm",
              RESULT_TONE[slot.result_level || "info"]
            )}
          >
            {slot.result}
          </span>
        </div>
      )}
      {(working || slot.stage.startsWith("Pausing")) && (
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-3 pt-8 pb-2.5 text-white">
          <Spinner className="size-3.5 shrink-0" />
          <span
            className={cn(
              "truncate font-medium",
              large ? "text-sm" : "text-xs"
            )}
          >
            {slot.stage}
          </span>
        </div>
      )}
    </div>
  )
}

function BrowserTile({
  slot,
  src,
  campaignId,
  onExpand,
  now,
}: {
  slot: LiveSlot
  src?: string
  campaignId: number | null
  onExpand: () => void
  now: number
}) {
  const working = slot.state === "working"
  return (
    <Card
      className={cn(
        "gap-0 overflow-hidden py-0 transition-shadow",
        working && "ring-brand/40"
      )}
    >
      <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2">
        <div className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-foreground/15" />
          <span className="size-2.5 rounded-full bg-foreground/15" />
          <span className="size-2.5 rounded-full bg-foreground/15" />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-background px-2 py-1 text-xs text-muted-foreground ring-1 ring-foreground/10">
          <LockIcon className="size-3 shrink-0" />
          <span className="truncate font-mono">
            {slot.url ? shortUrl(slot.url) : "about:blank"}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Enlarge"
          onClick={onExpand}
        >
          <Maximize2Icon />
        </Button>
      </div>
      <button
        type="button"
        onClick={onExpand}
        className="block w-full text-left"
        aria-label={`Watch browser ${slot.index + 1}`}
      >
        <Screen slot={slot} src={src} />
      </button>
      <div className="flex items-center gap-2 px-3 py-2.5 text-xs">
        <span
          className={cn(
            "size-2 shrink-0 rounded-full",
            working ? "animate-pulse bg-brand" : "bg-muted-foreground/40"
          )}
        />
        <span className="font-medium">Browser {slot.index + 1}</span>
        {slot.domain &&
          (campaignId && slot.lead_id ? (
            <Link
              to={`/campaigns/${campaignId}/leads`}
              className="min-w-0 truncate text-muted-foreground hover:text-foreground"
            >
              · {slot.domain}
            </Link>
          ) : (
            <span className="min-w-0 truncate text-muted-foreground">
              · {slot.domain}
            </span>
          ))}
        <span className="tabular ml-auto shrink-0 text-muted-foreground">
          {working && slot.started_at
            ? duration(
                new Date(slot.started_at * 1000).toISOString(),
                new Date(now).toISOString()
              )
            : `${num(slot.done)} done`}
        </span>
      </div>
    </Card>
  )
}

/** Small live screens for embedding (campaign run panel). Click goes to the full Live view. */
export function LiveStrip() {
  const { data: live } = useLive()
  const frames = useLiveFrames(!!live?.running)
  const slots = live?.slots ?? []
  if (!live?.running || slots.length === 0) return null
  return (
    <Link
      to="/live"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      aria-label="Open live view"
    >
      {slots.slice(0, 8).map((s) => (
        <div
          key={`${live.job_id}-${s.index}`}
          className="overflow-hidden rounded-lg ring-1 ring-foreground/10 transition hover:ring-brand/50"
        >
          <Screen
            slot={s}
            src={
              frames.job === live.job_id ? frames.bySlot[s.index] : undefined
            }
          />
        </div>
      ))}
    </Link>
  )
}

function gridCols(n: number) {
  if (n <= 1) return "grid-cols-1 max-w-4xl"
  if (n === 2) return "md:grid-cols-2"
  if (n === 4) return "md:grid-cols-2 2xl:grid-cols-4"
  if (n <= 6 || n === 9) return "md:grid-cols-2 xl:grid-cols-3"
  return "md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
}

export function LivePage() {
  const { data: live } = useLive()
  const { data: sys } = useSystem()
  const stop = useStopJob()
  const job = sys?.job ?? null
  const stream = useJobStream(job?.id ?? null)
  const [expanded, setExpanded] = useState<number | null>(null)
  const now = useNow()
  const qc = useQueryClient()
  useEffect(() => {
    if (live?.running && !sys?.job)
      qc.invalidateQueries({ queryKey: ["system"] })
  }, [live?.running, sys?.job, qc])

  const slots = live?.slots ?? []
  const jobId = live?.job_id ?? null
  const frames = useLiveFrames(slots.length > 0)
  const srcFor = (i: number) =>
    frames.job === jobId ? frames.bySlot[i] : undefined
  const p = stream.progress ?? job?.progress
  const working = slots.filter((s) => s.state === "working").length
  const big = expanded !== null ? slots[expanded] : undefined

  return (
    <>
      <PageHeader
        title="Live view"
        description="Watch every browser as it works — what page it's on and what it's doing right now."
      />

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Card className={cn(job && "ring-brand/30")}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {job ? (
                <Spinner className="text-brand" />
              ) : (
                <MonitorPlayIcon className="size-4 text-muted-foreground" />
              )}
              {job ? `${JOB_KIND[job.kind]} running` : "Nothing running"}
            </CardTitle>
            <CardDescription>
              {job ? (
                <>
                  {job.campaign_name} · {duration(job.started_at, null)} ·{" "}
                  {working} of {slots.length} browsers busy
                </>
              ) : (
                "Start “Find contacts”, a dry run or Send in a campaign to watch the browsers here."
              )}
            </CardDescription>
            {job && (
              <CardAction className="flex gap-2">
                {job.campaign_id && (
                  <Button variant="ghost" size="sm" asChild>
                    <Link to={`/campaigns/${job.campaign_id}`}>
                      Campaign <ExternalLinkIcon data-icon="inline-end" />
                    </Link>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={stop.isPending}
                  onClick={() => stop.mutate(job.id)}
                >
                  <SquareIcon data-icon="inline-start" /> Stop
                </Button>
              </CardAction>
            )}
          </CardHeader>
          {job && p && p.total > 0 && (
            <CardContent className="flex flex-col gap-2">
              <Progress value={(p.done / p.total) * 100} className="h-1.5" />
              <div className="tabular text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {num(p.done)}
                </span>{" "}
                of {num(p.total)} sites done
              </div>
            </CardContent>
          )}
          {!job && slots.length === 0 && (
            <CardContent>
              <Empty className="border-0 p-6">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MonitorPlayIcon />
                  </EmptyMedia>
                  <EmptyTitle>No browsers yet</EmptyTitle>
                  <EmptyDescription>
                    Each browser gets its own live screen here while a job runs.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/campaigns">Go to campaigns</Link>
                  </Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          )}
        </Card>
        <ConcurrencyCard />
      </div>

      {slots.length > 0 && (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-heading text-lg font-semibold tracking-tight">
              {slots.length} browser{slots.length === 1 ? "" : "s"}
            </h2>
            <span className="text-xs text-muted-foreground">
              {!live?.running
                ? "Showing the last run"
                : live?.headless
                  ? "Headless — streamed from the background"
                  : "Also open as windows on your desktop"}
            </span>
          </div>
          <div className={cn("grid gap-4", gridCols(slots.length))}>
            {slots.map((s) => (
              <BrowserTile
                key={`${jobId}-${s.index}`}
                slot={s}
                src={srcFor(s.index)}
                campaignId={job?.campaign_id ?? null}
                onExpand={() => setExpanded(s.index)}
                now={now}
              />
            ))}
          </div>
        </>
      )}

      <Dialog open={!!big} onOpenChange={(o) => !o && setExpanded(null)}>
        <DialogContent className="gap-3 sm:max-w-6xl">
          {big && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      big.state === "working"
                        ? "animate-pulse bg-brand"
                        : "bg-muted-foreground/40"
                    )}
                  />
                  Browser {big.index + 1}
                  {big.domain && (
                    <span className="font-normal text-muted-foreground">
                      · {big.domain}
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="truncate font-mono text-xs">
                  {big.url || "about:blank"}
                </DialogDescription>
              </DialogHeader>
              <div className="overflow-hidden rounded-lg ring-1 ring-foreground/10">
                <Screen slot={big} src={srcFor(big.index)} large />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span>
                  {big.state === "working" ? big.stage : big.result || "Idle"}
                </span>
                <span className="tabular ml-auto">
                  {num(big.done)} sites done by this browser
                </span>
              </div>
              {stream.logs.length > 0 && big.domain && (
                <div className="max-h-32 overflow-y-auto rounded-lg bg-muted/40 p-2 font-mono text-xs">
                  {stream.logs
                    .filter((l) => l.domain === big.domain)
                    .slice(-6)
                    .map((l) => (
                      <div key={l.id} className="truncate py-0.5">
                        {l.message}
                      </div>
                    ))}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
