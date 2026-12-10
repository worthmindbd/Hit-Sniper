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
import { SignalRule } from "@/components/panel"
import { StatusGlyph, type Glyph } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { useLive, useResources, useStopJob, useSystem } from "@/hooks/queries"
import { useJobStream } from "@/hooks/use-job-stream"
import { useLiveFrames } from "@/hooks/use-live-frames"
import type { LiveSlot } from "@/lib/api"
import { duration, num, pct, shortUrl } from "@/lib/format"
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

const RESULT_GLYPH: Record<string, { glyph: Glyph; tone: string }> = {
  success: { glyph: "done", tone: "text-success" },
  warn: { glyph: "partial", tone: "text-warning" },
  error: { glyph: "failed", tone: "text-destructive" },
  skip: { glyph: "skipped", tone: "text-muted-foreground" },
  info: { glyph: "ready", tone: "text-muted-foreground" },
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
            !working && "brightness-[0.45] saturate-[0.3]"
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
        <div className="absolute inset-x-0 bottom-0 p-2">
          <span className="flex w-fit max-w-full items-center gap-1.5 rounded-[5px] border border-white/10 bg-black/80 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <StatusGlyph
              glyph={RESULT_GLYPH[slot.result_level || "info"].glyph}
              className={cn(
                "size-3 [&_.stroke-background]:stroke-black",
                RESULT_GLYPH[slot.result_level || "info"].tone
              )}
            />
            <span className="truncate">{slot.result}</span>
          </span>
        </div>
      )}
      {(working || slot.stage.startsWith("Pausing")) && (
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pt-8 pb-2 text-white">
          <span className="size-1.5 shrink-0 signal-pulse rounded-full bg-brand" />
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
    <div
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-[10px] surface",
        working && "border-brand/30"
      )}
    >
      {working && <SignalRule />}
      <div className="flex h-9 items-center gap-2 border-b px-2.5">
        <span className="tabular shrink-0 rounded-[4px] border px-1 text-[10.5px] leading-4 text-muted-foreground">
          B{slot.index + 1}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground">
          <LockIcon className="size-3 shrink-0 opacity-70" />
          <span className="truncate font-mono text-[11.5px]">
            {slot.url ? shortUrl(slot.url) : "about:blank"}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Enlarge"
          className="text-muted-foreground"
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
      <div className="flex h-9 items-center gap-2 border-t px-2.5 text-xs">
        {working ? (
          <StatusGlyph glyph="live" className="size-1.5" />
        ) : (
          <StatusGlyph
            glyph="ready"
            className="size-3 text-muted-foreground/60"
          />
        )}
        {slot.domain ? (
          campaignId && slot.lead_id ? (
            <Link
              to={`/campaigns/${campaignId}/leads`}
              className="min-w-0 truncate font-medium hover:underline"
            >
              {slot.domain}
            </Link>
          ) : (
            <span className="min-w-0 truncate font-medium">{slot.domain}</span>
          )
        ) : (
          <span className="text-muted-foreground">Idle</span>
        )}
        <span className="tabular ml-auto shrink-0 text-[11px] text-muted-foreground">
          {working && slot.started_at
            ? duration(
                new Date(slot.started_at * 1000).toISOString(),
                new Date(now).toISOString()
              )
            : `${num(slot.done)} done`}
        </span>
      </div>
    </div>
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
          className="overflow-hidden rounded-md border transition-colors hover:border-foreground/30"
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

/** No run: the fleet on standby, one dark screen per browser that will open. */
function StandbyFleet() {
  const { data: res } = useResources(false)
  const n = Math.min(8, Math.max(1, res?.concurrency ?? 4))
  return (
    <section className="flex flex-col gap-3" aria-label="Browsers on standby">
      <div className="flex flex-col gap-3 rounded-[10px] surface px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <StatusGlyph
            glyph="pending"
            className="mt-[3px] text-muted-foreground"
          />
          <p className="text-[13px] font-medium">
            Nothing running.{" "}
            <span className="font-normal text-muted-foreground">
              <span className="tabular text-foreground">{n}</span> browser
              {n === 1 ? "" : "s"} will open here, each with its own live
              screen, when you start Find contacts, a dry run or Send.
            </span>
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="self-start sm:self-auto"
          asChild
        >
          <Link to="/campaigns">
            <MonitorPlayIcon data-icon="inline-start" />
            Start from a campaign
          </Link>
        </Button>
      </div>
      <div className={cn("grid gap-3", gridCols(n))}>
        {Array.from({ length: n }).map((_, i) => (
          <div
            key={i}
            aria-hidden
            className="flex min-w-0 flex-col overflow-hidden rounded-[10px] border border-dashed border-border-strong"
          >
            <div className="flex h-9 items-center gap-2 border-b border-dashed border-border-strong px-2.5">
              <span className="tabular rounded-[4px] border px-1 text-[10.5px] leading-4 text-faint">
                B{i + 1}
              </span>
              <span className="font-mono text-[11.5px] text-faint">
                about:blank
              </span>
            </div>
            <div className="flex aspect-[16/10] items-center justify-center bg-well/60">
              <AppWindowIcon className="size-5 text-faint/70" />
            </div>
            <div className="flex h-9 items-center gap-2 border-t border-dashed border-border-strong px-2.5 text-xs text-faint">
              <StatusGlyph glyph="pending" className="size-3" />
              Standby
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function gridCols(n: number) {
  if (n <= 1) return "grid-cols-1 max-w-4xl"
  if (n === 2) return "md:grid-cols-2"
  if (n === 4) return "md:grid-cols-2 xl:grid-cols-4"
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
        meta={
          <>
            <span>
              <span className="tabular text-foreground">{slots.length}</span>{" "}
              browser{slots.length === 1 ? "" : "s"}
            </span>
            <span aria-hidden>·</span>
            <span>
              {live?.headless === false
                ? "Also open as windows on your desktop"
                : "Headless, streamed from the background"}
            </span>
            {!live?.running && slots.length > 0 && (
              <>
                <span aria-hidden>·</span>
                <span>Showing the last run</span>
              </>
            )}
          </>
        }
        actions={
          job && (
            <>
              {job.campaign_id && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to={`/campaigns/${job.campaign_id}`}>
                    Open campaign <ExternalLinkIcon data-icon="inline-end" />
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
            </>
          )
        }
      />

      {job ? (
        <div className="relative flex flex-col gap-2.5 overflow-hidden rounded-[10px] border-brand/30 surface px-4 py-3">
          <SignalRule />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
              <span className="size-2 signal-pulse rounded-full bg-brand" />
              {JOB_KIND[job.kind]}
              {job.campaign_name && (
                <span className="font-normal text-muted-foreground">
                  {job.campaign_name}
                </span>
              )}
            </span>
            <span className="tabular">{duration(job.started_at, null)}</span>
            <span className="tabular">
              <span className="text-foreground">{working}</span>/{slots.length}{" "}
              busy
            </span>
            {p && p.total > 0 && (
              <span className="tabular ml-auto">
                <span className="text-foreground">{num(p.done)}</span>/
                {num(p.total)} sites · {pct(p.done, p.total)}
              </span>
            )}
          </div>
          {p && p.total > 0 && (
            <Progress value={(p.done / p.total) * 100} className="h-[3px]" />
          )}
        </div>
      ) : (
        slots.length === 0 && <StandbyFleet />
      )}

      {slots.length > 0 && (
        <div className={cn("grid gap-3", gridCols(slots.length))}>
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
      )}

      <ConcurrencyCard />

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
                        ? "signal-pulse bg-brand"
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
              <div className="overflow-hidden rounded-md border">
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
                <div className="max-h-32 overflow-y-auto rounded-md border bg-muted/30 p-2 font-mono text-xs">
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
